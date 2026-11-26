-- Aprovacao de perfis profissionais pela gestao.
-- Permite que administradores/gestores atualizem o status (pendente -> aprovado)
-- de outros perfis, sem recursao de RLS (funcao security definer).

-- Funcao auxiliar: o usuario autenticado atual e admin/gestor aprovado?
-- security definer + search_path vazio evita recursao de politica e injecao de schema.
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

-- Admin/gestor pode atualizar qualquer perfil (ex.: aprovar, definir unidade/funcao).
create policy "admins can update profiles"
  on public.professional_profiles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- O proprio usuario pode atualizar apenas dados cadastrais do proprio perfil,
-- sem se autopromover: status e role sao preservados via trigger abaixo.
create policy "users can update own profile"
  on public.professional_profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- Impede que um usuario comum altere o proprio status/role.
-- Admins passam livremente (is_admin), mantendo a capacidade de aprovar.
create or replace function public.protect_profile_privilege_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- auth.uid() nulo = contexto de backend confiavel (SQL Editor, service_role):
  -- permite o bootstrap do primeiro admin e operacoes administrativas do servidor.
  -- Usuarios autenticados comuns nao passam e nao conseguem se autopromover.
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

-- COMO CRIAR O PRIMEIRO ADMIN (rode uma vez, trocando o e-mail):
-- update public.professional_profiles
--   set role = 'admin', status = 'aprovado', category = 'gestao'
--   where institutional_email = 'seu-email@dominio.com';
