-- 20270101151513_feedback.sql
-- Uwagi do apki: każdy może wysłać, czyta i odhacza je tylko admin. Trigger woła funkcję notify-feedback (push do admina).
CREATE TABLE public.feedback (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 3 AND 1500),
  created_at timestamptz NOT NULL DEFAULT now(),
  done_at timestamptz,
  notified_at timestamptz
);
CREATE INDEX feedback_user_id_idx ON public.feedback (user_id);
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.feedback FROM public, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.feedback TO authenticated;
GRANT INSERT (body) ON TABLE public.feedback TO authenticated;
GRANT UPDATE (done_at) ON TABLE public.feedback TO authenticated;

CREATE POLICY "Users send own feedback" ON public.feedback
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "Admins read feedback" ON public.feedback
  FOR SELECT TO authenticated USING ((SELECT public.is_admin()));
CREATE POLICY "Admins update feedback" ON public.feedback
  FOR UPDATE TO authenticated USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY "Admins delete feedback" ON public.feedback
  FOR DELETE TO authenticated USING ((SELECT public.is_admin()));

CREATE FUNCTION public.notify_feedback()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM net.http_post(
    url := 'https://ipqjdqvfyfgggykaazug.supabase.co/functions/v1/notify-feedback',
    body := jsonb_build_object('id', NEW.id),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Powiadomienie nie może zablokować wysłania uwagi
  RAISE WARNING 'notify_feedback: %', SQLERRM;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.notify_feedback() FROM public, anon, authenticated;

CREATE TRIGGER feedback_notify AFTER INSERT ON public.feedback
  FOR EACH ROW EXECUTE FUNCTION public.notify_feedback();
