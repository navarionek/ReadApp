-- 20270102013653_quiz_grade_limits.sql
-- Trzy pytania otwarte po pięć prób to do 15 ocen w jednym quizie, więc limity rosną: 45 na dobę na osobę, 600 na 30 dni razem
CREATE OR REPLACE FUNCTION public.claim_quiz_grade(p_user uuid, p_quiz bigint)
RETURNS bigint
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  new_id bigint;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('quiz_grades'));
  IF (SELECT count(*) FROM public.quiz_grades WHERE user_id = p_user AND created_at > now() - interval '1 day') >= 45
    OR (SELECT count(*) FROM public.quiz_grades WHERE created_at > now() - interval '30 days') >= 600 THEN
    RETURN NULL;
  END IF;
  INSERT INTO public.quiz_grades (quiz_id, user_id) VALUES (p_quiz, p_user) RETURNING id INTO new_id;
  RETURN new_id;
END;
$$;
