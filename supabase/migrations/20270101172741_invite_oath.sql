-- 20270101172741_invite_oath.sql
-- Przysięga w zaproszeniu (zaproszenie/oath.js): bez podpisu nie ma logowania. Zapisujemy tylko, kiedy ktoś podpisał,
-- żeby po otwarciu linku w innej przeglądarce nie trzeba było podpisywać drugi raz. Samego podpisu nie trzymamy.

ALTER TABLE public.allowed_emails ADD COLUMN IF NOT EXISTS oath_signed_at timestamptz;

-- Osoba z linkiem podpisuje jeszcze bez konta. false = zły albo wycofany link. Liczy się pierwszy podpis.
CREATE OR REPLACE FUNCTION public.sign_invite_oath(p_token text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.allowed_emails SET oath_signed_at = coalesce(oath_signed_at, now())
  WHERE invite_token = p_token;
  RETURN FOUND;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.sign_invite_oath(text) FROM public;
GRANT EXECUTE ON FUNCTION public.sign_invite_oath(text) TO anon, authenticated;

-- Jak w 20270101134556_prize_stake.sql, doszło tylko 'sworn'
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
    'multipliers', coalesce((SELECT jsonb_agg(jsonb_build_object('label', m.label, 'value', m.value) ORDER BY m.id)
      FROM public.multipliers m), '[]'::jsonb)
  )
  FROM inv CROSS JOIN past LEFT JOIN public.prizes pr ON pr.year = inv.year;
$$;
