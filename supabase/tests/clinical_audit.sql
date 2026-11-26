begin;
do $$
declare
  user_id uuid := gen_random_uuid();
  pending_id uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  unit_a uuid := gen_random_uuid();
  unit_b uuid := gen_random_uuid();
  patient_a uuid := gen_random_uuid();
  patient_b uuid := gen_random_uuid();
  plan_a uuid := gen_random_uuid();
  plan_b uuid := gen_random_uuid();
  goal_a uuid := gen_random_uuid();
  payload jsonb;
  affected integer;
  denied boolean;
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (user_id, user_id::text || '@audit-test.invalid', '{"full_name":"Audit test","category":"enfermagem"}'),
    (pending_id, pending_id::text || '@audit-test.invalid', '{"full_name":"Audit pending","category":"enfermagem"}'),
    (admin_id, admin_id::text || '@audit-test.invalid', '{"full_name":"Audit admin","category":"enfermagem"}');
  insert into public.units (id,name,type) values (unit_a,'Audit test A','enfermaria'),(unit_b,'Audit test B','uti');
  update public.professional_profiles set status='aprovado',unit_id=unit_a where id=user_id;
  update public.professional_profiles set status='aprovado',role='admin' where id=admin_id;
  insert into public.patients (id,full_name,bed,unit_id,main_diagnosis) values
    (patient_a,'Audit fixture A','TEST',unit_a,'Synthetic fixture'),
    (patient_b,'Audit fixture B','TEST',unit_b,'Synthetic fixture');
  insert into public.therapeutic_plans (id,patient_id,unit_type) values
    (plan_a,patient_a,'enfermaria'),(plan_b,patient_b,'uti');
  insert into public.therapeutic_goals (id,plan_id,goal) values (goal_a,plan_a,'Synthetic goal');

  perform set_config('request.jwt.claim.sub',user_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',user_id,'role','authenticated')::text,true);
  perform set_config('role','authenticated',true);
  payload := public.pti_list_patients();
  if jsonb_array_length(payload) <> 1 or payload -> 0 ->> 'id' <> patient_a::text then
    raise exception 'FAIL: patient unit isolation';
  end if;
  if jsonb_array_length(payload -> 0 -> 'plan') <> 1 then raise exception 'FAIL: nested plan contract'; end if;
  payload := public.pti_list_goals(plan_a);
  if jsonb_array_length(payload) <> 1 or payload -> 0 ->> 'id' <> goal_a::text then
    raise exception 'FAIL: goal result contract';
  end if;
  denied := false;
  begin perform public.pti_list_goals(plan_b);
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'FAIL: other unit goals accessible'; end if;
  denied := false;
  begin perform pti_private.audit_read('patients',patient_b);
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'FAIL: other unit audit accepted'; end if;
  update public.therapeutic_goals set goal='Synthetic changed goal' where id=goal_a;
  get diagnostics affected = row_count;
  if affected <> 1 then raise exception 'FAIL: authorized write'; end if;
  if exists(select 1 from public.audit_logs) then raise exception 'FAIL: staff can read logs'; end if;
  denied := false;
  begin insert into public.audit_logs(actor_id,action,entity_name) values(user_id,'update','patients');
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'FAIL: forged log allowed'; end if;
  denied := false;
  begin update public.audit_logs set action='forged';
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'FAIL: log update allowed'; end if;
  denied := false;
  begin delete from public.audit_logs;
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'FAIL: log delete allowed'; end if;

  perform set_config('request.jwt.claim.sub',pending_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',pending_id,'role','authenticated')::text,true);
  denied := false;
  begin perform public.pti_list_patients();
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'FAIL: pending profile read'; end if;
  update public.therapeutic_goals set goal='Denied' where id=goal_a;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'FAIL: pending profile write'; end if;

  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated')::text,true);
  payload := public.pti_list_patients();
  if not exists(select 1 from jsonb_array_elements(payload) p where p->>'id'=patient_b::text) then
    raise exception 'FAIL: admin cannot see other unit';
  end if;
  if not exists(select 1 from public.audit_logs where entity_id=goal_a and actor_id=user_id
    and action='update' and metadata->'changed_fields'='["goal"]'::jsonb) then
    raise exception 'FAIL: write actor or changed fields';
  end if;
  if (select count(*) from public.audit_logs where actor_id=user_id and action='read') <> 4 then
    raise exception 'FAIL: missing read audit events';
  end if;
  if exists(select 1 from public.audit_logs where entity_id=goal_a and metadata::text like '%Synthetic%') then
    raise exception 'FAIL: clinical values copied into log';
  end if;
  delete from public.patients where id=patient_a;
  if not exists(select 1 from public.audit_logs where entity_id=goal_a and action='delete' and actor_id=admin_id) then
    raise exception 'FAIL: cascading delete audit';
  end if;

  perform set_config('role','anon',true);
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claims','{}',true);
  denied := false;
  begin perform public.pti_list_patients();
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'FAIL: anonymous RPC'; end if;
end;
$$;
rollback;
select 'PASS: unit isolation, RPC contracts, read/write actors, pending and anonymous denial, log permissions, metadata minimization, cascading delete; all fixtures rolled back' as verification;
