const supabaseConfig = window.PTI_SUPABASE_CONFIG || {};
const supabaseClient =
  window.supabase && supabaseConfig.url && supabaseConfig.publishableKey
    ? window.supabase.createClient(supabaseConfig.url, supabaseConfig.publishableKey)
    : null;

let session = null;
let authMode = "signin";

const demoPatients = [
  {
    id: 1,
    initials: "JM",
    name: "João Martins",
    age: 68,
    unit: "Enfermaria",
    bed: "214",
    diagnosis: "Pneumonia comunitária",
    pti: "Ativo",
    review: "10/07/2026",
    risk: 2,
    priority: "Oxigênio domiciliar em avaliação"
  },
  {
    id: 2,
    initials: "AC",
    name: "Ana Costa",
    age: 54,
    unit: "UTI",
    bed: "UTI 02",
    diagnosis: "Sepse urinária",
    pti: "Em revisão",
    review: "06/07/2026",
    risk: 5,
    priority: "Ciclo de 7 dias encerra hoje"
  },
  {
    id: 3,
    initials: "RS",
    name: "Rafael Silva",
    age: 72,
    unit: "Enfermaria",
    bed: "119",
    diagnosis: "Pós-operatório abdominal",
    pti: "Pendente",
    review: "07/07/2026",
    risk: 4,
    priority: "Dor e mobilização reduzida"
  },
  {
    id: 4,
    initials: "ML",
    name: "Maria Lima",
    age: 61,
    unit: "UTI",
    bed: "UTI 07",
    diagnosis: "Insuficiência respiratória",
    pti: "Ativo",
    review: "09/07/2026",
    risk: 3,
    priority: "Desmame ventilatório progressivo"
  }
];

const demoGoals = [
  {
    title: "Manter saturação acima de 94% em ar ambiente",
    owner: "Fisioterapia",
    due: "2026-07-10",
    status: "Parcialmente atingida",
    detail: "Nova data obrigatória quando a meta fica parcial."
  },
  {
    title: "Paciente e família orientados sobre sinais de alerta",
    owner: "Enfermagem",
    due: "2026-07-08",
    status: "Atingida",
    detail: "Registrar data de encerramento e evidência de comunicação."
  },
  {
    title: "Definir plano nutricional para alta",
    owner: "Nutrição",
    due: "2026-07-09",
    status: "Não atingida",
    detail: "Nova meta e novo prazo serão exigidos."
  }
];

const axes = [
  ["Acolhimento e escuta", ["Escuta ativa do paciente e da família", "Registro de preferências e preocupações"]],
  ["Educação em saúde", ["Orientação sobre o diagnóstico", "Sinais de alerta e cuidados domiciliares"]],
  ["Mobilização e funcionalidade", ["Plano de marcha assistida", "Prevenção de quedas"]],
  ["Suporte emocional e espiritual", ["Triagem de sofrimento emocional", "Acionar psicologia conforme a necessidade"]],
  ["Articulação e continuidade", ["Contato com cuidador", "Organização de retorno e rede de apoio"]]
];

const signatures = ["Medicina", "Enfermagem", "Fisioterapia", "Nutrição", "Psicologia", "Farmácia"];

const demoProfiles = [
  { id: "demo-1", name: "Carla Mendes", category: "Enfermagem", status: "aprovado", unit: "Enfermaria Norte" },
  { id: "demo-2", name: "Natália Rocha", category: "Medicina", status: "aprovado", unit: "UTI 2" },
  { id: "demo-3", name: "Bruno Vieira", category: "Fisioterapia", status: "pendente", unit: "Enfermaria Norte" },
  { id: "demo-4", name: "Patrícia Gomes", category: "Farmácia", status: "ativo", unit: "UTI" }
];

let profiles = [...demoProfiles];
let isAdmin = false;
let units = [];

let patients = [...demoPatients];
let goals = [...demoGoals];
let currentUnit = "Todos";
let sortedByRisk = false;
let currentPatient = patients[0];
const demoDischargePlans = new Map();
let dischargeRequestId = 0;
let dischargeLoading = false;
let dischargeSaving = false;
let dischargeLoadFailed = false;
let dischargeExists = false;

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[char]));
}

function initialsFromName(name) {
  return String(name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function formatDate(date) {
  if (!date) return "-";
  const [year, month, day] = String(date).slice(0, 10).split("-");
  return day && month && year ? `${day}/${month}/${year}` : date;
}

function planStatusLabel(status) {
  return {
    ativo: "Ativo",
    em_revisao: "Em revisão",
    rascunho: "Rascunho",
    encerrado: "Encerrado",
    cancelado: "Cancelado"
  }[status] || "Pendente";
}

function goalStatusLabel(status) {
  return {
    pendente: "Pendente",
    atingida: "Atingida",
    parcialmente_atingida: "Parcialmente atingida",
    nao_atingida: "Não atingida"
  }[status] || status;
}

function categoryLabel(category) {
  return {
    medico: "Medicina",
    enfermagem: "Enfermagem",
    fisioterapia: "Fisioterapia",
    nutricao: "Nutrição",
    psicologia: "Psicologia",
    assistencia_social: "Assistência social",
    farmacia: "Farmácia",
    fonoaudiologia: "Fonoaudiologia",
    terapia_ocupacional: "Terapia ocupacional",
    odontologia: "Odontologia",
    gestao: "Gestão",
    administrador: "Administrador"
  }[category] || category || "-";
}

function profileStatusLabel(status) {
  return {
    pendente: "Pendente",
    aprovado: "Aprovado",
    ativo: "Ativo",
    inativo: "Inativo"
  }[status] || status || "Pendente";
}

function isPendingStatus(status) {
  return String(status || "").toLowerCase() === "pendente";
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2600);
}

function setView(view) {
  $$(".view").forEach((item) => item.classList.toggle("active", item.id === view));
  $$(".nav-item").forEach((item) => {
    const active = item.dataset.view === view;
    item.classList.toggle("active", active);
    if (active) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });
  const titles = {
    dashboard: "Painel assistencial",
    patients: "Pacientes internados",
    plan: "Plano terapêutico individual",
    handoff: "Passagem de plantão",
    reports: "Indicadores e relatórios",
    users: "Usuários e acessos"
  };
  $("#view-title").textContent = titles[view];
  $("#new-plan-btn").hidden = view !== "plan";
}

function statusClass(status) {
  if (status === "Ativo") return "updated";
  if (["Em revisão", "Pendente", "Rascunho"].includes(status)) return "review";
  return "neutral";
}

function normalizeSearchText(value) {
  return String(value ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR").trim();
}

function filteredPatients() {
  const term = normalizeSearchText($("#search-input").value);
  let list = patients.filter((patient) => currentUnit === "Todos" || patient.unit === currentUnit);
  if (term) {
    list = list.filter((patient) =>
      [patient.name, patient.bed, patient.diagnosis, patient.unit].some((value) =>
        normalizeSearchText(value).includes(term)
      )
    );
  }
  if (sortedByRisk) list = [...list].sort((a, b) => b.risk - a.risk);
  return list;
}

function renderPatients() {
  $("#patient-table").innerHTML = filteredPatients()
    .map(
      (patient) => `
        <tr>
          <td><strong>${escapeHtml(patient.name)}</strong><br><small>${escapeHtml(patient.age ?? "-")} anos</small></td>
          <td>${escapeHtml(patient.unit)}</td>
          <td>${escapeHtml(patient.bed)}</td>
          <td>${escapeHtml(patient.diagnosis)}</td>
          <td><span class="status ${statusClass(patient.pti)}">${escapeHtml(patient.pti)}</span></td>
          <td>${escapeHtml(patient.review)}</td>
          <td><button class="ghost-action open-plan" data-id="${escapeHtml(patient.id)}">Abrir PTI</button></td>
        </tr>
      `
    )
    .join("") || '<tr><td colspan="7" class="empty-state">Nenhum paciente encontrado.</td></tr>';

  $$(".open-plan").forEach((button) => {
    button.addEventListener("click", async () => {
      currentPatient = patients.find((patient) => String(patient.id) === String(button.dataset.id));
      renderPatientSummary();
      const goalLoad = loadGoalsForCurrentPatient();
      const dischargeLoad = loadDischargeForCurrentPatient();
      setView("plan");
      await Promise.all([goalLoad, dischargeLoad]);
    });
  });
}

function renderPriorities() {
  $("#priority-list").innerHTML = patients
    .slice()
    .sort((a, b) => b.risk - a.risk)
    .slice(0, 4)
    .map(
      (patient) => `
        <div class="priority-item">
          <div><strong>${escapeHtml(patient.name)}</strong><span>${escapeHtml(patient.bed)} - ${escapeHtml(patient.priority)}</span></div>
          <span class="tag">${escapeHtml(patient.unit)}</span>
        </div>
      `
    )
    .join("");
}

function renderPatientSummary() {
  if (!currentPatient) {
    $("#patient-name").textContent = "Nenhum paciente selecionado";
    $("#patient-meta").textContent = "";
    $("#patient-diagnosis").textContent = "";
    $(".avatar").textContent = "";
    return;
  }
  $("#patient-name").textContent = currentPatient.name;
  $("#patient-meta").textContent = `${currentPatient.age ?? "-"} anos · Leito ${currentPatient.bed} · ${currentPatient.unit}`;
  $("#patient-diagnosis").textContent = currentPatient.diagnosis;
  $(".avatar").textContent = currentPatient.initials;
}

function emptyDischargePlan() {
  return {
    expected_discharge_date: "",
    caregiver_reference: "",
    pending_items: "",
    support_resources: ""
  };
}

function renderDischargePlan(plan = emptyDischargePlan()) {
  $("#discharge-date").value = plan.expected_discharge_date || "";
  $("#discharge-caregiver").value = plan.caregiver_reference || "";
  $("#discharge-pending").value = plan.pending_items || "";
  $("#discharge-resources").value = plan.support_resources || "";
  updateDischargeControls();
}

function updateDischargeControls() {
  const editable = Boolean(currentPatient) && (!session || Boolean(currentPatient.planId))
    && !dischargeLoading && !dischargeSaving && !dischargeLoadFailed;
  $$("#discharge-form input, #discharge-form textarea").forEach((field) => { field.disabled = !editable; });
  $("#save-discharge").disabled = !editable;
  $("#reload-discharge").classList.toggle("hidden", !dischargeLoadFailed);
}

function setDischargeStatus(message) {
  $("#discharge-status").textContent = message;
}

function readDischargeForm() {
  return {
    expected_discharge_date: $("#discharge-date").value || null,
    caregiver_reference: $("#discharge-caregiver").value.trim() || null,
    pending_items: $("#discharge-pending").value.trim() || null,
    support_resources: $("#discharge-resources").value.trim() || null
  };
}

async function loadDischargeForCurrentPatient() {
  const requestId = ++dischargeRequestId;
  const requestSession = session;
  const patientId = currentPatient?.id;
  const planId = currentPatient?.planId;
  dischargeLoadFailed = false;
  dischargeExists = false;
  dischargeLoading = Boolean(requestSession && planId);
  renderDischargePlan();

  if (!currentPatient) {
    setDischargeStatus("Selecione um paciente para ver o plano de alta.");
    return;
  }
  if (!requestSession || !supabaseClient) {
    const saved = demoDischargePlans.get(patientId);
    dischargeExists = Boolean(saved);
    renderDischargePlan(saved);
    setDischargeStatus(saved ? "Salvo nesta demonstração." : "Dados demonstrativos; nada será enviado ao Supabase.");
    return;
  }
  if (!planId) {
    setDischargeStatus("Este paciente ainda não possui um PTI.");
    return;
  }

  setDischargeStatus("Carregando plano de alta...");
  let data;
  let error;
  try {
    ({ data, error } = await supabaseClient.rpc("pti_get_discharge_plan", { p_plan_id: planId }));
  } catch (requestError) {
    error = requestError;
  }
  if (requestId !== dischargeRequestId || session !== requestSession || currentPatient?.planId !== planId) return;
  dischargeLoading = false;
  if (error) {
    dischargeLoadFailed = true;
    updateDischargeControls();
    setDischargeStatus("Não foi possível carregar: " + error.message);
    return;
  }
  dischargeExists = Boolean(data);
  renderDischargePlan(data || emptyDischargePlan());
  setDischargeStatus(data ? "Plano de alta carregado." : "Plano de alta ainda não preenchido.");
}

async function saveDischargePlan() {
  if (!currentPatient || dischargeLoading || dischargeSaving || dischargeLoadFailed) return;
  const values = readDischargeForm();
  if (!dischargeExists && Object.values(values).every((value) => value === null)) {
    setDischargeStatus("Preencha ao menos um campo antes de salvar.");
    return;
  }
  if (!session || !supabaseClient) {
    demoDischargePlans.set(currentPatient.id, values);
    dischargeExists = true;
    setDischargeStatus("Salvo apenas nesta demonstração.");
    return;
  }
  if (!currentPatient.planId) return;

  const requestSession = session;
  const planId = currentPatient.planId;
  dischargeSaving = true;
  updateDischargeControls();
  setDischargeStatus("Salvando plano de alta...");
  try {
    const { data, error } = await supabaseClient.from("discharge_plans")
      .upsert({ ...values, plan_id: planId, updated_at: new Date().toISOString() }, { onConflict: "plan_id" })
      .select("id,plan_id")
      .single();
    if (session !== requestSession || currentPatient?.planId !== planId) return;
    if (error || !data || data.plan_id !== planId) {
      setDischargeStatus("Não foi possível salvar: " + (error?.message || "registro não confirmado."));
      return;
    }
    dischargeExists = true;
    setDischargeStatus("Plano de alta salvo no Supabase.");
  } catch (error) {
    if (session === requestSession && currentPatient?.planId === planId) {
      setDischargeStatus("Não foi possível salvar: " + error.message);
    }
  } finally {
    dischargeSaving = false;
    updateDischargeControls();
  }
}

function requiredFieldForStatus(status) {
  if (status === "Pendente") return "";
  if (status === "Atingida") return `<label>Data de encerramento<input type="date" value="2026-07-08"></label>`;
  if (status === "Parcialmente atingida") return `<label>Nova data<input type="date" value="2026-07-12"></label>`;
  return `<label>Nova meta<input value="Redefinir conduta com a equipe"></label><label>Novo prazo<input type="date" value="2026-07-13"></label>`;
}

function renderGoals() {
  $("#goals-list").innerHTML = goals
    .map(
      (goal, index) => `
        <article class="goal-card">
          <div class="goal-top">
            <div>
              <h3>${escapeHtml(goal.title)}</h3>
              <p>${escapeHtml(goal.detail)}</p>
            </div>
            <span class="tag ${goal.status === "Atingida" ? "ok" : goal.status === "Não atingida" ? "high" : "warn"}">${escapeHtml(goal.status)}</span>
          </div>
          <div class="goal-fields">
            <label>Responsável<input value="${escapeHtml(goal.owner)}"></label>
            <label>Prazo<input type="date" value="${escapeHtml(goal.due || "")}"></label>
            <label>Situação
              <select class="goal-status" data-index="${index}">
                ${["Pendente", "Atingida", "Parcialmente atingida", "Não atingida"].map((status) => `<option ${status === goal.status ? "selected" : ""}>${status}</option>`).join("")}
              </select>
            </label>
            ${requiredFieldForStatus(goal.status)}
            <label class="wide">Justificativa e evolução<textarea>Paciente em acompanhamento multiprofissional. Registro mantém autor, data e hora para auditoria.</textarea></label>
          </div>
        </article>
      `
    )
    .join("");

  $$(".goal-status").forEach((select) => {
    select.addEventListener("change", () => {
      goals[Number(select.dataset.index)].status = select.value;
      renderGoals();
      showToast("Campo obrigatório atualizado conforme o status da meta.");
    });
  });
}

function renderAxes() {
  $("#axis-grid").innerHTML = axes
    .map(
      ([title, items]) => `
        <article class="axis-card">
          <h3>${escapeHtml(title)}</h3>
          <ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
        </article>
      `
    )
    .join("");
}

function renderIcu() {
  $("#icu-grid").innerHTML = Array.from({ length: 7 }, (_, index) => {
    const day = index + 1;
    return `
      <article class="icu-day">
        <h3>Dia ${day}</h3>
        <label>Meta e conduta<textarea>${day === 1 ? "Controle infeccioso e estabilidade hemodinâmica." : "Revisar condutas, exames e resposta clínica."}</textarea></label>
        <label>Revisão diária<input value="${day < 4 ? "Registrada" : "Pendente"}"></label>
      </article>
    `;
  }).join("");
}

function renderSignatures() {
  $("#signature-list").innerHTML = signatures
    .map((role, index) => `<label><input type="checkbox" ${index < 3 ? "checked" : ""}> ${escapeHtml(role)}</label>`)
    .join("");
}

function renderHandoff() {
  $("#handoff-board").innerHTML = patients
    .map(
      (patient) => `
        <article class="handoff-card">
          <div class="panel-heading">
            <h3>${escapeHtml(patient.name)}</h3>
            <span class="tag">Leito ${escapeHtml(patient.bed)}</span>
          </div>
          <ul>
            <li>Meta do dia: ${escapeHtml(patient.priority)}</li>
            <li>PTI: ${escapeHtml(patient.pti)}</li>
            <li>Próxima revisão: ${escapeHtml(patient.review)}</li>
          </ul>
        </article>
      `
    )
    .join("");
}

function renderUsers() {
  $("#users-list").innerHTML = profiles
    .map((profile) => {
      const pending = isPendingStatus(profile.status);
      const canApprove = pending && isAdmin && !String(profile.id).startsWith("demo-");
      const unitSelect = canApprove
        ? `<select class="approve-unit" data-id="${escapeHtml(profile.id)}" aria-label="Unidade do profissional">
             <option value="">Unidade...</option>
             ${units.map((unit) => `<option value="${escapeHtml(unit.id)}">${escapeHtml(unit.name)}</option>`).join("")}
           </select>`
        : "";
      const approveButton = canApprove
        ? `<button class="ghost-action approve-user" data-id="${escapeHtml(profile.id)}">Aprovar</button>`
        : "";
      return `
        <div class="priority-item">
          <div><strong>${escapeHtml(profile.name)}</strong><span>${escapeHtml(profile.category)} - ${escapeHtml(profile.unit)}</span></div>
          <div class="user-actions">
            <span class="tag ${pending ? "warn" : ["aprovado", "ativo"].includes(profile.status) ? "ok" : "neutral"}">${escapeHtml(profileStatusLabel(profile.status))}</span>
            ${unitSelect}
            ${approveButton}
          </div>
        </div>
      `;
    })
    .join("");

  $$(".approve-user").forEach((button) => {
    button.addEventListener("click", () => {
      const select = document.querySelector(`.approve-unit[data-id="${button.dataset.id}"]`);
      approveProfile(button.dataset.id, select ? select.value : "");
    });
  });
}

function normalizePatient(patient, index) {
  const plan = Array.isArray(patient.plan) ? patient.plan[0] : patient.plan;
  const isUti = patient.unit?.type === "uti";
  return {
    id: patient.id,
    planId: plan?.id,
    initials: initialsFromName(patient.full_name),
    name: patient.full_name,
    age: patient.age,
    unit: isUti ? "UTI" : "Enfermaria",
    bed: patient.bed,
    diagnosis: patient.main_diagnosis,
    pti: plan ? planStatusLabel(plan.status) : "Pendente",
    review: formatDate(plan?.start_date),
    risk: plan?.status === "em_revisao" ? 5 : isUti ? 4 : Math.max(2, 4 - index),
    priority: isUti ? "Revisar ciclo de 7 dias e pendências críticas" : "Revisar PTI e pendências assistenciais"
  };
}

function normalizeGoal(goal) {
  return {
    dbId: goal.id,
    title: goal.goal,
    owner: "Equipe multiprofissional",
    due: goal.due_date,
    status: goalStatusLabel(goal.status),
    detail: goal.justification || "Registro carregado do Supabase."
  };
}

function updateAuthUi() {
  const toggle = $("#auth-toggle");
  const form = $("#auth-form");
  if (!supabaseClient) {
    $("#session-label").textContent = "Modo atual";
    $("#session-mode").textContent = "Demonstração";
    $("#session-note").textContent = "Dados fictícios";
    toggle.textContent = "Acesso indisponível";
    toggle.disabled = true;
    form.classList.add("hidden");
    toggle.setAttribute("aria-expanded", "false");
    return;
  }
  toggle.disabled = false;
  if (session) {
    $("#session-label").textContent = "Logado como";
    $("#session-mode").textContent = session.user.email;
    $("#session-note").textContent = "Acesso autenticado";
    toggle.textContent = "Sair";
    form.classList.add("hidden");
    toggle.setAttribute("aria-expanded", "false");
  } else {
    $("#session-label").textContent = "Modo atual";
    $("#session-mode").textContent = "Demonstração";
    $("#session-note").textContent = "Dados fictícios";
    toggle.textContent = "Entrar";
  }
}

function updateAuthFormMode() {
  const signingUp = authMode === "signup";
  $("#auth-title").textContent = signingUp ? "Criar acesso profissional" : "Acessar o CareFlow";
  $("#auth-description").textContent = signingUp
    ? "O cadastro pode exigir confirmação por e-mail."
    : "Use seu e-mail institucional.";
  $("#auth-submit").textContent = signingUp ? "Criar conta" : "Entrar";
  $("#auth-mode-toggle").textContent = signingUp ? "Já tenho uma conta" : "Criar uma conta";
  $("#auth-password").autocomplete = signingUp ? "new-password" : "current-password";
  $$(".signup-only").forEach((field) => field.classList.toggle("hidden", !signingUp));
  $("#auth-name").required = signingUp;
}

async function loadPatientsFromSupabase() {
  if (!supabaseClient || !session) return;
  const requestSession = session;
  const { data, error } = await supabaseClient.rpc("pti_list_patients");
  if (session !== requestSession) return;
  if (error) {
    patients = [];
    goals = [];
    currentPatient = null;
    renderPriorities();
    renderPatients();
    renderPatientSummary();
    renderGoals();
    renderHandoff();
    await loadDischargeForCurrentPatient();
    return showToast("Não foi possível carregar pacientes: " + error.message);
  }
  patients = (data || []).map(normalizePatient);
  currentPatient = patients[0] || null;
  renderPriorities();
  renderPatients();
  renderPatientSummary();
  renderHandoff();
  await Promise.all([loadGoalsForCurrentPatient(), loadDischargeForCurrentPatient()]);
  showToast("Dados carregados do Supabase.");
}

async function loadGoalsForCurrentPatient() {
  if (!supabaseClient || !session) return;
  goals = [];
  renderGoals();
  if (!currentPatient?.planId) return;
  const requestSession = session;
  const planId = currentPatient.planId;
  const { data, error } = await supabaseClient.rpc("pti_list_goals", { p_plan_id: planId });
  if (session !== requestSession || currentPatient?.planId !== planId) return;
  if (error) return showToast("Não foi possível carregar metas: " + error.message);
  goals = (data || []).map(normalizeGoal);
  renderGoals();
}

async function saveNewGoalToSupabase() {
  if (!supabaseClient || !session || !currentPatient?.planId) {
    showToast("Nova meta adicionada ao PTI demonstrativo.");
    return;
  }
  const { error } = await supabaseClient.from("therapeutic_goals").insert({
    plan_id: currentPatient.planId,
    goal: "Nova meta terapêutica verificável",
    status: "pendente"
  });
  if (error) return showToast("Meta local criada, mas não foi salva no Supabase: " + error.message);
  await loadGoalsForCurrentPatient();
  showToast("Nova meta salva no Supabase.");
}

function normalizeProfile(profile) {
  return {
    id: profile.id,
    name: profile.full_name,
    category: categoryLabel(profile.category),
    rawCategory: profile.category,
    status: profile.status,
    role: profile.role,
    unitId: profile.unit_id || null,
    unit: profile.unit?.name || "Sem unidade"
  };
}

async function loadUnitsFromSupabase() {
  if (!supabaseClient || !session) return;
  const { data, error } = await supabaseClient
    .from("units")
    .select("id, name")
    .eq("active", true)
    .order("name");
  if (error) return;
  units = data || [];
}

async function loadProfilesFromSupabase() {
  if (!supabaseClient || !session) return;
  await loadUnitsFromSupabase();
  const { data, error } = await supabaseClient
    .from("professional_profiles")
    .select("id, full_name, category, status, role, unit_id, unit:units(name)")
    .order("status")
    .order("full_name");

  if (error) return showToast("Não foi possível carregar profissionais: " + error.message);
  profiles = (data || []).map(normalizeProfile);
  const me = profiles.find((profile) => profile.id === session.user.id);
  isAdmin = Boolean(
    me &&
      (["admin", "gestor"].includes(me.role) || ["gestao", "administrador"].includes(me.rawCategory)) &&
      ["aprovado", "ativo"].includes(me.status)
  );
  renderUsers();
}

async function approveProfile(id, unitId) {
  if (!supabaseClient || !session) return;
  if (!unitId) return showToast("Selecione a unidade antes de aprovar.");
  const { error } = await supabaseClient
    .from("professional_profiles")
    .update({ status: "aprovado", unit_id: unitId, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return showToast("Não foi possível aprovar: " + error.message);
  showToast("Perfil aprovado e unidade atribuída.");
  await loadProfilesFromSupabase();
}

function bindAuthEvents() {
  const closeForm = () => {
    $("#auth-form").classList.add("hidden");
    $("#auth-toggle").setAttribute("aria-expanded", "false");
  };
  $("#auth-toggle").addEventListener("click", async () => {
    if (!supabaseClient) return showToast("Cliente Supabase não carregado.");
    if (session) {
      await supabaseClient.auth.signOut();
      return;
    }
    $("#auth-form").classList.toggle("hidden");
    const open = !$("#auth-form").classList.contains("hidden");
    $("#auth-toggle").setAttribute("aria-expanded", String(open));
    if (open) $(authMode === "signup" ? "#auth-name" : "#auth-email").focus();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !$("#auth-form").classList.contains("hidden")) {
      closeForm();
      $("#auth-toggle").focus();
    }
  });

  $("#auth-mode-toggle").addEventListener("click", () => {
    authMode = authMode === "signin" ? "signup" : "signin";
    updateAuthFormMode();
  });

  $("#auth-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = $("#auth-email").value.trim();
    const password = $("#auth-password").value;
    if (authMode === "signup") {
      const fullName = $("#auth-name").value.trim();
      const category = $("#auth-category").value;
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName, category } }
      });
      if (error) return showToast("Não foi possível criar a conta: " + error.message);
      $("#auth-password").value = "";
      if (!data.session) {
        showToast("Conta criada. Confirme o e-mail para entrar.");
        return;
      }
      closeForm();
      showToast("Conta criada e acesso realizado.");
      return;
    }

    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) return showToast("Não foi possível entrar: " + error.message);
    closeForm();
    $("#auth-password").value = "";
    showToast("Acesso realizado.");
  });
}

function bindEvents() {
  $$(".nav-item").forEach((item) => item.addEventListener("click", () => setView(item.dataset.view)));
  $$("[data-view-target]").forEach((item) => item.addEventListener("click", () => setView(item.dataset.viewTarget)));
  $$(".segment").forEach((item) => {
    item.addEventListener("click", () => {
      $$(".segment").forEach((segment) => {
        segment.classList.remove("active");
        segment.setAttribute("aria-pressed", "false");
      });
      item.classList.add("active");
      item.setAttribute("aria-pressed", "true");
      currentUnit = item.dataset.unit;
      renderPatients();
    });
  });
  $$(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      $$(".tab").forEach((item) => {
        item.classList.remove("active");
        item.setAttribute("aria-pressed", "false");
      });
      $$(".tab-panel").forEach((item) => item.classList.remove("active"));
      tab.classList.add("active");
      tab.setAttribute("aria-pressed", "true");
      $(`#${tab.dataset.tab}`).classList.add("active");
    });
  });
  $("#search-input").addEventListener("input", renderPatients);
  $("#sort-risk").addEventListener("click", () => {
    sortedByRisk = !sortedByRisk;
    $("#sort-risk").setAttribute("aria-pressed", String(sortedByRisk));
    $("#sort-risk").textContent = sortedByRisk ? "Ordem original" : "Ordenar por risco";
    renderPatients();
  });
  $("#add-goal").addEventListener("click", async () => {
    goals.unshift({
      title: "Nova meta terapêutica verificável",
      owner: "Equipe multiprofissional",
      due: "2026-07-14",
      status: "Pendente",
      detail: "Defina responsável, prazo e critério de acompanhamento."
    });
    renderGoals();
    await saveNewGoalToSupabase();
  });
  $("#discharge-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    await saveDischargePlan();
  });
  $("#reload-discharge").addEventListener("click", loadDischargeForCurrentPatient);
  $("#discharge-form").addEventListener("input", () => setDischargeStatus("Alterações não salvas."));
  $("#new-plan-btn").addEventListener("click", () => {
    setView("plan");
    showToast("Modelo de novo PTI aberto para preenchimento.");
  });
  $("#communicate-btn").addEventListener("click", async () => {
    if (session && currentPatient?.planId) {
      const { error } = await supabaseClient
        .from("therapeutic_plans")
        .update({
          patient_family_communicated: true,
          patient_family_communicated_at: new Date().toISOString(),
          patient_family_communication_note: "Ciência registrada pelo app."
        })
        .eq("id", currentPatient.planId);
      if (error) return showToast("Não foi possível registrar ciência: " + error.message);
    }
    showToast("Ciência do paciente/família registrada com data e responsável.");
  });
  bindAuthEvents();
}

async function initSupabase() {
  updateAuthUi();
  if (!supabaseClient) return;

  const { data, error } = await supabaseClient.auth.getSession();
  if (error) showToast("Não foi possível verificar sessao: " + error.message);
  session = data?.session || null;
  updateAuthUi();
  if (session) {
    await loadPatientsFromSupabase();
    await loadProfilesFromSupabase();
  }

  supabaseClient.auth.onAuthStateChange((_event, nextSession) => {
    session = nextSession;
    updateAuthUi();
    if (session) {
      // Leave the auth callback before making requests that acquire the auth lock.
      window.setTimeout(async () => {
        if (session !== nextSession) return;
        await loadPatientsFromSupabase();
        if (session !== nextSession) return;
        await loadProfilesFromSupabase();
      }, 0);
    } else {
      patients = [...demoPatients];
      goals = [...demoGoals];
      profiles = [...demoProfiles];
      isAdmin = false;
      units = [];
      currentPatient = patients[0];
      renderPriorities();
      renderPatients();
      renderPatientSummary();
      renderGoals();
      renderHandoff();
      renderUsers();
      loadDischargeForCurrentPatient();
    }
  });
}

renderPriorities();
renderPatients();
renderPatientSummary();
renderGoals();
renderAxes();
renderIcu();
renderSignatures();
renderHandoff();
renderUsers();
loadDischargeForCurrentPatient();
bindEvents();
updateAuthFormMode();
initSupabase();
