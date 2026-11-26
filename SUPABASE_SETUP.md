# Subir o PTI para o Supabase

Este app tem uma versao estatica conectada ao Supabase por CDN, sem depender de instalacao npm para rodar a etapa inicial.

## 1. Criar projeto

1. Acesse https://supabase.com/dashboard.
2. Clique em New project.
3. Crie o projeto e aguarde o banco ficar pronto.

## 2. Criar tabelas

No painel do Supabase:

1. Abra SQL Editor.
2. Clique em New query.
3. Copie o conteudo de `supabase/migrations/202607240001_initial_pti_schema.sql`.
4. Cole no editor.
5. Clique em Run.

## 3. Inserir dados ficticios

Opcional, apenas para teste:

1. Abra outra query no SQL Editor.
2. Copie o conteudo de `supabase/seed.sql`.
3. Clique em Run.

## 4. Ativar o cadastro profissional

No SQL Editor, execute tambem:

`supabase/migrations/202607300001_create_profile_on_signup.sql`

Essa migracao cria automaticamente um registro pendente em
`professional_profiles` para cada conta criada no app.

## 4b. Ativar a aprovacao de perfis pela gestao

No SQL Editor, execute tambem:

`supabase/migrations/202608240001_admin_profile_approval.sql`

Essa migracao cria a funcao `is_admin()`, a politica RLS que permite um
administrador/gestor atualizar o status de outros perfis, e um trigger que
impede que um usuario comum se autopromova (altere o proprio status/role).

Depois, defina o primeiro administrador rodando (troque o e-mail):

```sql
update public.professional_profiles
  set role = 'admin', status = 'aprovado', category = 'gestao'
  where institutional_email = 'seu-email@dominio.com';
```

Com isso, ao entrar como esse usuario, a aba Usuarios mostra os perfis
pendentes com o botao Aprovar.

## 4c. Endurecer o acesso aos dados (IMPORTANTE antes de dados reais)

Por padrao, o schema inicial libera leitura e escrita de todos os prontuarios
para qualquer usuario autenticado, mesmo os ainda 'pendente'. Para exigir que
o perfil esteja aprovado, execute no SQL Editor:

`supabase/migrations/202608240002_rls_require_approved.sql`

Essa migracao cria a funcao `is_approved()` e troca as politicas das tabelas
clinicas para `using (public.is_approved())`. Depois dela, um usuario recem
cadastrado (pendente) nao consegue mais ler nem gravar prontuarios ate ser
aprovado pela gestao.

## 4d. Segregacao de acesso por unidade

No SQL Editor, execute tambem:

`supabase/migrations/202608260001_unit_segregation.sql`

Profissionais aprovados passam a ver apenas pacientes/dados da propria
unidade (`professional_profiles.unit_id`); administradores/gestores veem
todas. A unidade e atribuida pelo admin no momento da aprovacao (dropdown
na aba Usuarios). Perfis sem unidade nao veem nenhum paciente (fail-closed).

Ordem recomendada das migracoes:

1. `202607240001_initial_pti_schema.sql`
2. `202607300001_create_profile_on_signup.sql`
3. `202608240001_admin_profile_approval.sql`
4. `202608240002_rls_require_approved.sql`
5. `202608260001_unit_segregation.sql`
6. `20260913200947_clinical_audit.sql`
7. `20260929184150_audited_discharge_plan_read.sql`
8. `20261126220029_revoke_public_internal_functions.sql`

## 5. Pegar as credenciais publicas

No Supabase, abra Project Settings e procure API/Data API/Connect.

Copie:

- Project URL
- Publishable key ou anon public key

Depois crie um arquivo `.env.local` baseado no `.env.example`.

## 6. Aplicacao sem build

O arquivo `index.html` carrega:

- `supabase-config.js`, com URL e chave publica do projeto.
- `app.js`, com login Supabase, leitura de pacientes/PTIs/metas e fallback de demonstracao.

Para testar localmente com Node instalado:

```powershell
node server.js
```

Ou use qualquer servidor estatico apontando para esta pasta. O arquivo `.env.local` fica mantido para a futura versao React/Vite:

```text
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=SUA_CHAVE_PUBLICA_DO_SUPABASE
```

Nao use nem compartilhe a chave `service_role` no frontend.

## 7. Aplicacao React futura

O projeto React foi preparado em `src/`, mas depende de baixar pacotes npm. Quando o terminal tiver acesso ao registro npm, execute:

```powershell
npm install
npm run dev
```

## 8. Antes de colocar em uso real

1. Crie uma conta de teste pelo botao Entrar > Criar uma conta.
2. Aprove o perfil profissional antes de liberar o uso institucional.
3. Revise as politicas RLS por unidade e categoria profissional.
4. Valide o fluxo com dados ficticios e usuarios de teste.
5. Somente depois publique o frontend e autorize o uso com dados reais.

## Observacao LGPD

Use apenas dados ficticios ate as politicas de permissao por perfil/unidade ficarem revisadas. Dados reais de saude exigem controle de acesso, auditoria, backup, HTTPS e governanca de uso.
