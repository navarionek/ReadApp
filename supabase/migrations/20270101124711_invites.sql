-- 20270101124711_invites.sql
-- Imienne zaproszenia (/zaproszenie/#token). Admin podaje e-mail i imię, baza dopisuje adres do listy
-- dopuszczonych i losuje token do linku. Usunięcie adresu z listy unieważnia też jego link.

ALTER TABLE public.allowed_emails
  ADD COLUMN IF NOT EXISTS invite_name text CHECK (char_length(btrim(invite_name)) BETWEEN 1 AND 30),
  ADD COLUMN IF NOT EXISTS invite_token text UNIQUE CHECK (invite_token ~ '^[a-f0-9]{20}$'),
  ADD COLUMN IF NOT EXISTS invited_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS invited_at timestamptz;

-- Adres, który już jest na liście, dostaje link bez usuwania; ponowne wywołanie zmienia imię,
-- a token zostawia, żeby wysłany wcześniej link dalej działał.
CREATE OR REPLACE FUNCTION public.create_invite(p_email text, p_name text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  -- Początek i koniec UUID v4 (same losowe znaki, 80 bitów)
  fresh text := replace(gen_random_uuid()::text, '-', '');
  result text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Brak uprawnień admina.' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.allowed_emails AS a (email, invite_name, invite_token, invited_by, invited_at)
  VALUES (lower(btrim(p_email)), btrim(p_name), left(fresh, 12) || right(fresh, 8), auth.uid(), now())
  ON CONFLICT (email) DO UPDATE SET
    invite_name = EXCLUDED.invite_name,
    invite_token = coalesce(a.invite_token, EXCLUDED.invite_token),
    invited_by = EXCLUDED.invited_by,
    invited_at = coalesce(a.invited_at, EXCLUDED.invited_at)
  RETURNING a.invite_token INTO result;
  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_invite(text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_invite(text, text) TO authenticated;

-- Dane strony z zaproszeniem dla kogoś bez konta. Zły token = NULL. Adres tylko zamaskowany,
-- a o ekipie same sumy (bez nazw i tytułów), bo link można przesłać dalej.
CREATE OR REPLACE FUNCTION public.get_invite(p_token text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH inv AS (
    SELECT a.*,
      -- Zaproszenie z grudnia dotyczy już następnego roku
      extract(year FROM (a.invited_at AT TIME ZONE 'Europe/Warsaw') + interval '1 month')::int AS year
    FROM public.allowed_emails a
    WHERE a.invite_token = p_token
  ), past AS (
    SELECT count(*) FILTER (WHERE NOT r.unfinished) AS books,
      coalesce(sum(r.pages), 0) AS pages,
      count(DISTINCT r.user_id) AS people
    FROM inv JOIN public.reads r
      ON r.created_at >= make_timestamptz(inv.year - 1, 1, 1, 0, 0, 0, 'Europe/Warsaw')
      AND r.created_at < make_timestamptz(inv.year, 1, 1, 0, 0, 0, 'Europe/Warsaw')
  )
  SELECT jsonb_build_object(
    'name', inv.invite_name,
    'year', inv.year,
    'from', (SELECT p.display_name FROM public.profiles p WHERE p.id = inv.invited_by),
    'email', left(inv.email, 1) || '•••' || right(split_part(inv.email, '@', 1), 1) || '@' || split_part(inv.email, '@', 2),
    'books', past.books, 'pages', past.pages, 'people', past.people,
    'multipliers', coalesce((SELECT jsonb_agg(jsonb_build_object('label', m.label, 'value', m.value) ORDER BY m.id)
      FROM public.multipliers m), '[]'::jsonb)
  )
  FROM inv CROSS JOIN past;
$$;

REVOKE EXECUTE ON FUNCTION public.get_invite(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_invite(text) TO anon, authenticated;
