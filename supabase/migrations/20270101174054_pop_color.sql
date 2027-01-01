-- Własny kolor kontrastowy (przyciski i dodatki). NULL = dobierany automatycznie z naprzeciwka kręgu barw.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS pop_color text;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_pop_color_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_pop_color_check CHECK (pop_color IS NULL OR pop_color ~ '^#[0-9a-f]{6}$');

-- Polityka „Users rename only themselves” już ogranicza zmiany do własnego profilu
GRANT UPDATE (pop_color) ON TABLE public.profiles TO authenticated;
