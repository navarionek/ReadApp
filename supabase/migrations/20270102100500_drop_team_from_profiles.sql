-- 20270102100500_drop_team_from_profiles.sql
-- Druga część 20270102100000: kolumny znikają z profili dopiero, gdy działa wersja strony, która ich nie czyta.
ALTER TABLE public.profiles DROP COLUMN core_team, DROP COLUMN hides_outsiders;
NOTIFY pgrst, 'reload schema';
