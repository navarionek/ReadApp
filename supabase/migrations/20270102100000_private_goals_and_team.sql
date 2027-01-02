-- 20270102100000_private_goals_and_team.sql
-- Cel roku i core team są prywatne: każdy odczyta tylko swoje, także admin i także z innej aplikacji niż Czytanko.
-- Odznaki za cel innych osób przychodzą z user_badges (zapisuje je właściciel), więc ich celów apka nie potrzebuje.
DROP POLICY "Logged in users can see year goals" ON public.year_goals;
CREATE POLICY "Users see own year goals" ON public.year_goals
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

-- Zamiast kolumn w profiles (profile widzą wszyscy): osobna tabela, wiersz = osoba jest w core teamie.
-- Skład ustawia się tylko w bazie, przełącznik hides_outsiders każdy zmienia u siebie (js/coreteam.js).
CREATE TABLE public.core_team (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  hides_outsiders boolean NOT NULL DEFAULT true
);
ALTER TABLE public.core_team ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.core_team FROM public, anon, authenticated;
GRANT SELECT, UPDATE (hides_outsiders) ON TABLE public.core_team TO authenticated;
CREATE POLICY "Members see own row" ON public.core_team
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "Members change own row" ON public.core_team
  FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
INSERT INTO public.core_team (user_id, hides_outsiders)
  SELECT id, hides_outsiders FROM public.profiles WHERE core_team;
NOTIFY pgrst, 'reload schema';
