-- Na której stronie ktoś jest w zaczętej książce (karta „Punkty w drodze” na Starcie). NULL = nie podano.

ALTER TABLE public.reading_now ADD COLUMN IF NOT EXISTS current_page integer;

ALTER TABLE public.reading_now DROP CONSTRAINT IF EXISTS reading_now_current_page_check;
ALTER TABLE public.reading_now ADD CONSTRAINT reading_now_current_page_check CHECK (current_page IS NULL OR current_page BETWEEN 0 AND 20000);

-- Polityka „Users update own reading now” już ogranicza zmiany do własnych książek
GRANT UPDATE (current_page) ON TABLE public.reading_now TO authenticated;
