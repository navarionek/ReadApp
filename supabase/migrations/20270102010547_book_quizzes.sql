-- 20270102010547_book_quizzes.sql
-- Quiz po książce: pytania układa Claude (funkcja make-quiz), raz na książkę, i służą każdemu, kto ją skończył.
-- O quiz prosi się przez request_quiz: tam są limity, więc apka nie może ich obejść. Wyniki nie dają punktów.
CREATE FUNCTION public.book_key(t text)
RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path = ''
AS $$
  -- To samo co normalizeTitle w functions/_shared/logic.js
  SELECT btrim(regexp_replace(
    replace(regexp_replace(normalize(lower(coalesce(t, '')), NFD), '[\u0300-\u036f]', '', 'g'), 'ł', 'l'),
    '[^a-z0-9]+', ' ', 'g'));
$$;
REVOKE EXECUTE ON FUNCTION public.book_key(text) FROM public, anon, authenticated;

CREATE TABLE public.book_quizzes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title_key text NOT NULL,
  title text NOT NULL,
  author text,
  published_year integer,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'working', 'ready', 'unknown', 'failed')),
  content jsonb,
  requested_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  attempts integer NOT NULL DEFAULT 1,
  usage jsonb,
  error text
);
CREATE INDEX book_quizzes_title_key_idx ON public.book_quizzes (title_key);
CREATE INDEX book_quizzes_requested_by_idx ON public.book_quizzes (requested_by);
ALTER TABLE public.book_quizzes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.book_quizzes FROM public, anon, authenticated;
GRANT SELECT (id, title_key, title, author, status, content, requested_at, finished_at) ON TABLE public.book_quizzes TO authenticated;
CREATE POLICY "Logged in users can see quizzes" ON public.book_quizzes
  FOR SELECT TO authenticated USING (true);

CREATE TABLE public.quiz_results (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  quiz_id bigint NOT NULL REFERENCES public.book_quizzes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  score smallint NOT NULL,
  total smallint NOT NULL CHECK (total BETWEEN 1 AND 30),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (score BETWEEN 0 AND total)
);
CREATE INDEX quiz_results_quiz_id_idx ON public.quiz_results (quiz_id);
CREATE INDEX quiz_results_user_id_idx ON public.quiz_results (user_id);
ALTER TABLE public.quiz_results ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.quiz_results FROM public, anon, authenticated;
GRANT SELECT ON TABLE public.quiz_results TO authenticated;
GRANT INSERT (quiz_id, score, total) ON TABLE public.quiz_results TO authenticated;
CREATE POLICY "Logged in users can see quiz results" ON public.quiz_results
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users add own quiz results" ON public.quiz_results
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));

-- Zwraca id quizu do książki z mojej półki; gdy go nie ma, zamawia. p_table: reads albo past_reads
CREATE FUNCTION public.request_quiz(p_table text, p_id integer)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  me uuid := auth.uid();
  book record;
  quiz public.book_quizzes;
  k text;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501'; END IF;
  IF p_table = 'past_reads' THEN
    SELECT title, author, published_year INTO book FROM public.past_reads WHERE id = p_id AND user_id = me AND NOT unfinished;
  ELSE
    SELECT title, author, published_year INTO book FROM public.reads WHERE id = p_id AND user_id = me AND NOT unfinished AND NOT debug;
  END IF;
  IF book.title IS NULL THEN RAISE EXCEPTION 'Quiz jest tylko do książek, które masz skończone na swojej półce.'; END IF;
  k := public.book_key(book.title);
  IF k = '' THEN k := lower(btrim(book.title)); END IF;

  -- Dwie osoby naraz: druga dostaje quiz zamówiony przez pierwszą, a limity liczą się po kolei
  PERFORM pg_advisory_xact_lock(hashtext('book_quizzes'));
  SELECT * INTO quiz FROM public.book_quizzes q
    WHERE q.title_key = k
      AND (public.book_key(q.author) = '' OR public.book_key(book.author) = '' OR public.book_key(q.author) = public.book_key(book.author))
    ORDER BY (q.status = 'ready') DESC, q.id LIMIT 1;
  IF quiz.id IS NOT NULL THEN
    IF quiz.status IN ('ready', 'unknown') THEN RETURN quiz.id; END IF;
    IF quiz.status <> 'failed' AND quiz.requested_at > now() - interval '4 minutes' THEN RETURN quiz.id; END IF;
    IF quiz.attempts >= 4 THEN RAISE EXCEPTION 'Tego quizu nie udało się ułożyć mimo kilku prób.'; END IF;
  END IF;

  IF (SELECT count(*) FROM public.book_quizzes WHERE requested_by = me AND requested_at > now() - interval '1 day') >= 5 THEN
    RAISE EXCEPTION 'Na dziś wystarczy: 5 nowych quizów dziennie. Wróć jutro.';
  END IF;
  IF (SELECT coalesce(sum(attempts), 0) FROM public.book_quizzes WHERE requested_at > now() - interval '30 days') >= 30 THEN
    RAISE EXCEPTION 'Limit nowych quizów na ten miesiąc się skończył. Gotowe quizy dalej działają.';
  END IF;

  IF quiz.id IS NULL THEN
    INSERT INTO public.book_quizzes (title_key, title, author, published_year, requested_by)
      VALUES (k, btrim(book.title), nullif(btrim(book.author), ''), book.published_year, me) RETURNING * INTO quiz;
  ELSE
    UPDATE public.book_quizzes SET status = 'pending', requested_by = me, requested_at = now(), attempts = attempts + 1, error = NULL
      WHERE id = quiz.id;
  END IF;
  PERFORM net.http_post(
    url := 'https://ipqjdqvfyfgggykaazug.supabase.co/functions/v1/make-quiz',
    body := jsonb_build_object('id', quiz.id),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
  RETURN quiz.id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.request_quiz(text, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.request_quiz(text, integer) TO authenticated;
