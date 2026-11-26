begin;
do $$
declare
  staff_id uuid := gen_random_uuid();
  pending_id uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  unit_a uuid := gen_random_uuid();
  unit_b uuid := gen_random_uuid();
  patient_a uuid := gen_random_uuid();
  patient_b uuid := gen_random_uuid();
  plan_a uuid := gen_random_uuid();
  plan_empty uuid := gen_random_uuid();
  plan_b uuid := gen_random_uuid();
  discharge_a uuid := gen_random_uuid();
  payload jsonb;
  denied boolean;
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (staff_id, staff_id::text || '@discharge-test.invalid', '{"full_name":"Discharge staff","category":"enfermagem"}'),
    (pending_id, pending_id::text || '@discharge-test.invalid', '{"full_name":"Discharge pending","category":"enfermagem"}'),
    (admin_id, admin_id::text || '@discharge-test.invalid', '{"full_name":"Discharge admin","category":"enfermagem"}');
  insert into public.units (id, name, type) values
    (unit_a, 'Discharge test A', 'enfermaria'), (unit_b, 'Discharge test B', 'uti');
  update public.professional_profiles set status = 'aprovado', unit_id = unit_a where id = staff_id;
  update public.professional_profiles set status = 'aprovado', role = 'admin' where id = admin_id;
  insert into public.patients (id, full_name, bed, unit_id, main_diagnosis) values
    (patient_a, 'Synthetic A', 'TEST-A', unit_a, 'Synthetic'),
    (patient_b, 'Synthetic B', 'TEST-B', unit_b, 'Synthetic');
  insert into public.therapeutic_plans (id, patient_id, unit_type) values
    (plan_a, patient_a, 'enfermaria'),
    (plan_empty, patient_a, 'enfermaria'),
    (plan_b, patient_b, 'uti');
  insert into public.discharge_plans (id, plan_id, pending_items) values
    (discharge_a, plan_a, 'Synthetic pending item'),
    (gen_random_uuid(), plan_b, 'Other unit item');

  perform set_config('request.jwt.claim.sub', staff_id::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', staff_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  payload := public.pti_get_discharge_plan(plan_a);
  if payload ->> 'id' <> discharge_a::text or payload ->> 'pending_items' <> 'Synthetic pending item' then
    raise exception 'FAIL: authorized discharge read';
  end if;
  if public.pti_get_discharge_plan(plan_empty) is not null then
    raise exception 'FAIL: empty discharge plan contract';
  end if;
  denied := false;
  begin perform public.pti_get_discharge_plan(plan_b);
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'FAIL: other unit read'; end if;
  denied := false;
  begin insert into public.discharge_plans (plan_id, pending_items) values (plan_b, 'Denied');
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'FAIL: other unit write'; end if;
  insert into public.discharge_plans (plan_id, pending_items, caregiver_reference)
    values (plan_a, 'Updated synthetic item', 'Synthetic caregiver')
    on conflict (plan_id) do update set
      pending_items = excluded.pending_items,
      caregiver_reference = excluded.caregiver_reference;
  payload := public.pti_get_discharge_plan(plan_a);
  if payload ->> 'pending_items' <> 'Updated synthetic item' then
    raise exception 'FAIL: upsert did not persist';
  end if;

  perform set_config('request.jwt.claim.sub', pending_id::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pending_id, 'role', 'authenticated')::text, true);
  denied := false;
  begin perform public.pti_get_discharge_plan(plan_a);
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'FAIL: pending read'; end if;

  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  if not exists (select 1 from public.audit_logs where actor_id = staff_id
    and action = 'read' and entity_name = 'discharge_plans' and entity_id = discharge_a) then
    raise exception 'FAIL: discharge read audit';
  end if;
  if not exists (select 1 from public.audit_logs where actor_id = staff_id
    and action = 'update' and entity_name = 'discharge_plans' and entity_id = discharge_a) then
    raise exception 'FAIL: discharge write audit';
  end if;
  if exists (select 1 from public.audit_logs where entity_id = discharge_a
    and metadata::text like '%Synthetic%') then
    raise exception 'FAIL: clinical values in audit metadata';
  end if;

  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{}', true);
  denied := false;
  begin perform public.pti_get_discharge_plan(plan_a);
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'FAIL: anonymous read'; end if;
end;
$$;
rollback;
select 'PASS: discharge access, upsert, audit, and isolation; fixtures rolled back' as verification;
