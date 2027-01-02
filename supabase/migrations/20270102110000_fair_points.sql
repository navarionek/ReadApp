-- 20270102110000_fair_points.sql
-- Punkty nie do podrobienia z pominięciem aplikacji: mnożnik musi wynikać z tabeli multipliers, a książka
-- nie może przejść do późniejszego roku niż ten, w którym ją naprawdę dodano.

-- Prawdziwa chwila dodania. Ustawia ją baza, nikt nie ma do niej prawa zapisu (INSERT i UPDATE są nadane na kolumny).
ALTER TABLE public.reads ADD COLUMN added_at timestamptz;
UPDATE public.reads SET added_at = coalesce(notified_at, created_at, now());
ALTER TABLE public.reads ALTER COLUMN added_at SET DEFAULT now(), ALTER COLUMN added_at SET NOT NULL;

CREATE FUNCTION public.reads_fair_points()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  labels text[] := coalesce(NEW.multiplier_labels, '{}');
  expected numeric := 1;
  found_labels integer := 0;
  m record;
BEGIN
  -- Serwer i SQL admina (bez zalogowanej osoby) mogą poprawiać wszystko
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;

  -- Stare wpisy zachowują mnożnik, z którym powstały (w 2026 były inne wartości), póki nikt go nie zmienia
  IF TG_OP = 'INSERT' OR NEW.multiplier IS DISTINCT FROM OLD.multiplier
    OR NEW.multiplier_labels IS DISTINCT FROM OLD.multiplier_labels THEN
    FOR m IN SELECT value FROM public.multipliers WHERE label = ANY (labels) LOOP
      expected := expected * m.value;
      found_labels := found_labels + 1;
    END LOOP;
    -- Liczba się nie zgadza, gdy nazwa jest nieznana albo powtórzona
    IF found_labels <> cardinality(labels) OR abs(NEW.multiplier - expected) > 0.0001 THEN
      RAISE EXCEPTION 'Mnożnik nie zgadza się z obecną listą mnożników. Odśwież Czytanko i spróbuj ponownie.';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.created_at IS DISTINCT FROM OLD.created_at
    AND (NEW.created_at IS NULL OR extract(year FROM NEW.created_at AT TIME ZONE 'Europe/Warsaw') > extract(year FROM NEW.added_at AT TIME ZONE 'Europe/Warsaw')) THEN
    RAISE EXCEPTION 'Tej książki nie da się przenieść na późniejszy rok, bo została dodana w %.', extract(year FROM NEW.added_at AT TIME ZONE 'Europe/Warsaw')::int;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.reads_fair_points() FROM public, anon, authenticated;

CREATE TRIGGER reads_fair_points
  BEFORE INSERT OR UPDATE OF multiplier, multiplier_labels, created_at ON public.reads
  FOR EACH ROW EXECUTE FUNCTION public.reads_fair_points();
NOTIFY pgrst, 'reload schema';
