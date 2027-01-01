-- 20270101134556_prize_stake.sql
-- Nagroda roku to stawka zamiast opisu: każda osoba, która nie wygra, płaci zwycięzcy `stake` zł.
-- Pulę liczy aplikacja: stawka × (liczba grających − 1).
-- description zostaje tylko dla funkcji tv-feed i starych wersji aplikacji w pamięci telefonów.

ALTER TABLE public.prizes ADD COLUMN IF NOT EXISTS stake integer CHECK (stake BETWEEN 1 AND 10000);
ALTER TABLE public.prizes ALTER COLUMN description DROP NOT NULL;
-- 2026: 400 zł przy 3 osobach; 2027: 600 zł przy 4 osobach
UPDATE public.prizes SET stake = 200 WHERE year IN (2026, 2027) AND stake IS NULL;

-- Zgoda z zaproszenia: pamiętamy kwotę, na którą ktoś się zgodził (zmiana stawki = nowe pytanie)
ALTER TABLE public.allowed_emails
  ADD COLUMN IF NOT EXISTS prize_accepted_stake integer,
  ADD COLUMN IF NOT EXISTS prize_accepted_at timestamptz;

CREATE OR REPLACE FUNCTION public.invite_year(p_invited_at timestamptz)
RETURNS integer
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  -- Zaproszenie z grudnia dotyczy już następnego roku
  SELECT extract(year FROM (p_invited_at AT TIME ZONE 'Europe/Warsaw') + interval '1 month')::int;
$$;
REVOKE EXECUTE ON FUNCTION public.invite_year(timestamptz) FROM public, anon, authenticated;

-- Osoba z linkiem akceptuje stawkę jeszcze bez konta. Zwraca kwotę, a NULL przy złym tokenie, braku nagrody
-- albo gdy stawka zmieniła się od wczytania strony (p_stake to kwota, którą ta osoba widziała).
CREATE OR REPLACE FUNCTION public.accept_invite_prize(p_token text, p_stake integer)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.allowed_emails a
  SET prize_accepted_stake = p.stake, prize_accepted_at = now()
  FROM public.prizes p
  WHERE a.invite_token = p_token AND p.year = public.invite_year(a.invited_at) AND p.stake = p_stake
  RETURNING p.stake;
$$;
REVOKE EXECUTE ON FUNCTION public.accept_invite_prize(text, integer) FROM public;
GRANT EXECUTE ON FUNCTION public.accept_invite_prize(text, integer) TO anon, authenticated;

-- To samo dla zalogowanej osoby, która weszła z pominięciem zaproszenia (js/welcome.js). Tylko za siebie.
CREATE OR REPLACE FUNCTION public.accept_money_prize(p_stake integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.profiles SET in_money_prize = true
  WHERE id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.prizes p
    WHERE p.year = extract(year FROM now() AT TIME ZONE 'Europe/Warsaw')::int AND p.stake = p_stake);
  RETURN FOUND;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.accept_money_prize(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.accept_money_prize(integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_invite(p_token text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH inv AS (
    SELECT a.*, public.invite_year(a.invited_at) AS year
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
    'stake', pr.stake,
    'players', (SELECT count(*) FROM public.profiles p WHERE p.in_money_prize),
    'accepted', coalesce(inv.prize_accepted_stake = pr.stake, false),
    'multipliers', coalesce((SELECT jsonb_agg(jsonb_build_object('label', m.label, 'value', m.value) ORDER BY m.id)
      FROM public.multipliers m), '[]'::jsonb)
  )
  FROM inv CROSS JOIN past LEFT JOIN public.prizes pr ON pr.year = inv.year;
$$;

-- Kto zaakceptował stawkę na zaproszeniu, od razu gra o nagrodę
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  avatar text := coalesce(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'picture');
  invited text;
  plays boolean;
BEGIN
  IF avatar IS NULL OR char_length(avatar) > 500 OR avatar !~ '^https://[a-z0-9.-]+\.googleusercontent\.com/' THEN
    avatar := NULL;
  END IF;
  SELECT a.invite_name, p.stake IS NOT NULL INTO invited, plays
  FROM public.allowed_emails a
  LEFT JOIN public.prizes p ON p.year = public.invite_year(a.invited_at) AND p.stake = a.prize_accepted_stake
  WHERE a.email = lower(btrim(NEW.email));
  INSERT INTO public.profiles (id, display_name, avatar_url, in_money_prize)
  VALUES (NEW.id, left(coalesce(invited, NEW.raw_user_meta_data->>'full_name', NEW.email), 50), avatar, coalesce(plays, false))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
