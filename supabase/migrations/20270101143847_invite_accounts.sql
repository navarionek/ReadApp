-- 20270101143847_invite_accounts.sql
-- Panel admina: które adresy z listy mają już konto (e-maile są w auth.users, niewidocznym z apki).
CREATE OR REPLACE FUNCTION public.invite_accounts()
RETURNS TABLE (email text, display_name text, joined_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT coalesce(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Tylko admin może to zobaczyć' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT a.email::text, p.display_name::text, u.created_at
    FROM public.allowed_emails a
    JOIN auth.users u ON lower(btrim(u.email)) = a.email
    JOIN public.profiles p ON p.id = u.id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.invite_accounts() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.invite_accounts() TO authenticated;
