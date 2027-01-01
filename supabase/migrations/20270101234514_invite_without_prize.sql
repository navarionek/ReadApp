-- 20270101234514_invite_without_prize.sql
-- Zaproszenie bez gry o pieniądze: admin odznacza to przy zapraszaniu. Taka osoba nie widzi stawki w zaproszeniu
-- ani w powitaniu, konto powstaje z in_money_prize = false, więc nie ma jej w puli i nie ma karty z nagrodą.
-- Gdy konto już istnieje, decyduje lista „Kto gra o nagrodę” (set_money_prize).
ALTER TABLE public.allowed_emails ADD COLUMN IF NOT EXISTS plays_prize boolean NOT NULL DEFAULT true;

-- Jak w 20270101124711_invites.sql, doszło p_plays (NULL, czyli stara wersja apki = bez zmiany)
DROP FUNCTION IF EXISTS public.create_invite(text, text);
CREATE OR REPLACE FUNCTION public.create_invite(p_email text, p_name text, p_plays boolean DEFAULT NULL)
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
  IF NOT coalesce(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Brak uprawnień admina.' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.allowed_emails AS a (email, invite_name, invite_token, invited_by, invited_at, plays_prize)
  VALUES (lower(btrim(p_email)), btrim(p_name), left(fresh, 12) || right(fresh, 8), auth.uid(), now(), coalesce(p_plays, true))
  ON CONFLICT (email) DO UPDATE SET
    invite_name = EXCLUDED.invite_name,
    invite_token = coalesce(a.invite_token, EXCLUDED.invite_token),
    invited_by = EXCLUDED.invited_by,
    invited_at = coalesce(a.invited_at, EXCLUDED.invited_at),
    plays_prize = coalesce(p_plays, a.plays_prize)
  RETURNING a.invite_token INTO result;
  RETURN result;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_invite(text, text, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_invite(text, text, boolean) TO authenticated;

-- Zmiana przy gotowym zaproszeniu. false = nie ma takiego adresu albo ta osoba ma już konto
CREATE OR REPLACE FUNCTION public.set_invite_prize(p_email text, p_plays boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT coalesce(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Brak uprawnień admina.' USING ERRCODE = '42501';
  END IF;
  UPDATE public.allowed_emails a SET plays_prize = p_plays
  WHERE a.email = lower(btrim(p_email))
    AND NOT EXISTS (SELECT 1 FROM auth.users u WHERE lower(btrim(u.email)) = a.email);
  RETURN FOUND;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_invite_prize(text, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_invite_prize(text, boolean) TO authenticated;

-- Stawka, o którą pyta powitanie (js/welcome.js); NULL = bez nagrody albo osoba zaproszona bez gry o pieniądze
CREATE OR REPLACE FUNCTION public.stake_to_accept()
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.stake FROM public.prizes p
  WHERE p.year = extract(year FROM now() AT TIME ZONE 'Europe/Warsaw')::int
    AND auth.uid() IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM auth.users u JOIN public.allowed_emails a ON a.email = lower(btrim(u.email))
      WHERE u.id = auth.uid() AND NOT a.plays_prize);
$$;
REVOKE EXECUTE ON FUNCTION public.stake_to_accept() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.stake_to_accept() TO authenticated;

-- Jak w 20270101134556_prize_stake.sql, ale osoba zaproszona bez gry o pieniądze nie dołączy sama
CREATE OR REPLACE FUNCTION public.accept_invite_prize(p_token text, p_stake integer)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.allowed_emails a
  SET prize_accepted_stake = p.stake, prize_accepted_at = now()
  FROM public.prizes p
  WHERE a.invite_token = p_token AND a.plays_prize AND p.year = public.invite_year(a.invited_at) AND p.stake = p_stake
  RETURNING p.stake;
$$;

CREATE OR REPLACE FUNCTION public.accept_money_prize(p_stake integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.profiles SET in_money_prize = true
  WHERE id = auth.uid() AND public.stake_to_accept() = p_stake;
  RETURN FOUND;
END;
$$;

-- Jak w 20270101190500_invite_colors.sql, ale bez stawki dla osoby spoza gry o pieniądze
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
    'sworn', inv.oath_signed_at IS NOT NULL,
    -- Kto nie wybrał koloru, dostaje kolejny z domyślnych (js/cover.js)
    'colors', coalesce((SELECT jsonb_agg(c.color ORDER BY c.n) FROM (
      SELECT row_number() OVER (ORDER BY p.id) AS n,
        coalesce(p.color, (ARRAY['#eb6834', '#2a78d6', '#eda100', '#e87ba4', '#1baf7a', '#6250d6', '#e34948'])[1 + (row_number() OVER (ORDER BY p.id) - 1) % 7]) AS color
      FROM public.profiles p) c), '[]'::jsonb),
    'multipliers', coalesce((SELECT jsonb_agg(jsonb_build_object('label', m.label, 'value', m.value) ORDER BY m.id)
      FROM public.multipliers m), '[]'::jsonb)
  )
  FROM inv CROSS JOIN past LEFT JOIN public.prizes pr ON pr.year = inv.year AND inv.plays_prize;
$$;

-- Jak w 20270101134556_prize_stake.sql, doszło tylko a.plays_prize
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
  LEFT JOIN public.prizes p ON p.year = public.invite_year(a.invited_at) AND p.stake = a.prize_accepted_stake AND a.plays_prize
  WHERE a.email = lower(btrim(NEW.email));
  INSERT INTO public.profiles (id, display_name, avatar_url, in_money_prize)
  VALUES (NEW.id, left(coalesce(invited, NEW.raw_user_meta_data->>'full_name', NEW.email), 50), avatar, coalesce(plays, false))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
