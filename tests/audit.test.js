import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";

const source = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const definitions = source.slice(0, source.lastIndexOf("\nrenderPriorities();"));

function setup(rpc) {
  const context = vm.createContext({
    window: {
      PTI_SUPABASE_CONFIG: { url: "https://test.invalid", publishableKey: "test" },
      supabase: { createClient: () => ({ rpc }) }
    }
  });
  vm.runInContext(definitions, context);
  vm.runInContext(`
    session = { user: { id: 'test-user' } };
    renderPriorities = renderPatients = renderPatientSummary = renderGoals = renderHandoff = () => {};
    loadDischargeForCurrentPatient = async () => {};
    showToast = (message) => { globalThis.lastToast = message; };
  `, context);
  return { run: (code) => vm.runInContext(code, context) };
}

test("patients and goals use audited RPCs and preserve normalization", async () => {
  const calls = [];
  const app = setup(async (name, args) => {
    calls.push({ name, args });
    return { data: name === "pti_list_patients" ? [{
      id: "patient-a", full_name: "Test Patient", age: 45, bed: "1", main_diagnosis: "Test",
      unit: { type: "uti" }, plan: [{ id: "plan-a", status: "ativo", start_date: "2026-09-13" }]
    }] : [{ id: "goal-a", goal: "Test goal", status: "pendente" }], error: null };
  });
  await app.run("loadPatientsFromSupabase()");
  assert.deepEqual(calls.map((call) => call.name), ["pti_list_patients", "pti_list_goals"]);
  assert.equal(calls[1].args.p_plan_id, "plan-a");
  assert.equal(app.run("currentPatient.unit"), "UTI");
  assert.equal(app.run("goals[0].dbId"), "goal-a");
});

test("RPC failure clears previously visible clinical data", async () => {
  const app = setup(async () => ({ data: null, error: { message: "Audit unavailable" } }));
  await app.run("loadPatientsFromSupabase()");
  assert.equal(app.run("patients.length"), 0);
  assert.equal(app.run("goals.length"), 0);
  assert.equal(app.run("currentPatient"), null);
  assert.match(app.run("lastToast"), /Audit unavailable/);
});

test("patient without a plan clears old goals without a request", async () => {
  const app = setup(() => { throw new Error("Unexpected RPC"); });
  app.run("currentPatient = { id: 'patient-without-plan' }");
  await app.run("loadGoalsForCurrentPatient()");
  assert.equal(app.run("goals.length"), 0);
});

test("late goal responses cannot overwrite a different selected plan", async () => {
  let finish;
  const app = setup(() => new Promise((resolve) => { finish = resolve; }));
  app.run("currentPatient = { planId: 'plan-a' }");
  const request = app.run("loadGoalsForCurrentPatient()");
  app.run("currentPatient = { planId: 'plan-b' }");
  finish({ data: [{ id: "old-goal", goal: "Old" }], error: null });
  await request;
  assert.equal(app.run("goals.length"), 0);
});

test("late patient response after logout is discarded", async () => {
  let finish;
  const app = setup(() => new Promise((resolve) => { finish = resolve; }));
  const request = app.run("loadPatientsFromSupabase()");
  app.run("session = null; patients = []");
  finish({ data: [{ id: "old-patient", full_name: "Old" }], error: null });
  await request;
  assert.equal(app.run("patients.length"), 0);
});
