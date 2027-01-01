-- 20270101203000_debug_books.sql
-- Książka debugowa: wpis testowy admina, który nie liczy się do odznak (js/badges.js). Zaznaczyć może go tylko admin.
-- finish_reading i start_from_queue: jak dotąd, doszedł tylko p_debug (NULL przy kończeniu = tak jak w „Teraz czytam”).
ALTER TABLE public.reads ADD COLUMN debug boolean NOT NULL DEFAULT false;
ALTER TABLE public.reading_now ADD COLUMN debug boolean NOT NULL DEFAULT false;
GRANT INSERT (debug) ON public.reads, public.reading_now TO authenticated;

CREATE POLICY "Only admin adds debug reads" ON public.reads AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (NOT debug OR (SELECT public.is_admin()));
CREATE POLICY "Only admin adds debug reading now" ON public.reading_now AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (NOT debug OR (SELECT public.is_admin()));

DROP FUNCTION public.finish_reading(integer, integer, numeric, boolean, text[], text);
CREATE FUNCTION public.finish_reading(p_reading_id integer, p_pages integer, p_multiplier numeric, p_unfinished boolean DEFAULT false, p_labels text[] DEFAULT NULL, p_author text DEFAULT NULL, p_debug boolean DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  r public.reading_now%ROWTYPE;
  new_id integer;
  final_author text;
BEGIN
  SELECT * INTO r FROM public.reading_now
  WHERE id = p_reading_id AND user_id = (SELECT auth.uid())
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie ma takiej książki w „Teraz czytam”' USING ERRCODE = '42501';
  END IF;

  final_author := CASE WHEN p_author IS NULL THEN r.author ELSE nullif(btrim(p_author), '') END;

  INSERT INTO public.reads (title, pages, multiplier, multiplier_labels, unfinished, started_at, author, debug)
  VALUES (r.title, p_pages, p_multiplier, p_labels, p_unfinished, r.started_at, final_author, coalesce(p_debug, r.debug))
  RETURNING id INTO new_id;

  -- Okładka i reszta danych wybrane w trakcie czytania (autor jest już wpisany wyżej)
  IF r.info_checked_at IS NOT NULL THEN
    UPDATE public.reads
    SET cover_url = r.cover_url, published_year = r.published_year,
        info_url = r.info_url, description = r.description, info_checked_at = r.info_checked_at
    WHERE id = new_id;
  END IF;

  DELETE FROM public.reading_now WHERE id = r.id;
  RETURN new_id;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.finish_reading(integer, integer, numeric, boolean, text[], text, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.finish_reading(integer, integer, numeric, boolean, text[], text, boolean) TO authenticated, service_role;

DROP FUNCTION public.start_from_queue(integer, timestamptz);
CREATE FUNCTION public.start_from_queue(p_id integer, p_started_at timestamptz DEFAULT now(), p_debug boolean DEFAULT false)
RETURNS integer
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  q public.reading_queue%ROWTYPE;
  new_id integer;
BEGIN
  SELECT * INTO q FROM public.reading_queue
  WHERE id = p_id AND user_id = (SELECT auth.uid())
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie ma takiej książki w kolejce' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.reading_now (title, started_at, author, debug)
  VALUES (q.title, p_started_at, q.author, p_debug)
  RETURNING id INTO new_id;

  IF q.info_checked_at IS NOT NULL THEN
    UPDATE public.reading_now
    SET cover_url = q.cover_url, published_year = q.published_year, page_count = q.page_count,
        info_url = q.info_url, description = q.description, info_checked_at = q.info_checked_at
    WHERE id = new_id;
  END IF;

  DELETE FROM public.reading_queue WHERE id = q.id;
  RETURN new_id;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.start_from_queue(integer, timestamptz, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.start_from_queue(integer, timestamptz, boolean) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
