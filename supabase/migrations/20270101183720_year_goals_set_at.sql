-- Odznaki za cel roku: liczy się cel ustawiony co najmniej miesiąc wcześniej, żeby nie dało się go obniżyć tuż przed metą.
-- set_at = kiedy cel powstał albo zmalał (podniesienie go nie rusza). Ustawia baza, aplikacja nie ma do kolumny prawa zapisu.

ALTER TABLE public.year_goals ADD COLUMN IF NOT EXISTS set_at timestamptz NOT NULL DEFAULT now();
UPDATE public.year_goals SET set_at = created_at;

CREATE OR REPLACE FUNCTION public.year_goals_set_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.books < OLD.books OR NEW.year <> OLD.year THEN
    NEW.set_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS year_goals_set_at ON public.year_goals;
CREATE TRIGGER year_goals_set_at
  BEFORE UPDATE OF books, year ON public.year_goals
  FOR EACH ROW EXECUTE FUNCTION public.year_goals_set_at();

REVOKE ALL ON FUNCTION public.year_goals_set_at() FROM public, anon, authenticated;
