-- 20261206130000_bce_published_year.sql
-- Rok wydania przed naszą erą (np. Platon, −375): lata ujemne, od −5000 do 2100.
-- Zmienia się tylko dolna granica w ograniczeniu book_info każdej z tabel z książkami.

ALTER TABLE public.reads DROP CONSTRAINT IF EXISTS reads_book_info_check;
ALTER TABLE public.reads ADD CONSTRAINT reads_book_info_check CHECK (
  (cover_url IS NULL OR cover_url ~ '^https://(books\.google\.com|books\.googleusercontent\.com|covers\.openlibrary\.org)/'
    OR cover_url ~ '^https://ipqjdqvfyfgggykaazug\.supabase\.co/storage/v1/object/public/covers/')
  AND (info_url IS NULL OR info_url ~ '^https://(books\.google\.[a-z.]+|openlibrary\.org)/')
  AND (author IS NULL OR char_length(author) <= 200)
  AND (published_year IS NULL OR published_year BETWEEN -5000 AND 2100)
  AND (description IS NULL OR char_length(description) <= 3000)
);

ALTER TABLE public.reading_now DROP CONSTRAINT IF EXISTS reading_now_book_info_check;
ALTER TABLE public.reading_now ADD CONSTRAINT reading_now_book_info_check CHECK (
  (cover_url IS NULL OR cover_url ~ '^https://(books\.google\.com|books\.googleusercontent\.com|covers\.openlibrary\.org)/'
    OR cover_url ~ '^https://ipqjdqvfyfgggykaazug\.supabase\.co/storage/v1/object/public/covers/')
  AND (info_url IS NULL OR info_url ~ '^https://(books\.google\.[a-z.]+|openlibrary\.org)/')
  AND (author IS NULL OR char_length(author) <= 200)
  AND (published_year IS NULL OR published_year BETWEEN -5000 AND 2100)
  AND (description IS NULL OR char_length(description) <= 3000)
);

ALTER TABLE public.reading_queue DROP CONSTRAINT IF EXISTS reading_queue_book_info_check;
ALTER TABLE public.reading_queue ADD CONSTRAINT reading_queue_book_info_check CHECK (
  (cover_url IS NULL OR cover_url ~ '^https://(books\.google\.com|books\.googleusercontent\.com|covers\.openlibrary\.org)/'
    OR cover_url ~ '^https://ipqjdqvfyfgggykaazug\.supabase\.co/storage/v1/object/public/covers/')
  AND (info_url IS NULL OR info_url ~ '^https://(books\.google\.[a-z.]+|openlibrary\.org)/')
  AND (author IS NULL OR char_length(author) <= 200)
  AND (published_year IS NULL OR published_year BETWEEN -5000 AND 2100)
  AND (description IS NULL OR char_length(description) <= 3000)
);

ALTER TABLE public.past_reads DROP CONSTRAINT IF EXISTS past_reads_book_info_check;
ALTER TABLE public.past_reads ADD CONSTRAINT past_reads_book_info_check CHECK (
  (cover_url IS NULL OR cover_url ~ '^https://(books\.google\.com|books\.googleusercontent\.com|covers\.openlibrary\.org)/'
    OR cover_url ~ '^https://ipqjdqvfyfgggykaazug\.supabase\.co/storage/v1/object/public/covers/')
  AND (info_url IS NULL OR info_url ~ '^https://(books\.google\.[a-z.]+|openlibrary\.org)/')
  AND (author IS NULL OR char_length(author) <= 200)
  AND (published_year IS NULL OR published_year BETWEEN -5000 AND 2100)
  AND (description IS NULL OR char_length(description) <= 3000)
);
