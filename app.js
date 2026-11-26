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
    name: "Joao Martins",
    age: 68,
    unit: "Enfermaria",
    bed: "214",
    diagnosis: "Pneumonia comunitaria",
    pti: "Atualizado",
    review: "10/07/2026",
    risk: 2,
    priority: "Oxigenio domiciliar em avaliacao"
  },
  {
    id: 2,
    initials: "AC",
    name: "Ana Costa",
    age: 54,
    unit: "UTI",
    bed: "UTI 02",
    diagnosis: "Sepse urinaria",
    pti: "Revisao hoje",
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
    diagnosis: "Pos-operatorio abdominal",
    pti: "Pendente",
    review: "07/07/2026",
    risk: 4,
    priority: "Dor e mobilizacao reduzida"
  },
  {
    id: 4,
    initials: "ML",
    name: "Maria Lima",
    age: 61,
    unit: "UTI",
    bed: "UTI 07",
    diagnosis: "Insuficiencia respiratoria",
    pti: "Atualizado",
    review: "09/07/2026",
    risk: 3,
    priority: "Desmame ventilatorio progressivo"
  }
];

const demoGoals = [
  {
    title: "Manter saturacao acima de 94% em ar ambiente",
    owner: "Fisioterapia",
    due: "2026-07-10",
    status: "Parcialmente atingida",
    detail: "Nova data obrigatoria quando a meta fica parcial."
  },
  {
    title: "Paciente e familia orientados sobre sinais de alerta",
    owner: "Enfermagem",
    due: "2026-07-08",
    status: "Atingida",
    detail: "Registrar data de encerramento e evidencia de comunicacao."
  },
  {
    title: "Definir plano nutricional para alta",
    owner: "Nutricao",
    due: "2026-07-09",
    status: "Nao atingida",
    detail: "Nova meta e novo prazo serao exigidos."
  }
];

const axes = [
  ["Acolhimento e Escuta", ["Escuta ativa do paciente e familia", "Registro de preferencias e preocupacoes"]],
  ["Educacao em Saude", ["Orientacao sobre diagnostico", "Sinais de alerta e cuidados domiciliares"]],
  ["Mobilizacao e Funcionalidade", ["Plano de marcha assistida", "Prevencao de quedas"]],
  ["Suporte Emocional e Espiritual", ["Triagem de sofrimento emocional", "Acionar psicologia conforme necessidade"]],
  ["Articulacao e Continuidade", ["Contato com cuidador", "Organizacao de retorno e rede de apoio"]]
];

const signatures = ["Medico", "Enfermagem", "Fisioterapia", "Nutricao", "Psicologia", "Farmacia"];

const demoProfiles = [
  { id: "demo-1", name: "Carla Mendes", category: "Enfermagem", status: "aprovado", unit: "Enfermaria Norte" },
  { id: "demo-2", name: "Natalia Rocha", category: "Medicina", status: "aprovado", unit: "UTI 2" },
  { id: "demo-3", name: "Bruno Vieira", category: "Fisioterapia", status: "pendente", unit: "Enfermaria Norte" },
  { id: "demo-4", name: "Patricia Gomes", category: "Farmacia", status: "ativo", unit: "UTI" }
];

let profiles = [...demoProfiles];
let isAdmin = false;
let units = [];

let patients = [...demoPatients];
let goals = [...demoGoals];
let currentUnit = "Todos";
let sortedByRisk = false;
let currentPatient = patients[0];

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
    ativo: "Atualizado",
    em_revisao: "Revisao hoje",
    rascunho: "Pendente",
    encerrado: "Encerrado",
    cancelado: "Cancelado"
  }[status] || "Pendente";
}

function goalStatusLabel(status) {
  return {
    pendente: "Pendente",
    atingida: "Atingida",
    parcialmente_atingida: "Parcialmente atingida",
    nao_atingida: "Nao atingida"
  }[status] || status;
}

function categoryLabel(category) {
  return {
    medico: "Medicina",
    enfermagem: "Enfermagem",
    fisioterapia: "Fisioterapia",
    nutricao: "Nutricao",
    psicologia: "Psicologia",
    assistencia_social: "Assistencia social",
    farmacia: "Farmacia",
    fonoaudiologia: "Fonoaudiologia",
    terapia_ocupacional: "Terapia ocupacional",
    odontologia: "Odontologia",
    gestao: "Gestao",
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
  $$(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === view));
  const titles = {
    dashboard: "Painel assistencial",
    patients: "Pacientes internados",
    plan: "Plano terapeutico individual",
    handoff: "Passagem de plantao",
    reports: "Indicadores e relatorios",
    users: "Usuarios e acessos"
  };
  $("#view-title").textContent = titles[view];
}

function statusClass(status) {
  if (status === "Atualizado" || status === "Encerrado") return "updated";
  if (status === "Revisao hoje") return "review";
  return "delayed";
}

function filteredPatients() {
  const term = $("#search-input").value.trim().toLowerCase();
  let list = patients.filter((patient) => currentUnit === "Todos" || patient.unit === currentUnit);
  if (term) {
    list = list.filter((patient) =>
      [patient.name, patient.bed, patient.diagnosis, patient.unit].some((value) =>
        String(value || "").toLowerCase().includes(term)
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
    .join("");

  $$(".open-plan").forEach((button) => {
    button.addEventListener("click", async () => {
      currentPatient = patients.find((patient) => String(patient.id) === String(button.dataset.id));
      renderPatientSummary();
      await loadGoalsForCurrentPatient();
      setView("plan");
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
          <span class="tag ${patient.risk > 4 ? "high" : patient.risk > 2 ? "warn" : "ok"}">${escapeHtml(patient.unit)}</span>
        </div>
      `
    )
    .join("");
}

function renderPatientSummary() {
  if (!currentPatient) return;
  $("#patient-name").textContent = currentPatient.name;
  $("#patient-meta").textContent = `${currentPatient.age ?? "-"} anos - Leito ${currentPatient.bed} - ${currentPatient.unit}`;
  $("#patient-diagnosis").textContent = currentPatient.diagnosis;
  $(".avatar").textContent = currentPatient.initials;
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
            <span class="tag ${goal.status === "Atingida" ? "ok" : goal.status === "Nao atingida" ? "high" : "warn"}">${escapeHtml(goal.status)}</span>
          </div>
          <div class="goal-fields">
            <label>Responsavel<input value="${escapeHtml(goal.owner)}"></label>
            <label>Prazo<input type="date" value="${escapeHtml(goal.due || "")}"></label>
            <label>Status
              <select class="goal-status" data-index="${index}">
                ${["Pendente", "Atingida", "Parcialmente atingida", "Nao atingida"].map((status) => `<option ${status === goal.status ? "selected" : ""}>${status}</option>`).join("")}
              </select>
            </label>
            ${requiredFieldForStatus(goal.status)}
            <label class="wide">Justificativa / evolucao<textarea>Paciente em acompanhamento multiprofissional. Registro mantem autor, data e hora para auditoria.</textarea></label>
          </div>
        </article>
      `
    )
    .join("");

  $$(".goal-status").forEach((select) => {
    select.addEventListener("change", () => {
      goals[Number(select.dataset.index)].status = select.value;
      renderGoals();
      showToast("Campo obrigatorio atualizado conforme o status da meta.");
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
        <label>Meta / conduta<textarea>${day === 1 ? "Controle infeccioso e estabilidade hemodinamica." : "Revisar condutas, exames e resposta clinica."}</textarea></label>
        <label>Revisao diaria<input value="${day < 4 ? "Registrada" : "Pendente"}"></label>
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
            <span class="tag ${patient.unit === "UTI" ? "warn" : "ok"}">${escapeHtml(patient.bed)}</span>
          </div>
          <ul>
            <li>Meta do dia: ${escapeHtml(patient.priority)}</li>
            <li>PTI: ${escapeHtml(patient.pti)}</li>
            <li>Proxima revisao: ${escapeHtml(patient.review)}</li>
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
            <span class="tag ${pending ? "warn" : "ok"}">${escapeHtml(profileStatusLabel(profile.status))}</span>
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
    priority: isUti ? "Revisar ciclo de 7 dias e pendencias criticas" : "Revisar PTI e pendencias assistenciais"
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
    $("#session-mode").textContent = "Demonstracao";
    $("#session-note").textContent = "Cliente Supabase indisponivel";
    toggle.textContent = "Supabase indisponivel";
    toggle.disabled = true;
    form.classList.add("hidden");
    return;
  }
  toggle.disabled = false;
  if (session) {
    $("#session-label").textContent = "Logado como";
    $("#session-mode").textContent = session.user.email;
    $("#session-note").textContent = "Acesso autenticado";
    toggle.textContent = "Sair";
    form.classList.add("hidden");
  } else {
    $("#session-label").textContent = "Modo atual";
    $("#session-mode").textContent = "Demonstracao";
    $("#session-note").textContent = "Entre para carregar dados do Supabase";
    toggle.textContent = "Entrar";
  }
}

function updateAuthFormMode() {
  const signingUp = authMode === "signup";
  $("#auth-title").textContent = signingUp ? "Criar acesso profissional" : "Acessar o PTI";
  $("#auth-description").textContent = signingUp
    ? "O cadastro pode exigir confirmacao por e-mail."
    : "Use seu e-mail institucional.";
  $("#auth-submit").textContent = signingUp ? "Criar conta" : "Entrar";
  $("#auth-mode-toggle").textContent = signingUp ? "Ja tenho uma conta" : "Criar uma conta";
  $("#auth-password").autocomplete = signingUp ? "new-password" : "current-password";
  $$(".signup-only").forEach((field) => field.classList.toggle("hidden", !signingUp));
  $("#auth-name").required = signingUp;
}

async function loadPatientsFromSupabase() {
  if (!supabaseClient || !session) return;
  const { data, error } = await supabaseClient
    .from("patients")
    .select("id, full_name, age, bed, main_diagnosis, unit:units(name,type), plan:therapeutic_plans(id,status,start_date)")
    .eq("active", true)
    .order("full_name");

  if (error) return showToast("Nao foi possivel carregar pacientes: " + error.message);
  patients = (data || []).map(normalizePatient);
  if (patients[0]) currentPatient = patients[0];
  renderPriorities();
  renderPatients();
  renderPatientSummary();
  renderHandoff();
  await loadGoalsForCurrentPatient();
  showToast("Dados carregados do Supabase.");
}

async function loadGoalsForCurrentPatient() {
  if (!supabaseClient || !session || !currentPatient?.planId) return;
  const { data, error } = await supabaseClient
    .from("therapeutic_goals")
    .select("id, goal, due_date, status, justification")
    .eq("plan_id", currentPatient.planId)
    .order("due_date");

  if (error) return showToast("Nao foi possivel carregar metas: " + error.message);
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
    goal: "Nova meta terapeutica verificavel",
    status: "pendente"
  });
  if (error) return showToast("Meta local criada, mas nao foi salva no Supabase: " + error.message);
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

  if (error) return showToast("Nao foi possivel carregar profissionais: " + error.message);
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

  if (error) return showToast("Nao foi possivel aprovar: " + error.message);
  showToast("Perfil aprovado e unidade atribuida.");
  await loadProfilesFromSupabase();
}

function bindAuthEvents() {
  $("#auth-toggle").addEventListener("click", async () => {
    if (!supabaseClient) return showToast("Cliente Supabase nao carregado.");
    if (session) {
      await supabaseClient.auth.signOut();
      return;
    }
    $("#auth-form").classList.toggle("hidden");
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
      if (error) return showToast("Nao foi possivel criar a conta: " + error.message);
      $("#auth-password").value = "";
      if (!data.session) {
        showToast("Conta criada. Confirme o e-mail para entrar.");
        return;
      }
      $("#auth-form").classList.add("hidden");
      showToast("Conta criada e acesso realizado.");
      return;
    }

    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) return showToast("Nao foi possivel entrar: " + error.message);
    $("#auth-form").classList.add("hidden");
    $("#auth-password").value = "";
    showToast("Acesso realizado.");
  });
}

function bindEvents() {
  $$(".nav-item").forEach((item) => item.addEventListener("click", () => setView(item.dataset.view)));
  $$("[data-view-target]").forEach((item) => item.addEventListener("click", () => setView(item.dataset.viewTarget)));
  $$(".segment").forEach((item) => {
    item.addEventListener("click", () => {
      $$(".segment").forEach((segment) => segment.classList.remove("active"));
      item.classList.add("active");
      currentUnit = item.dataset.unit;
      renderPatients();
    });
  });
  $$(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      $$(".tab").forEach((item) => item.classList.remove("active"));
      $$(".tab-panel").forEach((item) => item.classList.remove("active"));
      tab.classList.add("active");
      $(`#${tab.dataset.tab}`).classList.add("active");
    });
  });
  $("#search-input").addEventListener("input", renderPatients);
  $("#sort-risk").addEventListener("click", () => {
    sortedByRisk = !sortedByRisk;
    $("#sort-risk").textContent = sortedByRisk ? "Ordem original" : "Ordenar por risco";
    renderPatients();
  });
  $("#add-goal").addEventListener("click", async () => {
    goals.unshift({
      title: "Nova meta terapeutica verificavel",
      owner: "Equipe multiprofissional",
      due: "2026-07-14",
      status: "Pendente",
      detail: "Defina responsavel, prazo e criterio de acompanhamento."
    });
    renderGoals();
    await saveNewGoalToSupabase();
  });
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
          patient_family_communication_note: "Ciencia registrada pelo app."
        })
        .eq("id", currentPatient.planId);
      if (error) return showToast("Nao foi possivel registrar ciencia: " + error.message);
    }
    showToast("Ciencia do paciente/familia registrada com data e responsavel.");
  });
  bindAuthEvents();
}

async function initSupabase() {
  updateAuthUi();
  if (!supabaseClient) return;

  const { data, error } = await supabaseClient.auth.getSession();
  if (error) showToast("Nao foi possivel verificar sessao: " + error.message);
  session = data?.session || null;
  updateAuthUi();
  if (session) {
    await loadPatientsFromSupabase();
    await loadProfilesFromSupabase();
  }

  supabaseClient.auth.onAuthStateChange(async (_event, nextSession) => {
    session = nextSession;
    updateAuthUi();
    if (session) {
      await loadPatientsFromSupabase();
      await loadProfilesFromSupabase();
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
bindEvents();
updateAuthFormMode();
initSupabase();
