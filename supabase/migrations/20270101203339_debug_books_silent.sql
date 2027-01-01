-- 20270101203339_debug_books_silent.sql
-- Książka debugowa nic nie wysyła: ani powiadomienia o nowej książce, ani o komentarzach pod nią.
CREATE OR REPLACE TRIGGER reads_notify AFTER INSERT ON public.reads
  FOR EACH ROW WHEN (NOT NEW.debug) EXECUTE FUNCTION public.notify_new_read();

CREATE OR REPLACE FUNCTION public.notify_comment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.reads WHERE id = NEW.read_id AND debug) THEN
    RETURN NEW;
  END IF;
  PERFORM net.http_post(
    url := 'https://ipqjdqvfyfgggykaazug.supabase.co/functions/v1/notify-comment',
    body := jsonb_build_object('id', NEW.id),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Powiadomienie nie może zablokować dodania komentarza
  RAISE WARNING 'notify_comment: %', SQLERRM;
  RETURN NEW;
END;
$$;
