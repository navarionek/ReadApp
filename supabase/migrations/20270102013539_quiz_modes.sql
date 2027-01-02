-- 20270102013539_quiz_modes.sql
-- Quiz można zrobić cały albo tylko z pytań otwartych; wyniki obu trybów liczą się osobno
ALTER TABLE public.quiz_results ADD COLUMN mode text NOT NULL DEFAULT 'all' CHECK (mode IN ('all', 'open'));
GRANT INSERT (mode) ON public.quiz_results TO authenticated;
