-- Clinical writes are logged by the database; app reads use audited RPCs.
-- Version aligned with the migration applied through Supabase MCP.
create schema if not exists pti_private;
revoke all on schema pti_private from public, anon;
grant usage on schema pti_private to authenticated;

alter table public.audit_logs enable row level security;
drop policy if exists "approved can read audit logs" on public.audit_logs;
drop policy if exists "approved can insert audit logs" on public.audit_logs;
create policy "admins can read audit logs" on public.audit_logs
  for select to authenticated using ((select public.is_admin()));
revoke all on public.audit_logs from anon;
revoke insert, update, delete, truncate, references, trigger on public.audit_logs from authenticated;
grant select on public.audit_logs to authenticated;
create index if not exists audit_logs_entity_created_idx
  on public.audit_logs (entity_name, entity_id, created_at desc);
create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);

create or replace function pti_private.audit_clinical_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  row_data jsonb;
  old_data jsonb := '{}'::jsonb;
  changed_fields jsonb;
  actor uuid := auth.uid();
begin
  if actor is not null and not public.is_approved() then
    raise exception 'Approved profile required' using errcode = '42501';
  end if;
  if actor is null and coalesce(nullif(current_setting('role', true), 'none'), session_user)
      not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'Authenticated actor required' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then row_data := to_jsonb(old);
  else row_data := to_jsonb(new); end if;
  if tg_op = 'UPDATE' then
    old_data := to_jsonb(old);
    if row_data = old_data then return new; end if;
  end if;
  select coalesce(jsonb_agg(k order by k), '[]'::jsonb) into changed_fields
    from jsonb_object_keys(row_data) as fields(k)
    where tg_op <> 'UPDATE' or row_data -> k is distinct from old_data -> k;
  insert into public.audit_logs (actor_id, action, entity_name, entity_id, metadata)
  values (actor, lower(tg_op), tg_table_name, (row_data ->> 'id')::uuid,
    jsonb_strip_nulls(jsonb_build_object(
      'source', 'database_trigger', 'changed_fields', changed_fields,
      'patient_id', row_data ->> 'patient_id', 'plan_id', row_data ->> 'plan_id',
      'review_id', row_data ->> 'review_id', 'unit_id', row_data ->> 'unit_id',
      'database_role', coalesce(nullif(current_setting('role', true), 'none'), session_user))));
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function pti_private.audit_clinical_write() from public, anon, authenticated;

do $$
declare table_name text;
begin
  foreach table_name in array array[
    'patients', 'therapeutic_plans', 'plan_support_resources', 'therapeutic_goals',
    'ward_axis_actions', 'therapeutic_visits', 'icu_daily_reviews', 'discharge_plans',
    'plan_reviews', 'plan_review_signatures', 'patient_satisfaction_surveys'
  ] loop
    execute format('create trigger audit_clinical_write after insert or update or delete on public.%I for each row execute function pti_private.audit_clinical_write()', table_name);
  end loop;
end;
$$;

-- The only privileged read helper writes IDs, never returns clinical data.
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

create or replace function public.pti_list_patients()
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare result jsonb; item jsonb; plan_item jsonb;
begin
  if auth.uid() is null or not public.is_approved() then
    raise exception 'Approved profile required' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(to_jsonb(p) order by p.full_name, p.id), '[]'::jsonb) into result
  from (
    select pt.id, pt.full_name, pt.age, pt.bed, pt.main_diagnosis,
      (select jsonb_build_object('name', u.name, 'type', u.type) from public.units u where u.id = pt.unit_id) as unit,
      (select coalesce(jsonb_agg(jsonb_build_object('id', tp.id, 'status', tp.status, 'start_date', tp.start_date)
        order by tp.start_date desc, tp.id), '[]'::jsonb)
        from public.therapeutic_plans tp where tp.patient_id = pt.id) as plan
    from public.patients pt where pt.active
  ) p;
  for item in select value from jsonb_array_elements(result) loop
    perform pti_private.audit_read('patients', (item ->> 'id')::uuid);
    for plan_item in select value from jsonb_array_elements(item -> 'plan') loop
      perform pti_private.audit_read('therapeutic_plans', (plan_item ->> 'id')::uuid);
    end loop;
  end loop;
  return result;
end;
$$;

create or replace function public.pti_list_goals(p_plan_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare result jsonb; item jsonb;
begin
  if auth.uid() is null or not public.is_approved() then
    raise exception 'Approved profile required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.therapeutic_plans where id = p_plan_id) then
    raise exception 'Plan unavailable' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(to_jsonb(g) order by g.due_date, g.id), '[]'::jsonb) into result
    from public.therapeutic_goals g where g.plan_id = p_plan_id;
  perform pti_private.audit_read('therapeutic_plans', p_plan_id);
  for item in select value from jsonb_array_elements(result) loop
    perform pti_private.audit_read('therapeutic_goals', (item ->> 'id')::uuid);
  end loop;
  return result;
end;
$$;
revoke all on function public.pti_list_patients() from public, anon;
revoke all on function public.pti_list_goals(uuid) from public, anon;
grant execute on function public.pti_list_patients() to authenticated;
grant execute on function public.pti_list_goals(uuid) to authenticated;
notify pgrst, 'reload schema';
