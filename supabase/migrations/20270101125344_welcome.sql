-- 20270101125344_welcome.sql
-- Powitanie po pierwszym logowaniu: nowa osoba ustawia nick i kolor (js/welcome.js).
-- Obecne konta mają to za sobą; nowe dostają na start imię z zaproszenia zamiast nazwy z Google.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS welcomed boolean NOT NULL DEFAULT true;
ALTER TABLE public.profiles ALTER COLUMN welcomed SET DEFAULT false;

-- Polityka „Users rename only themselves” już ogranicza zmiany do własnego profilu
GRANT UPDATE (welcomed) ON TABLE public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  avatar text := coalesce(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'picture');
  invited text := (SELECT a.invite_name FROM public.allowed_emails a WHERE a.email = lower(btrim(NEW.email)));
BEGIN
  IF avatar IS NULL OR char_length(avatar) > 500 OR avatar !~ '^https://[a-z0-9.-]+\.googleusercontent\.com/' THEN
    avatar := NULL;
  END IF;
  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (NEW.id, left(coalesce(invited, NEW.raw_user_meta_data->>'full_name', NEW.email), 50), avatar)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
