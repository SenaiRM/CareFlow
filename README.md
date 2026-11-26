# PTI Multiprofissional

Aplicação web para gestão de **Planos Terapêuticos Individuais (PTI)** em ambiente
hospitalar (enfermaria e UTI). Digitaliza o processo de visita multiprofissional —
metas terapêuticas, eixos assistenciais, ciclo de 7 dias em UTI, plano de alta e
passagem de plantão — com autenticação, aprovação de profissionais pela gestão e
controle de acesso a prontuários com foco em **LGPD**.

## Funcionalidades

- **Painel assistencial** com indicadores, prioridades por risco e agenda
- **Pacientes** com filtro por unidade, busca e ordenação por risco
- **PTI** com metas (status e campos condicionais), eixos, ciclo de 7 dias em UTI,
  plano de alta e revisão com assinaturas
- **Passagem de plantão** e **indicadores**
- **Usuários**: cadastro profissional com aprovação de gestor e atribuição de unidade

## Segurança e acesso (LGPD)

- Autenticação via Supabase Auth; cada cadastro cria um perfil **pendente** (trigger)
- **RLS (Row Level Security)** exige perfil **aprovado** para acessar dados clínicos
- **Segregação por unidade**: cada profissional vê apenas os pacientes da sua unidade;
  administradores/gestores veem todas
- Trigger anti-autopromoção (usuário comum não altera o próprio status/papel)

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Frontend (ativo) | JavaScript puro (ES modules), HTML, CSS |
| Frontend (futuro) | React 19 + Vite 6 (`src/`) |
| Backend / Banco | Supabase (PostgreSQL, Auth, RLS, triggers) |
| Servidor estático | Node.js (`server.js`) |
| Banco / segurança | SQL (migrations em `supabase/migrations/`) |

## Como rodar

1. Configure o Supabase seguindo [`SUPABASE_SETUP.md`](SUPABASE_SETUP.md)
   (crie o projeto, rode as migrations e obtenha as credenciais públicas).
2. Copie `supabase-config.example.js` para `supabase-config.js` e preencha a URL e a
   chave pública do seu projeto.
3. Inicie o servidor local:

   ```bash
   node server.js
   ```

4. Acesse `http://127.0.0.1:5173`.

> O app usa o SDK do Supabase via CDN, então não requer `npm install` para rodar a
> versão estática. A versão React em `src/` depende de `npm install`.

## Status do desenvolvimento

Protótipo funcional (MVP) em fase de endurecimento de segurança. Concluído:
autenticação, aprovação de perfis, RLS por perfil aprovado e segregação por unidade.
Próximas etapas: auditoria de acessos (`audit_logs`), persistência completa dos
formulários e consolidação de um frontend único.

## Aviso

Projeto acadêmico/institucional. Use apenas **dados fictícios** até que as políticas
de acesso, auditoria e governança estejam completas. Dados reais de saúde exigem
controle de acesso, auditoria, backup, HTTPS e conformidade com a LGPD.
