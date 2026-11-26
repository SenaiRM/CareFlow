-- Segregacao de acesso por unidade (LGPD).
-- Profissionais aprovados enxergam apenas pacientes/dados da propria unidade.
-- Administradores/gestores (is_admin) continuam vendo todas as unidades.
-- Depende de: is_approved(), is_admin() (migrations 202608240001/240002).

-- Unidade do usuario autenticado atual (nulo = sem unidade => nao ve PHI de nenhuma).
create or replace function public.current_unit_id()
returns uuid
language sql
security definer
set search_path = ''
stable
as $$
  select unit_id
  from public.professional_profiles
  where id = auth.uid();
$$;

-- Predicado reutilizavel: aprovado E (admin OU da mesma unidade do paciente).
-- Implementado inline nas politicas abaixo para manter o planner eficiente.

-- ---------- patients (unidade direta) ----------
drop policy if exists "approved can access patients" on public.patients;
create policy "approved can access patients"
  on public.patients for all
  to authenticated
  using (
    public.is_approved()
    and (public.is_admin() or unit_id = public.current_unit_id())
  )
  with check (
    public.is_approved()
    and (public.is_admin() or unit_id = public.current_unit_id())
  );

-- ---------- therapeutic_plans (unidade via paciente) ----------
drop policy if exists "approved can access plans" on public.therapeutic_plans;
create policy "approved can access plans"
  on public.therapeutic_plans for all
  to authenticated
  using (
    public.is_approved()
    and (public.is_admin() or exists (
      select 1 from public.patients pt
      where pt.id = therapeutic_plans.patient_id
        and pt.unit_id = public.current_unit_id()
    ))
  )
  with check (
    public.is_approved()
    and (public.is_admin() or exists (
      select 1 from public.patients pt
      where pt.id = therapeutic_plans.patient_id
        and pt.unit_id = public.current_unit_id()
    ))
  );

-- ---------- Tabelas-filhas ligadas por plan_id (unidade via plano -> paciente) ----------
-- Macro conceitual repetida para cada tabela: aprovado E (admin OU o plano pertence
-- a um paciente da unidade do usuario).

-- plan_support_resources
drop policy if exists "approved can access support resources" on public.plan_support_resources;
create policy "approved can access support resources"
  on public.plan_support_resources for all
  to authenticated
  using (
    public.is_approved() and (public.is_admin() or exists (
      select 1 from public.therapeutic_plans tp
      join public.patients pt on pt.id = tp.patient_id
      where tp.id = plan_support_resources.plan_id
        and pt.unit_id = public.current_unit_id()
    ))
  )
  with check (
    public.is_approved() and (public.is_admin() or exists (
      select 1 from public.therapeutic_plans tp
      join public.patients pt on pt.id = tp.patient_id
      where tp.id = plan_support_resources.plan_id
        and pt.unit_id = public.current_unit_id()
    ))
  );

-- therapeutic_goals
drop policy if exists "approved can access goals" on public.therapeutic_goals;
create policy "approved can access goals"
  on public.therapeutic_goals for all
  to authenticated
  using (
    public.is_approved() and (public.is_admin() or exists (
      select 1 from public.therapeutic_plans tp
      join public.patients pt on pt.id = tp.patient_id
      where tp.id = therapeutic_goals.plan_id
        and pt.unit_id = public.current_unit_id()
    ))
  )
  with check (
    public.is_approved() and (public.is_admin() or exists (
      select 1 from public.therapeutic_plans tp
      join public.patients pt on pt.id = tp.patient_id
      where tp.id = therapeutic_goals.plan_id
        and pt.unit_id = public.current_unit_id()
    ))
  );

-- ward_axis_actions
drop policy if exists "approved can access ward actions" on public.ward_axis_actions;
create policy "approved can access ward actions"
  on public.ward_axis_actions for all
  to authenticated
  using (
    public.is_approved() and (public.is_admin() or exists (
      select 1 from public.therapeutic_plans tp
      join public.patients pt on pt.id = tp.patient_id
      where tp.id = ward_axis_actions.plan_id
        and pt.unit_id = public.current_unit_id()
    ))
  )
  with check (
    public.is_approved() and (public.is_admin() or exists (
      select 1 from public.therapeutic_plans tp
      join public.patients pt on pt.id = tp.patient_id
      where tp.id = ward_axis_actions.plan_id
        and pt.unit_id = public.current_unit_id()
    ))
  );

-- therapeutic_visits
drop policy if exists "approved can access visits" on public.therapeutic_visits;
create policy "approved can access visits"
  on public.therapeutic_visits for all
  to authenticated
  using (
    public.is_approved() and (public.is_admin() or exists (
      select 1 from public.therapeutic_plans tp
      join public.patients pt on pt.id = tp.patient_id
      where tp.id = therapeutic_visits.plan_id
        and pt.unit_id = public.current_unit_id()
    ))
  )
  with check (
    public.is_approved() and (public.is_admin() or exists (
      select 1 from public.therapeutic_plans tp
      join public.patients pt on pt.id = tp.patient_id
      where tp.id = therapeutic_visits.plan_id
        and pt.unit_id = public.current_unit_id()
    ))
  );

-- icu_daily_reviews
drop policy if exists "approved can access icu reviews" on public.icu_daily_reviews;
create policy "approved can access icu reviews"
  on public.icu_daily_reviews for all
  to authenticated
  using (
    public.is_approved() and (public.is_admin() or exists (
      select 1 from public.therapeutic_plans tp
      join public.patients pt on pt.id = tp.patient_id
      where tp.id = icu_daily_reviews.plan_id
        and pt.unit_id = public.current_unit_id()
    ))
  )
  with check (
    public.is_approved() and (public.is_admin() or exists (
      select 1 from public.therapeutic_plans tp
      join public.patients pt on pt.id = tp.patient_id
      where tp.id = icu_daily_reviews.plan_id
        and pt.unit_id = public.current_unit_id()
    ))
  );

-- discharge_plans
drop policy if exists "approved can access discharge plans" on public.discharge_plans;
create policy "approved can access discharge plans"
  on public.discharge_plans for all
  to authenticated
  using (
    public.is_approved() and (public.is_admin() or exists (
      select 1 from public.therapeutic_plans tp
      join public.patients pt on pt.id = tp.patient_id
      where tp.id = discharge_plans.plan_id
        and pt.unit_id = public.current_unit_id()
    ))
  )
  with check (
    public.is_approved() and (public.is_admin() or exists (
      select 1 from public.therapeutic_plans tp
      join public.patients pt on pt.id = tp.patient_id
      where tp.id = discharge_plans.plan_id
        and pt.unit_id = public.current_unit_id()
    ))
  );

-- plan_reviews
drop policy if exists "approved can access reviews" on public.plan_reviews;
create policy "approved can access reviews"
  on public.plan_reviews for all
  to authenticated
  using (
    public.is_approved() and (public.is_admin() or exists (
      select 1 from public.therapeutic_plans tp
      join public.patients pt on pt.id = tp.patient_id
      where tp.id = plan_reviews.plan_id
        and pt.unit_id = public.current_unit_id()
    ))
  )
  with check (
    public.is_approved() and (public.is_admin() or exists (
      select 1 from public.therapeutic_plans tp
      join public.patients pt on pt.id = tp.patient_id
      where tp.id = plan_reviews.plan_id
        and pt.unit_id = public.current_unit_id()
    ))
  );

-- patient_satisfaction_surveys
drop policy if exists "approved can access satisfaction surveys" on public.patient_satisfaction_surveys;
create policy "approved can access satisfaction surveys"
  on public.patient_satisfaction_surveys for all
  to authenticated
  using (
    public.is_approved() and (public.is_admin() or exists (
      select 1 from public.therapeutic_plans tp
      join public.patients pt on pt.id = tp.patient_id
      where tp.id = patient_satisfaction_surveys.plan_id
        and pt.unit_id = public.current_unit_id()
    ))
  )
  with check (
    public.is_approved() and (public.is_admin() or exists (
      select 1 from public.therapeutic_plans tp
      join public.patients pt on pt.id = tp.patient_id
      where tp.id = patient_satisfaction_surveys.plan_id
        and pt.unit_id = public.current_unit_id()
    ))
  );

-- plan_review_signatures (unidade via review -> plano -> paciente)
drop policy if exists "approved can access review signatures" on public.plan_review_signatures;
create policy "approved can access review signatures"
  on public.plan_review_signatures for all
  to authenticated
  using (
    public.is_approved() and (public.is_admin() or exists (
      select 1 from public.plan_reviews pr
      join public.therapeutic_plans tp on tp.id = pr.plan_id
      join public.patients pt on pt.id = tp.patient_id
      where pr.id = plan_review_signatures.review_id
        and pt.unit_id = public.current_unit_id()
    ))
  )
  with check (
    public.is_approved() and (public.is_admin() or exists (
      select 1 from public.plan_reviews pr
      join public.therapeutic_plans tp on tp.id = pr.plan_id
      join public.patients pt on pt.id = tp.patient_id
      where pr.id = plan_review_signatures.review_id
        and pt.unit_id = public.current_unit_id()
    ))
  );

-- Indice de apoio (paciente por unidade ja existe: patients_unit_id_idx).
-- Observacao: perfis sem unit_id (ex.: recem aprovados sem unidade) nao veem
-- nenhum paciente ate o admin atribuir a unidade. Comportamento fail-closed.
