# Reklama na Instagram, wersja z kotem (Reels / Stories, 1080 × 1920, 26 s, pętla)

Podgląd na żywo: `/reklama-kot/` (kliknij „Odtwórz”), pojedyncza klatka: `/reklama-kot/?t=12.5`.

- `film.js`: scenariusz i wszystkie sceny, cały film to funkcja `seek(t)`
- `kit.js` litery i konfetti, `kot.js` kot i kciuk, `swiat.js` książki w 3D, `curl.js` przewracana kartka
- `muzyka.py`: muzyka i dźwięki policzone od zera (bez sampli, więc bez licencji)

Nowy plik wideo po zmianach (opis zmiennych jest w `render.cjs`):

    node render.cjs kartki    # tylko gdy zmienił się wygląd scen: zrzuty do przewracania kartek
    node render.cjs film      # liczy tylko brakujące klatki; przed nowym renderem usuń wynik/f
    ./zloz.sh                 # dźwięk i gotowy wynik/czytanko-reklama.mp4

Imiona i punkty są zmyślone, tytuły i liczby stron pochodzą z `js/sample.js`, a powiadomienie ma treść
z `supabase/functions/notify-new-read`.
