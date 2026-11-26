-- Cria o perfil profissional associado a cada novo usuario do Supabase Auth.
-- O perfil nasce pendente para posterior aprovacao pela gestao.

create or replace function public.handle_new_professional()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.professional_profiles (
    id,
    full_name,
    category,
    institutional_email,
    status
  )
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    coalesce((new.raw_user_meta_data ->> 'category')::public.professional_category, 'enfermagem'),
    new.email,
    'pendente'
  );

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_professional();
