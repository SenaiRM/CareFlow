-- ============================================================
-- APLICAR AGORA no SQL Editor do Supabase.
-- Junta as migrations 3 e 4. Pode ser rodado mais de uma vez
-- com seguranca (idempotente). NAO inclui a criacao do admin:
-- veja o bloco final comentado.
-- ============================================================

-- ---------- MIGRATION 3: aprovacao de perfis ----------

create or replace function public.is_admin()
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
      and (p.role in ('admin', 'gestor') or p.category in ('administrador', 'gestao'))
      and p.status in ('aprovado', 'ativo')
  );
$$;

drop policy if exists "admins can update profiles" on public.professional_profiles;
create policy "admins can update profiles"
  on public.professional_profiles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "users can update own profile" on public.professional_profiles;
create policy "users can update own profile"
  on public.professional_profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create or replace function public.protect_profile_privilege_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- auth.uid() nulo = contexto de backend confiavel (SQL Editor, service_role):
  -- permite bootstrap do primeiro admin. Usuarios autenticados comuns nao passam.
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  new.status := old.status;
  new.role := old.role;
  return new;
end;
$$;

drop trigger if exists protect_profile_privilege on public.professional_profiles;
create trigger protect_profile_privilege
  before update on public.professional_profiles
  for each row execute procedure public.protect_profile_privilege_fields();

-- ---------- MIGRATION 4: RLS exige perfil aprovado ----------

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

drop policy if exists "authenticated can read profiles" on public.professional_profiles;
drop policy if exists "approved can read profiles" on public.professional_profiles;
create policy "approved can read profiles"
  on public.professional_profiles for select
  to authenticated
  using (public.is_approved() or id = auth.uid());

drop policy if exists "authenticated can read patients" on public.patients;
drop policy if exists "authenticated can manage patients" on public.patients;
drop policy if exists "approved can access patients" on public.patients;
create policy "approved can access patients"
  on public.patients for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

drop policy if exists "authenticated can read plans" on public.therapeutic_plans;
drop policy if exists "authenticated can manage plans" on public.therapeutic_plans;
drop policy if exists "approved can access plans" on public.therapeutic_plans;
create policy "approved can access plans"
  on public.therapeutic_plans for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

drop policy if exists "authenticated can manage support resources" on public.plan_support_resources;
drop policy if exists "approved can access support resources" on public.plan_support_resources;
create policy "approved can access support resources"
  on public.plan_support_resources for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

drop policy if exists "authenticated can manage goals" on public.therapeutic_goals;
drop policy if exists "approved can access goals" on public.therapeutic_goals;
create policy "approved can access goals"
  on public.therapeutic_goals for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

drop policy if exists "authenticated can manage ward actions" on public.ward_axis_actions;
drop policy if exists "approved can access ward actions" on public.ward_axis_actions;
create policy "approved can access ward actions"
  on public.ward_axis_actions for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

drop policy if exists "authenticated can manage visits" on public.therapeutic_visits;
drop policy if exists "approved can access visits" on public.therapeutic_visits;
create policy "approved can access visits"
  on public.therapeutic_visits for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

drop policy if exists "authenticated can manage icu reviews" on public.icu_daily_reviews;
drop policy if exists "approved can access icu reviews" on public.icu_daily_reviews;
create policy "approved can access icu reviews"
  on public.icu_daily_reviews for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

drop policy if exists "authenticated can manage discharge plans" on public.discharge_plans;
drop policy if exists "approved can access discharge plans" on public.discharge_plans;
create policy "approved can access discharge plans"
  on public.discharge_plans for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

drop policy if exists "authenticated can manage reviews" on public.plan_reviews;
drop policy if exists "approved can access reviews" on public.plan_reviews;
create policy "approved can access reviews"
  on public.plan_reviews for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

drop policy if exists "authenticated can manage review signatures" on public.plan_review_signatures;
drop policy if exists "approved can access review signatures" on public.plan_review_signatures;
create policy "approved can access review signatures"
  on public.plan_review_signatures for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

drop policy if exists "authenticated can manage satisfaction surveys" on public.patient_satisfaction_surveys;
drop policy if exists "approved can access satisfaction surveys" on public.patient_satisfaction_surveys;
create policy "approved can access satisfaction surveys"
  on public.patient_satisfaction_surveys for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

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

-- ============================================================
-- PRIMEIRO ADMIN (rodar DEPOIS de se cadastrar no app):
-- 1) No app, crie uma conta com seu e-mail real.
-- 2) Troque o e-mail abaixo, descomente e rode:
--
-- update public.professional_profiles
--   set role = 'admin', status = 'aprovado', category = 'gestao'
--   where institutional_email = 'seu-email@dominio.com';
--
-- Conferir:
-- select institutional_email, role, status, category
--   from public.professional_profiles;
-- ============================================================
