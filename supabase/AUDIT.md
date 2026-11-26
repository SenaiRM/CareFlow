# Auditoria clinica

Aplicada em 13/09/2026: `20260913200947_clinical_audit.sql`.

As 11 tabelas clinicas registram INSERT, UPDATE e DELETE automaticamente em
`public.audit_logs`, na mesma transacao da alteracao. UPDATE sem mudanca nao gera
evento. Exclusoes em cascata tambem geram eventos. Operacoes autenticadas usam
`auth.uid()`; operacoes administrativas sem JWT usam actor_id nulo e database_role.

Os eventos guardam identificadores, horario do banco, operacao e nomes dos campos
alterados. Nomes de pacientes, diagnosticos e valores anteriores/novos nao sao
copiados para o log. Nao e um historico de versoes do prontuario.

Os dois frontends usam `pti_list_patients()` e `pti_list_goals(p_plan_id)` para
ler pacientes e metas com RLS e registrar os IDs retornados antes de entregar a resposta.
O frontend estatico tambem usa `pti_get_discharge_plan(p_plan_id)` para carregar
o plano de alta com auditoria de leitura. Essa funcao foi adicionada em
`20260929184150_audited_discharge_plan_read.sql`.
Falha na auditoria aborta a chamada inteira. As funcoes publicas sao SECURITY
INVOKER; a gravacao privilegiada fica no schema interno `pti_private`.

Leituras diretas via SQL Editor, REST das tabelas, GraphQL ou outros clientes
nao sao cobertas por esses eventos de leitura. A navegacao entre dados ja
carregados em memoria nao e uma nova leitura do banco. Escritas nessas tabelas
sao auditadas independentemente do frontend. Nao ha auditoria retroativa.

Somente perfis aprovados de gestao/admin podem consultar logs pelo aplicativo/API.
Usuarios authenticated nao podem inserir, atualizar, apagar ou truncar logs.
Administradores do banco e service_role continuam com privilegios administrativos.

## Consulta no SQL Editor

```sql
select created_at, actor_id, action, entity_name, entity_id, metadata
from public.audit_logs
order by created_at desc
limit 50;
```

## Verificacao

- `node --test tests/audit.test.js`: contratos de RPC, falhas e respostas atrasadas.
- `supabase/tests/clinical_audit.sql`: fixtures sinteticas com ROLLBACK; verifica
  isolamento de unidade, perfis pendentes, acesso anonimo, autoria, protecao dos
  logs e exclusao em cascata. Executar pelo SQL Editor com papel postgres.
- `node --test tests/discharge.test.js`: carregamento, troca de paciente, erros e
  persistencia do plano de alta.
- `supabase/tests/discharge_plan.sql`: fixtures sinteticas com ROLLBACK para
  leitura e escrita do plano de alta, autorizacao e auditoria.
- Teste de banco aplicado com sucesso e sem fixtures persistentes.
- Security Advisor antes/depois: nenhum novo aviso. Persistem avisos anteriores
  sobre funcoes SECURITY DEFINER publicas e protecao de senhas vazadas desativada.

## Historico de migracoes

Reconciliado em 26/11/2026. Antes, as cinco migracoes anteriores a auditoria
clinica tinham sido aplicadas manualmente e nao constavam do historico remoto.
Agora o historico de migracoes do projeto remoto corresponde aos arquivos de
`supabase/migrations/`. Antes de qualquer `db push`, conferir com
`supabase migration list` que local e remoto continuam iguais.

## Funcoes internas revogadas do anon

Aplicada em 26/11/2026: `20261126220029_revoke_public_internal_functions.sql`.

- `is_admin()`, `is_approved()` e `current_unit_id()` deixaram de ser executaveis
  por `anon` e `public`. Continuam liberadas para `authenticated`, pois sao usadas
  nas politicas RLS.
- As funcoes de gatilho `handle_new_professional()` e
  `protect_profile_privilege_fields()` nao podem mais ser chamadas pela API por
  `anon`, `authenticated` ou `public`. Os gatilhos continuam funcionando.

Isso trata os avisos anteriores sobre funcoes SECURITY DEFINER chamaveis sem login.
Continua pendente ativar a protecao de senhas vazadas no Supabase Auth.
