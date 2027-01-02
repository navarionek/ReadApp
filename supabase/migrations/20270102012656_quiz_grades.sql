-- 20270102012656_quiz_grades.sql
-- Ocena odpowiedzi „własnymi słowami” przez Claude (funkcja grade-answer). Tabela służy do limitów i kosztów, treści
-- odpowiedzi w niej nie ma. Używa jej tylko serwer.
CREATE TABLE public.quiz_grades (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  quiz_id bigint NOT NULL REFERENCES public.book_quizzes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  good boolean,
  usage jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX quiz_grades_user_id_idx ON public.quiz_grades (user_id, created_at);
CREATE INDEX quiz_grades_quiz_id_idx ON public.quiz_grades (quiz_id);
ALTER TABLE public.quiz_grades ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.quiz_grades FROM public, anon, authenticated;

-- Zajmuje jedną ocenę; NULL = limit wyczerpany (20 na dobę na osobę, 300 na 30 dni razem)
CREATE FUNCTION public.claim_quiz_grade(p_user uuid, p_quiz bigint)
RETURNS bigint
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  new_id bigint;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('quiz_grades'));
  IF (SELECT count(*) FROM public.quiz_grades WHERE user_id = p_user AND created_at > now() - interval '1 day') >= 20
    OR (SELECT count(*) FROM public.quiz_grades WHERE created_at > now() - interval '30 days') >= 300 THEN
    RETURN NULL;
  END IF;
  INSERT INTO public.quiz_grades (quiz_id, user_id) VALUES (p_quiz, p_user) RETURNING id INTO new_id;
  RETURN new_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.claim_quiz_grade(uuid, bigint) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_quiz_grade(uuid, bigint) TO service_role;
