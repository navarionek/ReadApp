-- Cel roku: ile książek ktoś chce przeczytać (js/yeargoal.js). Osobny wiersz na każdy rok, więc stare cele zostają.
-- Widzą wszyscy zalogowani (jak wpisy i odznaki), ustawia, zmienia i usuwa tylko właściciel.

CREATE TABLE IF NOT EXISTS public.year_goals (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  year integer NOT NULL CHECK (year BETWEEN 2000 AND 2200),
  books integer NOT NULL CHECK (books BETWEEN 1 AND 365),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, year)
);

ALTER TABLE public.year_goals ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.year_goals FROM public, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.year_goals TO authenticated;
GRANT INSERT (year, books) ON TABLE public.year_goals TO authenticated;
-- year też, bo upsert z aplikacji ustawia wszystkie podane kolumny
GRANT UPDATE (year, books) ON TABLE public.year_goals TO authenticated;

CREATE POLICY "Logged in users can see year goals" ON public.year_goals
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users add own year goals" ON public.year_goals
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "Users update own year goals" ON public.year_goals
  FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "Users delete own year goals" ON public.year_goals
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));
