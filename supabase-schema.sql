-- Santa Casa | PTI Multiprofissional
-- Modelo inicial para Supabase/PostgreSQL.
-- Execute este arquivo no SQL Editor do Supabase em um projeto novo.

create extension if not exists "pgcrypto";

create type unit_type as enum ('enfermaria', 'uti');
create type plan_status as enum ('rascunho', 'ativo', 'em_revisao', 'encerrado', 'cancelado');
create type goal_status as enum ('pendente', 'atingida', 'parcialmente_atingida', 'nao_atingida');
create type professional_category as enum (
  'medico',
  'enfermagem',
  'fisioterapia',
  'nutricao',
  'psicologia',
  'assistencia_social',
  'farmacia',
  'fonoaudiologia',
  'terapia_ocupacional',
  'odontologia',
  'gestao',
  'administrador'
);

create table units (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type unit_type not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table professional_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  category professional_category not null,
  council_registration text,
  institutional_email text not null unique,
  unit_id uuid references units(id),
  role text not null default 'profissional',
  status text not null default 'pendente',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table patients (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  age integer,
  hospital_record text,
  bed text not null,
  unit_id uuid not null references units(id),
  main_diagnosis text not null,
  comorbidities text,
  patient_type text,
  admission_date date,
  responsible_physician_id uuid references professional_profiles(id),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table therapeutic_plans (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients(id) on delete cascade,
  unit_type unit_type not null,
  status plan_status not null default 'ativo',
  billing_start date,
  billing_end date,
  start_date date not null default current_date,
  end_date date,
  created_by uuid references professional_profiles(id),
  official_record_author_id uuid references professional_profiles(id),
  official_recorded_at timestamptz,
  patient_family_communicated boolean not null default false,
  patient_family_communicated_at timestamptz,
  patient_family_communication_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table plan_support_resources (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references therapeutic_plans(id) on delete cascade,
  resource_name text not null,
  notes text,
  created_at timestamptz not null default now()
);

create table therapeutic_goals (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references therapeutic_plans(id) on delete cascade,
  problem_description text,
  goal text not null,
  responsible_professional_id uuid references professional_profiles(id),
  due_date date,
  status goal_status not null default 'pendente',
  closed_at date,
  new_due_date date,
  replacement_goal text,
  replacement_due_date date,
  justification text,
  discharge_forecast date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint goal_status_required_fields check (
    status = 'pendente'
    or (status = 'atingida' and closed_at is not null)
    or (status = 'parcialmente_atingida' and new_due_date is not null)
    or (status = 'nao_atingida' and replacement_goal is not null and replacement_due_date is not null)
  )
);

create table ward_axis_actions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references therapeutic_plans(id) on delete cascade,
  axis_name text not null,
  action_description text not null,
  selected boolean not null default true,
  notes text,
  responsible_professional_id uuid references professional_profiles(id),
  created_at timestamptz not null default now()
);

create table therapeutic_visits (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references therapeutic_plans(id) on delete cascade,
  visit_date date not null default current_date,
  sequence_number integer not null,
  focus text not null,
  actions_performed text,
  patient_response text,
  next_steps text,
  responsible_professional_id uuid references professional_profiles(id),
  signed_at timestamptz,
  created_at timestamptz not null default now()
);

create table icu_daily_reviews (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references therapeutic_plans(id) on delete cascade,
  day_number integer not null check (day_number between 1 and 7),
  goal_or_conduct text not null,
  review_note text,
  reviewed_by uuid references professional_profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (plan_id, day_number)
);

create table discharge_plans (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null unique references therapeutic_plans(id) on delete cascade,
  expected_discharge_date date,
  pending_items text,
  caregiver_reference text,
  support_resources text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table plan_reviews (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references therapeutic_plans(id) on delete cascade,
  review_date date not null default current_date,
  reason text not null,
  adjustments text,
  created_by uuid references professional_profiles(id),
  created_at timestamptz not null default now()
);

create table plan_review_signatures (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references plan_reviews(id) on delete cascade,
  category professional_category not null,
  professional_id uuid references professional_profiles(id),
  signed_at timestamptz,
  unique (review_id, category)
);

create table patient_satisfaction_surveys (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references therapeutic_plans(id) on delete cascade,
  score integer check (score between 1 and 5),
  comment text,
  answered_by text,
  created_at timestamptz not null default now()
);

create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references professional_profiles(id),
  action text not null,
  entity_name text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index patients_unit_id_idx on patients(unit_id);
create index patients_active_idx on patients(active);
create index therapeutic_plans_patient_id_idx on therapeutic_plans(patient_id);
create index therapeutic_plans_status_idx on therapeutic_plans(status);
create index therapeutic_goals_plan_id_idx on therapeutic_goals(plan_id);
create index therapeutic_goals_status_idx on therapeutic_goals(status);
create index therapeutic_visits_plan_id_idx on therapeutic_visits(plan_id);
create index icu_daily_reviews_plan_id_idx on icu_daily_reviews(plan_id);
create index audit_logs_actor_id_idx on audit_logs(actor_id);

alter table units enable row level security;
alter table professional_profiles enable row level security;
alter table patients enable row level security;
alter table therapeutic_plans enable row level security;
alter table plan_support_resources enable row level security;
alter table therapeutic_goals enable row level security;
alter table ward_axis_actions enable row level security;
alter table therapeutic_visits enable row level security;
alter table icu_daily_reviews enable row level security;
alter table discharge_plans enable row level security;
alter table plan_reviews enable row level security;
alter table plan_review_signatures enable row level security;
alter table patient_satisfaction_surveys enable row level security;
alter table audit_logs enable row level security;

-- Politicas iniciais para MVP autenticado.
-- Antes de usar dados reais, refine por unidade, perfil profissional e LGPD.

create policy "authenticated can read units"
  on units for select
  to authenticated
  using (true);

create policy "authenticated can read profiles"
  on professional_profiles for select
  to authenticated
  using (true);

create policy "users can read own profile"
  on professional_profiles for select
  to authenticated
  using (id = auth.uid());

create policy "authenticated can read patients"
  on patients for select
  to authenticated
  using (true);

create policy "authenticated can manage patients"
  on patients for all
  to authenticated
  using (true)
  with check (true);

create policy "authenticated can read plans"
  on therapeutic_plans for select
  to authenticated
  using (true);

create policy "authenticated can manage plans"
  on therapeutic_plans for all
  to authenticated
  using (true)
  with check (true);

create policy "authenticated can manage support resources"
  on plan_support_resources for all
  to authenticated
  using (true)
  with check (true);

create policy "authenticated can manage goals"
  on therapeutic_goals for all
  to authenticated
  using (true)
  with check (true);

create policy "authenticated can manage ward actions"
  on ward_axis_actions for all
  to authenticated
  using (true)
  with check (true);

create policy "authenticated can manage visits"
  on therapeutic_visits for all
  to authenticated
  using (true)
  with check (true);

create policy "authenticated can manage icu reviews"
  on icu_daily_reviews for all
  to authenticated
  using (true)
  with check (true);

create policy "authenticated can manage discharge plans"
  on discharge_plans for all
  to authenticated
  using (true)
  with check (true);

create policy "authenticated can manage reviews"
  on plan_reviews for all
  to authenticated
  using (true)
  with check (true);

create policy "authenticated can manage review signatures"
  on plan_review_signatures for all
  to authenticated
  using (true)
  with check (true);

create policy "authenticated can manage satisfaction surveys"
  on patient_satisfaction_surveys for all
  to authenticated
  using (true)
  with check (true);

create policy "authenticated can read audit logs"
  on audit_logs for select
  to authenticated
  using (true);

create policy "authenticated can insert audit logs"
  on audit_logs for insert
  to authenticated
  with check (true);

insert into units (name, type) values
  ('Enfermaria Norte', 'enfermaria'),
  ('Enfermaria Sul', 'enfermaria'),
  ('UTI 2', 'uti');
