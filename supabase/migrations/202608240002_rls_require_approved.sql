-- Hardening de RLS: exige perfil APROVADO para acessar dados clinicos (PHI).
-- Antes desta migracao, qualquer usuario autenticado (mesmo 'pendente') podia
-- ler e gravar todos os prontuarios. Aqui trocamos 'using (true)' por
-- 'using (public.is_approved())' nas tabelas sensiveis.

-- O usuario autenticado atual tem um perfil aprovado/ativo?
-- security definer + search_path vazio evita recursao de RLS.
create or replace function public.is_approved()
returns boolean
language sql
security definer
set search_path = ''
stable
as $$
  select exists (
    select 1
    from public.professional_profiles p
    where p.id = auth.uid()
      and p.status in ('aprovado', 'ativo')
  );
$$;

-- ------------------------------------------------------------------
-- professional_profiles: leitura para aprovados (admins veem todos) ou o proprio.
-- Mantem "users can read own profile" (perfil pendente le o proprio status).
-- ------------------------------------------------------------------
drop policy if exists "authenticated can read profiles" on public.professional_profiles;
drop policy if exists "approved can read profiles" on public.professional_profiles;
create policy "approved can read profiles"
  on public.professional_profiles for select
  to authenticated
  using (public.is_approved() or id = auth.uid());

-- ------------------------------------------------------------------
-- Tabelas clinicas: leitura e escrita apenas para perfis aprovados.
-- ------------------------------------------------------------------

-- patients
drop policy if exists "authenticated can read patients" on public.patients;
drop policy if exists "authenticated can manage patients" on public.patients;
drop policy if exists "approved can access patients" on public.patients;
create policy "approved can access patients"
  on public.patients for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

-- therapeutic_plans
drop policy if exists "authenticated can read plans" on public.therapeutic_plans;
drop policy if exists "authenticated can manage plans" on public.therapeutic_plans;
drop policy if exists "approved can access plans" on public.therapeutic_plans;
create policy "approved can access plans"
  on public.therapeutic_plans for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

-- plan_support_resources
drop policy if exists "authenticated can manage support resources" on public.plan_support_resources;
drop policy if exists "approved can access support resources" on public.plan_support_resources;
create policy "approved can access support resources"
  on public.plan_support_resources for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

-- therapeutic_goals
drop policy if exists "authenticated can manage goals" on public.therapeutic_goals;
drop policy if exists "approved can access goals" on public.therapeutic_goals;
create policy "approved can access goals"
  on public.therapeutic_goals for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

-- ward_axis_actions
drop policy if exists "authenticated can manage ward actions" on public.ward_axis_actions;
drop policy if exists "approved can access ward actions" on public.ward_axis_actions;
create policy "approved can access ward actions"
  on public.ward_axis_actions for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

-- therapeutic_visits
drop policy if exists "authenticated can manage visits" on public.therapeutic_visits;
drop policy if exists "approved can access visits" on public.therapeutic_visits;
create policy "approved can access visits"
  on public.therapeutic_visits for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

-- icu_daily_reviews
drop policy if exists "authenticated can manage icu reviews" on public.icu_daily_reviews;
drop policy if exists "approved can access icu reviews" on public.icu_daily_reviews;
create policy "approved can access icu reviews"
  on public.icu_daily_reviews for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

-- discharge_plans
drop policy if exists "authenticated can manage discharge plans" on public.discharge_plans;
drop policy if exists "approved can access discharge plans" on public.discharge_plans;
create policy "approved can access discharge plans"
  on public.discharge_plans for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

-- plan_reviews
drop policy if exists "authenticated can manage reviews" on public.plan_reviews;
drop policy if exists "approved can access reviews" on public.plan_reviews;
create policy "approved can access reviews"
  on public.plan_reviews for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

-- plan_review_signatures
drop policy if exists "authenticated can manage review signatures" on public.plan_review_signatures;
drop policy if exists "approved can access review signatures" on public.plan_review_signatures;
create policy "approved can access review signatures"
  on public.plan_review_signatures for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

-- patient_satisfaction_surveys
drop policy if exists "authenticated can manage satisfaction surveys" on public.patient_satisfaction_surveys;
drop policy if exists "approved can access satisfaction surveys" on public.patient_satisfaction_surveys;
create policy "approved can access satisfaction surveys"
  on public.patient_satisfaction_surveys for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

-- audit_logs: aprovados leem; aprovados inserem (o actor deve ser o proprio usuario).
drop policy if exists "authenticated can read audit logs" on public.audit_logs;
drop policy if exists "authenticated can insert audit logs" on public.audit_logs;
drop policy if exists "approved can read audit logs" on public.audit_logs;
drop policy if exists "approved can insert audit logs" on public.audit_logs;
create policy "approved can read audit logs"
  on public.audit_logs for select
  to authenticated
  using (public.is_approved());
create policy "approved can insert audit logs"
  on public.audit_logs for insert
  to authenticated
  with check (public.is_approved() and actor_id = auth.uid());

-- Observacao: 'units' permanece legivel por qualquer autenticado (nao e PHI:
-- apenas nomes de setores). A segregacao por unidade (unit_id) fica para uma
-- proxima etapa, junto com o registro efetivo em audit_logs.
