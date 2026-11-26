import { useEffect, useMemo, useState } from "react";
import { isSupabaseConfigured, supabase } from "./lib/supabase";

const demoPatients = [
  { id: "demo-1", full_name: "Joao Martins", age: 68, bed: "214", main_diagnosis: "Pneumonia comunitaria", unit: { name: "Enfermaria Norte", type: "enfermaria" }, plan: { id: "demo-plan-1", status: "ativo", start_date: "2026-07-06" }, risk: 2, priority: "Oxigenio domiciliar em avaliacao" },
  { id: "demo-2", full_name: "Ana Costa", age: 54, bed: "UTI 02", main_diagnosis: "Sepse urinaria", unit: { name: "UTI 2", type: "uti" }, plan: { id: "demo-plan-2", status: "em_revisao", start_date: "2026-07-06" }, risk: 5, priority: "Ciclo de 7 dias encerra hoje" },
  { id: "demo-3", full_name: "Rafael Silva", age: 72, bed: "119", main_diagnosis: "Pos-operatorio abdominal", unit: { name: "Enfermaria Norte", type: "enfermaria" }, plan: null, risk: 4, priority: "Dor e mobilizacao reduzida" },
  { id: "demo-4", full_name: "Maria Lima", age: 61, bed: "UTI 07", main_diagnosis: "Insuficiencia respiratoria", unit: { name: "UTI 2", type: "uti" }, plan: { id: "demo-plan-4", status: "ativo", start_date: "2026-07-06" }, risk: 3, priority: "Desmame ventilatorio progressivo" }
];

const demoGoals = [
  { id: "goal-1", goal: "Manter saturacao acima de 94% em ar ambiente", due_date: "2026-07-10", status: "parcialmente_atingida", new_due_date: "2026-07-12", justification: "Em acompanhamento multiprofissional.", owner: "Fisioterapia" },
  { id: "goal-2", goal: "Paciente e familia orientados sobre sinais de alerta", due_date: "2026-07-08", status: "atingida", closed_at: "2026-07-08", justification: "Orientacao registrada.", owner: "Enfermagem" }
];

const titles = { dashboard: "Painel assistencial", patients: "Pacientes internados", plan: "Plano terapeutico individual", handoff: "Passagem de plantao", reports: "Indicadores e relatorios" };
const statusLabel = (status) => ({ ativo: "Atualizado", em_revisao: "Revisao hoje", rascunho: "Pendente", encerrado: "Encerrado" }[status] || "Pendente");
const goalLabel = (status) => ({ pendente: "Pendente", atingida: "Atingida", parcialmente_atingida: "Parcialmente atingida", nao_atingida: "Nao atingida" }[status] || status);
const unitLabel = (patient) => patient.unit?.type === "uti" ? "UTI" : "Enfermaria";
const initials = (name) => name.split(" ").slice(0, 2).map((part) => part[0]).join("");

export default function App() {
  const [view, setView] = useState("dashboard");
  const [patients, setPatients] = useState(demoPatients);
  const [selected, setSelected] = useState(demoPatients[0]);
  const [goals, setGoals] = useState(demoGoals);
  const [filter, setFilter] = useState("Todos");
  const [search, setSearch] = useState("");
  const [sortRisk, setSortRisk] = useState(false);
  const [toast, setToast] = useState("");
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(false);

  const notify = (message) => { setToast(message); window.setTimeout(() => setToast(""), 2600); };

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => { if (session) loadPatients(); }, [session]);
  useEffect(() => { if (session && selected?.plan?.id) loadGoals(selected.plan.id); }, [session, selected?.plan?.id]);

  async function loadPatients() {
    setLoading(true);
    const { data, error } = await supabase
      .from("patients")
      .select("id, full_name, age, bed, main_diagnosis, unit:units(name,type), plan:therapeutic_plans(id,status,start_date)")
      .eq("active", true)
      .order("full_name");
    setLoading(false);
    if (error) return notify("Nao foi possivel carregar os pacientes: " + error.message);
    const normalized = (data || []).map((patient, index) => ({ ...patient, plan: patient.plan?.[0] || null, risk: 5 - Math.min(index, 4), priority: "Revisar PTI e pendencias assistenciais" }));
    setPatients(normalized);
    if (normalized[0]) setSelected(normalized[0]);
  }

  async function loadGoals(planId) {
    const { data, error } = await supabase.from("therapeutic_goals").select("*").eq("plan_id", planId).order("due_date");
    if (error) return notify("Nao foi possivel carregar as metas: " + error.message);
    setGoals((data || []).map((goal) => ({ ...goal, owner: "Equipe multiprofissional" })));
  }

  const shownPatients = useMemo(() => {
    const term = search.trim().toLowerCase();
    return [...patients]
      .filter((patient) => filter === "Todos" || unitLabel(patient) === filter)
      .filter((patient) => !term || [patient.full_name, patient.bed, patient.main_diagnosis].some((item) => item?.toLowerCase().includes(term)))
      .sort((a, b) => sortRisk ? b.risk - a.risk : a.full_name.localeCompare(b.full_name));
  }, [patients, filter, search, sortRisk]);

  async function addGoal() {
    const newGoal = { id: crypto.randomUUID(), goal: "Nova meta terapeutica verificavel", due_date: "", status: "pendente", justification: "", owner: "Equipe multiprofissional" };
    if (session && selected?.plan?.id) {
      const { data, error } = await supabase.from("therapeutic_goals").insert({ plan_id: selected.plan.id, goal: newGoal.goal, status: "pendente" }).select().single();
      if (error) return notify("Nao foi possivel criar a meta: " + error.message);
      setGoals((current) => [{ ...data, owner: "Equipe multiprofissional" }, ...current]);
    } else setGoals((current) => [newGoal, ...current]);
    notify(session ? "Meta criada no Supabase." : "Meta criada apenas no modo demonstracao.");
  }

  async function saveGoal(goal) {
    const invalid = (goal.status === "atingida" && !goal.closed_at) || (goal.status === "parcialmente_atingida" && !goal.new_due_date) || (goal.status === "nao_atingida" && (!goal.replacement_goal || !goal.replacement_due_date));
    if (invalid) return notify("Preencha os campos obrigatorios indicados pelo status da meta.");
    if (session && !goal.id.startsWith("goal-")) {
      const { error } = await supabase.from("therapeutic_goals").update({ goal: goal.goal, due_date: goal.due_date || null, status: goal.status, closed_at: goal.closed_at || null, new_due_date: goal.new_due_date || null, replacement_goal: goal.replacement_goal || null, replacement_due_date: goal.replacement_due_date || null, justification: goal.justification || null }).eq("id", goal.id);
      if (error) return notify("Nao foi possivel salvar a meta: " + error.message);
    }
    notify(session ? "Meta salva." : "Alteracao mantida no modo demonstracao.");
  }

  const openPlan = (patient) => { setSelected(patient); setView("plan"); };
  const isDemo = !session;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">SC</div><div><strong>Santa Casa</strong><span>PTI Multiprofissional</span></div></div>
      <nav className="nav" aria-label="Navegacao principal">
        {Object.entries({ dashboard: "Painel", patients: "Pacientes", plan: "PTI", handoff: "Plantao", reports: "Indicadores" }).map(([key, label]) => <button key={key} className={`nav-item ${view === key ? "active" : ""}`} onClick={() => setView(key)}>{label}</button>)}
      </nav>
      <div className="session-card"><span>{isDemo ? "Modo atual" : "Logado como"}</span><strong>{isDemo ? "Demonstracao" : session.user.email}</strong><small>{isDemo ? "Nenhum dado real conectado" : "Acesso autenticado"}</small></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><p className="eyebrow">Processo de visita multiprofissional</p><h1>{titles[view]}</h1></div><div className="top-actions"><label className="search"><span>Buscar</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Paciente, leito ou diagnostico" /></label><button className="primary-action" onClick={() => selected ? openPlan(selected) : notify("Selecione um paciente antes de criar o PTI.")}>Novo PTI</button></div></header>
      {isDemo && <div className="demo-banner">Modo demonstracao: conecte o Supabase e entre com um usuario autorizado antes de usar dados reais.</div>}
      {view === "dashboard" && <Dashboard patients={patients} goals={goals} onShowPatients={() => setView("patients")} onOpenPlan={openPlan} />}
      {view === "patients" && <Patients patients={shownPatients} filter={filter} setFilter={setFilter} sortRisk={sortRisk} setSortRisk={setSortRisk} onOpenPlan={openPlan} loading={loading} />}
      {view === "plan" && <Plan patient={selected} goals={goals} setGoals={setGoals} addGoal={addGoal} saveGoal={saveGoal} notify={notify} />}
      {view === "handoff" && <Handoff patients={patients} />}
      {view === "reports" && <Reports goals={goals} />}
      <Auth session={session} onDone={loadPatients} notify={notify} />
    </main>
    <div className={`toast ${toast ? "show" : ""}`} role="status">{toast}</div>
  </div>;
}

function Dashboard({ patients, goals, onShowPatients, onOpenPlan }) { const reached = goals.length ? Math.round(goals.filter((goal) => goal.status === "atingida").length / goals.length * 100) : 0; return <section className="view active"><div className="metric-grid"><Metric label="PTIs ativos" value={patients.filter((p) => p.plan).length} note="Planos em acompanhamento"/><Metric label="Pacientes internados" value={patients.length} note="Dados carregados do sistema"/><Metric label="Metas atingidas" value={`${reached}%`} note="No PTI selecionado"/><Metric label="Pendencias de alta" value="-" note="Sera apurado com os planos de alta" urgent/></div><div className="content-grid"><section className="panel"><div className="panel-heading"><h2>Prioridades do dia</h2><button className="ghost-action" onClick={onShowPatients}>Ver lista</button></div><div className="priority-list">{[...patients].sort((a,b) => b.risk-a.risk).slice(0,4).map((p) => <div className="priority-item" key={p.id}><div><strong>{p.full_name}</strong><span>{p.bed} · {p.priority}</span></div><button className="ghost-action" onClick={() => onOpenPlan(p)}>Abrir PTI</button></div>)}</div></section><section className="panel"><div className="panel-heading"><h2>Agenda multiprofissional</h2><span className="tag">Hoje</span></div><div className="timeline"><div><time>08:00</time><strong>Reuniao rapida</strong><span>Alinhamento de casos prioritarios</span></div><div><time>08:30</time><strong>Visita beira leito</strong><span>Enfermaria e UTI</span></div><div><time>13:00</time><strong>Passagem de plantao</strong><span>Metas e pendencias</span></div></div></section></div></section>; }
function Metric({ label, value, note, urgent }) { return <article className={`metric ${urgent ? "urgent" : ""}`}><span>{label}</span><strong>{value}</strong><small>{note}</small></article>; }
function Patients({ patients, filter, setFilter, sortRisk, setSortRisk, onOpenPlan, loading }) { return <section className="view active"><div className="toolbar"><div className="segmented">{["Todos", "Enfermaria", "UTI"].map((unit) => <button key={unit} className={`segment ${filter === unit ? "active" : ""}`} onClick={() => setFilter(unit)}>{unit}</button>)}</div><button className="secondary-action" onClick={() => setSortRisk(!sortRisk)}>{sortRisk ? "Ordem alfabetica" : "Ordenar por risco"}</button></div><div className="table-wrap"><table><thead><tr><th>Paciente</th><th>Unidade</th><th>Leito</th><th>Diagnostico</th><th>PTI</th><th></th></tr></thead><tbody>{loading ? <tr><td colSpan="6">Carregando pacientes...</td></tr> : patients.map((p) => <tr key={p.id}><td><strong>{p.full_name}</strong><br/><small>{p.age || "-"} anos</small></td><td>{unitLabel(p)}</td><td>{p.bed}</td><td>{p.main_diagnosis}</td><td><span className={`status ${p.plan?.status === "ativo" ? "updated" : "review"}`}>{p.plan ? statusLabel(p.plan.status) : "Pendente"}</span></td><td><button className="ghost-action" onClick={() => onOpenPlan(p)}>Abrir PTI</button></td></tr>)}</tbody></table></div></section>; }
function Plan({ patient, goals, setGoals, addGoal, saveGoal, notify }) { const [tab, setTab] = useState("goals"); if (!patient) return <section className="view active"><div className="panel">Selecione um paciente na lista.</div></section>; const update = (id, field, value) => setGoals((all) => all.map((goal) => goal.id === id ? { ...goal, [field]: value } : goal)); return <section className="view active"><div className="plan-layout"><aside className="patient-summary"><div className="avatar">{initials(patient.full_name)}</div><h2>{patient.full_name}</h2><p>{patient.age || "-"} anos · Leito {patient.bed} · {unitLabel(patient)}</p><dl><div><dt>Diagnostico</dt><dd>{patient.main_diagnosis}</dd></div><div><dt>Tipo</dt><dd>{patient.patient_type || "Clinico"}</dd></div></dl><button className="secondary-action full" onClick={() => notify("Ciencia do paciente/familia registrada.")}>Registrar ciencia familiar</button></aside><div className="plan-workspace"><div className="tabs">{[["goals","Meta terapeutica"],["ward","Eixos assistenciais"],["icu","UTI 7 dias"],["discharge","Plano de alta"]].map(([key,label]) => <button key={key} className={`tab ${tab === key ? "active" : ""}`} onClick={() => setTab(key)}>{label}</button>)}</div>{tab === "goals" && <div className="tab-panel active"><div className="panel-heading"><h2>Metas terapeuticas</h2><button className="primary-action small" onClick={addGoal}>Adicionar meta</button></div><div className="goals-list">{goals.map((goal) => <article className="goal-card" key={goal.id}><div className="goal-top"><div><input className="goal-title-input" value={goal.goal} onChange={(e) => update(goal.id, "goal", e.target.value)}/><p>Defina responsavel, prazo e criterio de acompanhamento.</p></div><span className={`tag ${goal.status === "atingida" ? "ok" : goal.status === "nao_atingida" ? "high" : "warn"}`}>{goalLabel(goal.status)}</span></div><div className="goal-fields"><label>Prazo<input type="date" value={goal.due_date || ""} onChange={(e) => update(goal.id,"due_date",e.target.value)}/></label><label>Status<select value={goal.status} onChange={(e) => update(goal.id,"status",e.target.value)}><option value="pendente">Pendente</option><option value="atingida">Atingida</option><option value="parcialmente_atingida">Parcialmente atingida</option><option value="nao_atingida">Nao atingida</option></select></label>{goal.status === "atingida" && <label>Data de encerramento<input type="date" value={goal.closed_at || ""} onChange={(e) => update(goal.id,"closed_at",e.target.value)}/></label>}{goal.status === "parcialmente_atingida" && <label>Nova data<input type="date" value={goal.new_due_date || ""} onChange={(e) => update(goal.id,"new_due_date",e.target.value)}/></label>}{goal.status === "nao_atingida" && <><label>Nova meta<input value={goal.replacement_goal || ""} onChange={(e) => update(goal.id,"replacement_goal",e.target.value)}/></label><label>Novo prazo<input type="date" value={goal.replacement_due_date || ""} onChange={(e) => update(goal.id,"replacement_due_date",e.target.value)}/></label></>}<label className="wide">Justificativa / evolucao<textarea value={goal.justification || ""} onChange={(e) => update(goal.id,"justification",e.target.value)}/></label></div><button className="secondary-action" onClick={() => saveGoal(goal)}>Salvar meta</button></article>)}</div></div>}{tab === "ward" && <Axes/>}{tab === "icu" && <Icu/>}{tab === "discharge" && <Discharge notify={notify}/>}</div></div></section>; }
function Axes() { return <div className="axis-grid">{["Acolhimento e escuta", "Educacao em saude", "Mobilizacao e funcionalidade", "Suporte emocional e espiritual", "Articulacao e continuidade"].map((title) => <article className="axis-card" key={title}><h3>{title}</h3><label><input type="checkbox" defaultChecked/> Acao registrada pela equipe</label><textarea placeholder="Evolucao e proximo passo"/></article>)}</div>; }
function Icu() { return <div className="icu-grid">{Array.from({ length: 7 }, (_, index) => <article className="icu-day" key={index}><h3>Dia {index + 1}</h3><label>Meta / conduta<textarea defaultValue={index === 0 ? "Controle infeccioso e estabilidade hemodinamica." : "Revisar condutas, exames e resposta clinica."}/></label><label>Revisao diaria<input defaultValue={index < 3 ? "Registrada" : "Pendente"}/></label></article>)}</div>; }
function Discharge({ notify }) { return <div className="tab-panel active"><div className="form-grid"><label>Previsao de alta<input type="date"/></label><label>Cuidador/familia de referencia<input placeholder="Nome e vinculo"/></label><label className="wide">Pendencias para alta<textarea/></label><label className="wide">Recursos acionados<textarea/></label></div><button className="primary-action" onClick={() => notify("Plano de alta registrado no formulario.")}>Salvar plano de alta</button></div>; }
function Handoff({ patients }) { return <section className="view active"><div className="handoff-board">{patients.map((p) => <article className="handoff-card" key={p.id}><div className="panel-heading"><h3>{p.full_name}</h3><span className="tag">{p.bed}</span></div><ul><li>Meta do dia: {p.priority}</li><li>PTI: {p.plan ? statusLabel(p.plan.status) : "Pendente"}</li><li>Unidade: {unitLabel(p)}</li></ul></article>)}</div></section>; }
function Reports({ goals }) { const total = goals.length || 1; const pct = (status) => Math.round(goals.filter((g) => g.status === status).length / total * 100); return <section className="view active"><div className="report-grid"><article className="panel"><h2>Distribuicao das metas</h2><div className="bars"><div style={{"--value": `${pct("atingida")}%`}}><span>Atingidas</span><strong>{pct("atingida")}%</strong></div><div style={{"--value": `${pct("parcialmente_atingida")}%`}}><span>Parciais</span><strong>{pct("parcialmente_atingida")}%</strong></div><div style={{"--value": `${pct("nao_atingida")}%`}}><span>Nao atingidas</span><strong>{pct("nao_atingida")}%</strong></div></div></article><article className="panel"><h2>Indicadores</h2><p>Os indicadores passam a refletir os dados cadastrados assim que houver usuarios autenticados.</p></article></div></section>; }
function Auth({ session, onDone, notify }) { const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [open, setOpen] = useState(false); if (!isSupabaseConfigured) return null; async function signIn(e) { e.preventDefault(); const { error } = await supabase.auth.signInWithPassword({ email, password }); if (error) return notify("Nao foi possivel entrar: " + error.message); setOpen(false); onDone(); notify("Acesso realizado."); } return <div className="auth-control">{session ? <button className="ghost-action" onClick={() => supabase.auth.signOut()}>Sair</button> : <><button className="ghost-action" onClick={() => setOpen(!open)}>Entrar</button>{open && <form className="auth-form" onSubmit={signIn}><label>E-mail<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}/></label><label>Senha<input type="password" required value={password} onChange={(e) => setPassword(e.target.value)}/></label><button className="primary-action">Entrar</button></form>}</>}</div>; }
