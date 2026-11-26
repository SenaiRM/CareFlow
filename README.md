# CareFlow

Aplicação web para gestão de **Planos Terapêuticos Individuais (PTI)** em ambiente
hospitalar (enfermaria e UTI). Digitaliza o processo de visita multiprofissional —
metas terapêuticas, eixos assistenciais, ciclo de 7 dias em UTI, plano de alta e
passagem de plantão — com autenticação, aprovação de profissionais pela gestão e
controle de acesso a prontuários com foco em **LGPD**.

## Funcionalidades

- **Navegação superior responsiva**, interface padronizada em português e busca sem distinção de acentos
- **Painel assistencial** com indicadores, prioridades por risco e agenda
- **Pacientes** com filtro por unidade, busca e ordenação por risco
- **PTI** com metas (status e campos condicionais), eixos, ciclo de 7 dias em UTI,
  plano de alta e revisão com assinaturas
- **Passagem de plantão** e **indicadores**
- **Plano de alta** com salvamento e carregamento pelo Supabase no frontend ativo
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

Requisito: Node.js 18 ou superior (a versão estática não tem dependências).

1. Configure o Supabase seguindo [`SUPABASE_SETUP.md`](SUPABASE_SETUP.md)
   (crie o projeto, rode as migrations e obtenha as credenciais públicas).
2. Copie `supabase-config.example.js` para `supabase-config.js` e preencha a URL e a
   chave **pública** (publishable/anon) do seu projeto.
3. Só para a versão React em `src/`: copie `.env.example` para `.env.local` e preencha.
4. Inicie o servidor local:

   ```bash
   npm start
   ```

   Equivale a `node server.js`. A porta pode ser trocada com a variável `PORT`.
5. Acesse `http://127.0.0.1:5173`.

> O app usa o SDK do Supabase via CDN, então não requer `npm install` para rodar a
> versão estática. A versão React em `src/` depende de `npm install`.
>
> Os scripts do `package.json` apontam para `C:/Progra~1/nodejs/node.exe`. Em outra
> máquina (ou fora do Windows), troque por `node` se o caminho for diferente.

### Testes

```bash
npm test
```

Roda os testes de unidade do frontend (`tests/*.test.js`, com `node --test`).
Os testes de banco em `supabase/tests/*.sql` usam fixtures sintéticas com `ROLLBACK`
e são executados pelo SQL Editor do Supabase (papel `postgres`).

## Supabase

- **Migrations** em `supabase/migrations/`, em ordem cronológica (lista e ordem em
  [`SUPABASE_SETUP.md`](SUPABASE_SETUP.md)). O histórico de migrações do projeto
  remoto foi reconciliado em 26/11/2026 e corresponde a esta pasta.
- `supabase/seed.sql`: dados fictícios opcionais para testes.
- Credenciais: o frontend usa apenas a URL e a chave pública. A chave `service_role`
  **nunca** deve ir para o frontend nem para o repositório.
- Auditoria clínica e permissões: [`supabase/AUDIT.md`](supabase/AUDIT.md).

## Estrutura de pastas

```text
.
├── index.html                 # página da versão estática (frontend ativo)
├── app.js                     # lógica do app: login, pacientes, PTI, plano de alta
├── styles.css
├── assets/                    # logo e favicon
├── server.js                  # servidor estático local (npm start)
├── supabase-config.example.js # modelo de config do frontend estático
├── .env.example               # modelo de variáveis da versão React/Vite
├── src/                       # versão React + Vite (futura)
├── tests/                     # testes de unidade (node --test)
├── supabase/
│   ├── migrations/            # schema, RLS, auditoria, permissões
│   ├── tests/                 # testes SQL com ROLLBACK
│   ├── seed.sql               # dados fictícios
│   ├── APPLY_NOW.sql          # junção das migrations 3 e 4 (legado)
│   └── AUDIT.md
├── supabase-schema.sql        # cópia do schema inicial (legado)
└── SUPABASE_SETUP.md          # passo a passo de configuração do banco
```

Não versionados (ver `.gitignore`): `supabase-config.js`, `.env.local`,
`node_modules/`, builds, logs e a pasta de deploy `CareFlow-Netlify/`.

## Deploy (Netlify)

O frontend ativo é estático, sem etapa de build. O deploy é feito arrastando para o
Netlify (Deploys > *Drag and drop*) uma pasta com apenas:

- `index.html`, `app.js`, `styles.css`, `assets/`
- `supabase-config.js` com a URL e a chave **pública** do projeto

Essa pasta fica fora do repositório (`CareFlow-Netlify/`). Ao atualizar o app, copie
de novo esses arquivos para ela antes de publicar. Para deploy contínuo a partir do
GitHub seria preciso gerar o `supabase-config.js` no próprio Netlify (variáveis de
ambiente e um comando de build), pois ele não é versionado.

Depois do deploy, inclua a URL do site em Supabase > Authentication > URL
Configuration (Site URL e Redirect URLs).

## Status do desenvolvimento

Protótipo funcional (MVP) em fase de endurecimento de segurança. Concluído:
autenticação, aprovação de perfis, RLS por perfil aprovado, segregação por unidade
e auditoria clínica descrita em [`supabase/AUDIT.md`](supabase/AUDIT.md).
Próximas etapas: persistência dos demais formulários e consolidação de um
frontend único.

## Aviso

Projeto acadêmico/institucional. Use apenas **dados fictícios** até que as políticas
de acesso, auditoria e governança estejam completas. Dados reais de saúde exigem
controle de acesso, auditoria, backup, HTTPS e conformidade com a LGPD.
