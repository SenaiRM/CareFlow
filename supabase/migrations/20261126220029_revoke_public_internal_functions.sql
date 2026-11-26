-- Aplicada em 26/11/2026 via MCP.
-- Funcoes internas nao devem ser chamaveis sem login pela API.
-- is_admin, is_approved e current_unit_id seguem liberadas para authenticated (usadas nas politicas RLS).
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.is_approved() from public, anon;
revoke execute on function public.current_unit_id() from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_approved() to authenticated;
grant execute on function public.current_unit_id() to authenticated;

-- Funcoes de gatilho: o gatilho continua funcionando; ninguem precisa chama-las pela API.
revoke execute on function public.handle_new_professional() from public, anon, authenticated;
revoke execute on function public.protect_profile_privilege_fields() from public, anon, authenticated;
