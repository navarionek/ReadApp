-- 20270102000017_core_team.sql
-- Core team: osoby z tą flagą (ustawianą tylko w bazie) mogą schować u siebie tych, którzy nie grają o pieniądze,
-- w Rankingu i na Półce (js/coreteam.js). Przełącznik w ustawieniach jest ich własny i działa na każdym urządzeniu.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS core_team boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS hides_outsiders boolean NOT NULL DEFAULT true;  -- znaczy coś tylko przy core_team
GRANT UPDATE (hides_outsiders) ON public.profiles TO authenticated;
