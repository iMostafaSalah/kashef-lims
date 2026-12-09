-- Grant schema, table, sequence, and function privileges required for Supabase PostgREST + RLS.
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.lab_members TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lab_rows TO authenticated, service_role;
GRANT SELECT ON public.lab_history TO authenticated;
GRANT ALL ON public.lab_history TO service_role;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.current_user_group_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_display_name() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_lab_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_lab_chemist_or_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_lab_writer() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.increment_lab_counter(TEXT, TEXT, TEXT, INTEGER) TO authenticated, service_role;
