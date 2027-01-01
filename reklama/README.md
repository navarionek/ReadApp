# Reklama na Instagram (rolka 9:16, 26 s)

Kciuk trenuje cały dzień na przewijaniu, więc czas na zawody: PRZEWIJASZ zamienia się w PRZEWRACASZ (kartki).
Na końcu kciuk przewija samą reklamę i film zaczyna się od nowa bez szwu.

- `index.html`: podgląd w przeglądarce, bez dźwięku
- `film.js`: sceny, teksty i czasy (liczone w uderzeniach muzyki)
- `kit.js`: litery, kciuk, książki 3D, konfetti
- `muzyka.py`: muzyka i dźwięki, w całości z syntezy, więc bez licencji i podpisów
- `litery.json`: krzywe liter Anybody (SIL OFL 1.1, jak w `fonts/README.md`); tylko wersaliki, cyfry i kilka znaków
- `znak.js`: logo

Gotowy plik MP4 nie leży w repo. Składa go (potrzebne: ffmpeg, Playwright, `pip install numpy scipy pyloudnorm`):

    python3 reklama/muzyka.py muzyka.wav
    node reklama/render.mjs muzyka.wav czytanko-reklama.mp4

Zmiana czasu sceny w `film.js` wymaga przesunięcia dźwięków w `muzyka.py`. Rok na okładce w finale jest wpisany na stałe.
