-- 20261206120000_allowed_emails.sql
-- Lista adresów, którym wolno założyć konto. Tryb Testing w Google Cloud nie blokuje logowań
-- przy samych zakresach email/profile, więc bramka jest w bazie: trigger odrzuca nowe konto,
-- jeśli jego adresu nie ma na liście. Istniejące konta nie są ruszane (trigger dotyczy tylko INSERT).
-- Listę prowadzi admin w panelu; adresy trzymamy tylko w bazie, nie w repo.

CREATE TABLE IF NOT EXISTS public.allowed_emails (
  email text PRIMARY KEY CHECK (email = lower(btrim(email)) AND char_length(email) BETWEEN 3 AND 254),
  added_at timestamptz NOT NULL DEFAULT now()
);

-- Obecni użytkownicy zostają na liście
INSERT INTO public.allowed_emails (email)
SELECT lower(btrim(email)) FROM auth.users WHERE email IS NOT NULL
ON CONFLICT DO NOTHING;

ALTER TABLE public.allowed_emails ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.allowed_emails FROM public, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.allowed_emails TO authenticated;

CREATE POLICY "Admins read allowed emails" ON public.allowed_emails
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

CREATE POLICY "Admins insert allowed emails" ON public.allowed_emails
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY "Admins delete allowed emails" ON public.allowed_emails
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

CREATE OR REPLACE FUNCTION public.enforce_allowed_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.email IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.allowed_emails a WHERE a.email = lower(btrim(NEW.email))
  ) THEN
    RAISE EXCEPTION 'Ten adres nie ma dostępu do Czytanka.' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enforce_allowed_email() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_allowed_email() TO supabase_auth_admin;

DROP TRIGGER IF EXISTS before_auth_user_created_check_allowed ON auth.users;
CREATE TRIGGER before_auth_user_created_check_allowed
  BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.enforce_allowed_email();
