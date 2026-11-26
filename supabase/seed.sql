-- Santa Casa | PTI Multiprofissional
-- Dados ficticios para testar o MVP.
-- Execute depois da migracao inicial, se quiser popular o banco.

insert into patients (
  full_name,
  age,
  hospital_record,
  bed,
  unit_id,
  main_diagnosis,
  comorbidities,
  patient_type,
  admission_date
)
select
  'Joao Martins',
  68,
  'SC-0001',
  '214',
  units.id,
  'Pneumonia comunitaria',
  'Hipertensao arterial; diabetes tipo 2',
  'Clinico com comorbidades',
  '2026-07-02'
from units
where units.name = 'Enfermaria Norte'
limit 1;

insert into patients (
  full_name,
  age,
  hospital_record,
  bed,
  unit_id,
  main_diagnosis,
  comorbidities,
  patient_type,
  admission_date
)
select
  'Ana Costa',
  54,
  'SC-0002',
  'UTI 02',
  units.id,
  'Sepse urinaria',
  'Doenca renal cronica',
  'Renal',
  '2026-07-01'
from units
where units.name = 'UTI 2'
limit 1;

insert into therapeutic_plans (
  patient_id,
  unit_type,
  status,
  start_date,
  patient_family_communicated,
  patient_family_communicated_at,
  patient_family_communication_note
)
select
  patients.id,
  units.type,
  'ativo',
  current_date,
  true,
  now(),
  'Plano comunicado a familiar de referencia em visita multiprofissional.'
from patients
join units on units.id = patients.unit_id
where patients.hospital_record in ('SC-0001', 'SC-0002');

insert into therapeutic_goals (
  plan_id,
  problem_description,
  goal,
  due_date,
  status,
  new_due_date,
  justification
)
select
  therapeutic_plans.id,
  'Troca gasosa prejudicada',
  'Manter saturacao acima de 94% em ar ambiente',
  current_date + interval '4 days',
  'parcialmente_atingida',
  current_date + interval '6 days',
  'Evolucao favoravel, ainda com necessidade de acompanhamento respiratorio.'
from therapeutic_plans
join patients on patients.id = therapeutic_plans.patient_id
where patients.hospital_record = 'SC-0001';

insert into therapeutic_goals (
  plan_id,
  problem_description,
  goal,
  due_date,
  status,
  closed_at,
  justification
)
select
  therapeutic_plans.id,
  'Educacao em saude para alta',
  'Paciente e familia orientados sobre sinais de alerta',
  current_date + interval '2 days',
  'atingida',
  current_date,
  'Orientacoes realizadas e compreendidas pela familia.'
from therapeutic_plans
join patients on patients.id = therapeutic_plans.patient_id
where patients.hospital_record = 'SC-0001';

insert into icu_daily_reviews (
  plan_id,
  day_number,
  goal_or_conduct,
  review_note
)
select
  therapeutic_plans.id,
  day_number,
  case
    when day_number = 1 then 'Controle infeccioso e estabilidade hemodinamica.'
    when day_number = 2 then 'Reavaliar resposta a antibioticoterapia.'
    else 'Revisar condutas, exames e resposta clinica.'
  end,
  case
    when day_number <= 2 then 'Registrado em visita diaria.'
    else 'Pendente de revisao.'
  end
from therapeutic_plans
join patients on patients.id = therapeutic_plans.patient_id
cross join generate_series(1, 7) as day_number
where patients.hospital_record = 'SC-0002';

insert into discharge_plans (
  plan_id,
  expected_discharge_date,
  pending_items,
  caregiver_reference,
  support_resources
)
select
  therapeutic_plans.id,
  current_date + interval '5 days',
  'Reavaliar necessidade de oxigenio domiciliar; concluir orientacao familiar; validar retorno ambulatorial.',
  'Maria Martins - filha',
  'Assistencia social, fisioterapia e nutricao.'
from therapeutic_plans
join patients on patients.id = therapeutic_plans.patient_id
where patients.hospital_record = 'SC-0001';
