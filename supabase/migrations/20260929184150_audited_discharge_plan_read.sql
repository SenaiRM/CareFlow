create or replace function pti_private.audit_read(p_entity text, p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare patient_unit uuid;
begin
  if auth.uid() is null or not public.is_approved() then
    raise exception 'Approved profile required' using errcode = '42501';
  end if;
  case p_entity
    when 'patients' then
      select unit_id into patient_unit from public.patients where id = p_id;
    when 'therapeutic_plans' then
      select pt.unit_id into patient_unit from public.therapeutic_plans tp
        join public.patients pt on pt.id = tp.patient_id where tp.id = p_id;
    when 'therapeutic_goals' then
      select pt.unit_id into patient_unit from public.therapeutic_goals g
        join public.therapeutic_plans tp on tp.id = g.plan_id
        join public.patients pt on pt.id = tp.patient_id where g.id = p_id;
    when 'discharge_plans' then
      select pt.unit_id into patient_unit from public.discharge_plans dp
        join public.therapeutic_plans tp on tp.id = dp.plan_id
        join public.patients pt on pt.id = tp.patient_id where dp.id = p_id;
    else raise exception 'Unsupported audit entity' using errcode = '22023';
  end case;
  if patient_unit is null or not (public.is_admin() or coalesce(patient_unit = public.current_unit_id(), false)) then
    raise exception 'Record unavailable' using errcode = '42501';
  end if;
  insert into public.audit_logs (actor_id, action, entity_name, entity_id, metadata)
    values (auth.uid(), 'read', p_entity, p_id, '{"source":"audited_rpc"}'::jsonb);
end;
$$;
revoke all on function pti_private.audit_read(text, uuid) from public, anon;
grant execute on function pti_private.audit_read(text, uuid) to authenticated;

create or replace function public.pti_get_discharge_plan(p_plan_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare result jsonb;
begin
  if auth.uid() is null or not public.is_approved() then
    raise exception 'Approved profile required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.therapeutic_plans where id = p_plan_id) then
    raise exception 'Plan unavailable' using errcode = '42501';
  end if;
  select to_jsonb(dp) into result
    from public.discharge_plans dp where dp.plan_id = p_plan_id;
  perform pti_private.audit_read('therapeutic_plans', p_plan_id);
  if result is not null then
    perform pti_private.audit_read('discharge_plans', (result ->> 'id')::uuid);
  end if;
  return result;
end;
$$;
revoke all on function public.pti_get_discharge_plan(uuid) from public, anon;
grant execute on function public.pti_get_discharge_plan(uuid) to authenticated;
notify pgrst, 'reload schema';
