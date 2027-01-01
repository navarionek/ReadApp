-- 20270101201810_comment_push_and_queue_from.sql
-- Powiadomienia o komentarzach: trigger woła funkcję notify-comment (push do właściciela książki i osób,
-- które już pod nią pisały).
-- „Też chcę przeczytać”: książka z cudzej półki trafia do kolejki od razu z okładką i danymi; from_user_id = od kogo.
ALTER TABLE public.book_comments ADD COLUMN notified_at timestamptz;

CREATE FUNCTION public.notify_comment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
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
REVOKE EXECUTE ON FUNCTION public.notify_comment() FROM public, anon, authenticated;

CREATE TRIGGER book_comments_notify AFTER INSERT ON public.book_comments
  FOR EACH ROW EXECUTE FUNCTION public.notify_comment();

ALTER TABLE public.reading_queue
  ADD COLUMN from_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD CONSTRAINT reading_queue_from_other_check CHECK (from_user_id <> user_id);
CREATE INDEX reading_queue_from_user_id_idx ON public.reading_queue (from_user_id);
GRANT INSERT (cover_url, published_year, page_count, info_url, description, info_checked_at, from_user_id)
  ON TABLE public.reading_queue TO authenticated;

NOTIFY pgrst, 'reload schema';
