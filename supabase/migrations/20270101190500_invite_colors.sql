-- 20270101190500_invite_colors.sql
-- Po podpisaniu przysięgi zwój leci do centrali, gdzie leżą zwoje osób, które już są w Czytanku, z pieczęciami
-- w ich kolorach (zaproszenie/rite.js). Osoba z linkiem dostaje same kolory, bez imion.
-- Jak w 20270101172741_invite_oath.sql, doszło tylko 'colors'.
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
  FROM inv CROSS JOIN past LEFT JOIN public.prizes pr ON pr.year = inv.year;
$$;
