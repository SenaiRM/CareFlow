import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";

const source = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const definitions = source.slice(0, source.lastIndexOf("\nrenderPriorities();"));

function setup(client) {
  const context = vm.createContext({
    window: {
      PTI_SUPABASE_CONFIG: { url: "https://test.invalid", publishableKey: "test" },
      supabase: { createClient: () => client }
    }
  });
  vm.runInContext(definitions, context);
  vm.runInContext(`
    session = { user: { id: 'test-user' } };
    currentPatient = { id: 'patient-a', planId: 'plan-a' };
    renderDischargePlan = (plan = emptyDischargePlan()) => { globalThis.renderedPlan = plan; };
    updateDischargeControls = () => {};
    setDischargeStatus = (message) => { globalThis.lastStatus = message; };
    readDischargeForm = () => globalThis.formValues;
  `, context);
  return { run: (code) => vm.runInContext(code, context) };
}

test("loads discharge through audited RPC for the selected plan", async () => {
  const calls = [];
  const app = setup({ rpc: async (name, args) => {
    calls.push({ name, args });
    return { data: { id: "discharge-a", plan_id: "plan-a", pending_items: "Synthetic" }, error: null };
  } });
  await app.run("loadDischargeForCurrentPatient()");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, "pti_get_discharge_plan");
  assert.equal(calls[0].args.p_plan_id, "plan-a");
  assert.equal(app.run("renderedPlan.pending_items"), "Synthetic");
  assert.equal(app.run("dischargeExists"), true);
});

test("patient switch clears form and ignores the previous response", async () => {
  const finish = new Map();
  const app = setup({ rpc: (_name, args) => new Promise((resolve) => { finish.set(args.p_plan_id, resolve); }) });
  const first = app.run("loadDischargeForCurrentPatient()");
  app.run("currentPatient = { id: 'patient-b', planId: 'plan-b' }");
  const second = app.run("loadDischargeForCurrentPatient()");
  finish.get("plan-a")({ data: { id: "discharge-a", pending_items: "Old patient" }, error: null });
  await first;
  assert.equal(app.run("renderedPlan.pending_items"), "");
  assert.equal(app.run("dischargeExists"), false);
  finish.get("plan-b")({ data: null, error: null });
  await second;
});

test("read failure locks the form until a retry", async () => {
  const app = setup({ rpc: async () => ({ data: null, error: { message: "Audit unavailable" } }) });
  await app.run("loadDischargeForCurrentPatient()");
  assert.equal(app.run("dischargeLoadFailed"), true);
  assert.match(app.run("lastStatus"), /Audit unavailable/);
});

test("saves all discharge fields with plan_id conflict handling", async () => {
  const calls = [];
  const client = { from: (table) => {
    assert.equal(table, "discharge_plans");
    return { upsert: (payload, options) => {
      calls.push({ payload, options });
      return { select: (columns) => {
        assert.equal(columns, "id,plan_id");
        return { single: async () => ({ data: { id: "discharge-a", plan_id: "plan-a" }, error: null }) };
      } };
    } };
  } };
  const app = setup(client);
  app.run(`globalThis.formValues = {
    expected_discharge_date: '2026-10-01', caregiver_reference: 'Synthetic caregiver',
    pending_items: 'Synthetic pending item', support_resources: 'Synthetic resource'
  }`);
  await app.run("saveDischargePlan()");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.onConflict, "plan_id");
  assert.equal(calls[0].payload.plan_id, "plan-a");
  assert.equal(calls[0].payload.support_resources, "Synthetic resource");
  assert.equal(app.run("dischargeExists"), true);
  assert.equal(app.run("lastStatus"), "Plano de alta salvo no Supabase.");
});

test("failed save keeps the form available and does not claim success", async () => {
  const app = setup({ from: () => ({ upsert: () => ({ select: () => ({
    single: async () => ({ data: null, error: { message: "Denied" } })
  }) }) }) });
  app.run("globalThis.formValues = { expected_discharge_date: '2026-10-01' }");
  await app.run("saveDischargePlan()");
  assert.equal(app.run("dischargeExists"), false);
  assert.equal(app.run("dischargeSaving"), false);
  assert.match(app.run("lastStatus"), /Denied/);
});

test("demo saves stay local to each patient", async () => {
  const app = setup({});
  app.run("session = null; globalThis.formValues = { pending_items: 'Demo only' }");
  await app.run("saveDischargePlan()");
  assert.equal(app.run("demoDischargePlans.get('patient-a').pending_items"), "Demo only");
  app.run("currentPatient = { id: 'patient-b' }");
  await app.run("loadDischargeForCurrentPatient()");
  assert.equal(app.run("renderedPlan.pending_items"), "");
});
