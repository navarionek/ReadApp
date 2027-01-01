# Reklamy na Instagram (rolki 9:16)

## 1. Kciuk na zawodach (26 s, muzyka)

Kciuk trenuje cały dzień na przewijaniu, więc czas na zawody: PRZEWIJASZ zamienia się w PRZEWRACASZ (kartki).
Na końcu kciuk przewija samą reklamę i film zaczyna się od nowa bez szwu.

- `index.html`: podgląd w przeglądarce, bez dźwięku
- `film.js`: sceny, teksty i czasy (liczone w uderzeniach muzyki)
- `kit.js`: litery, kciuk, książki 3D, konfetti
- `muzyka.py`: muzyka i dźwięki, w całości z syntezy (instrumenty w `synteza.py`), więc bez licencji i podpisów
- `litery.json`: krzywe liter Anybody (SIL OFL 1.1, jak w `fonts/README.md`); tylko wersaliki, cyfry i kilka znaków
- `znak.js`: logo

Gotowy plik MP4 nie leży w repo. Składa go (potrzebne: ffmpeg, Playwright, `pip install numpy scipy pyloudnorm`):

    python3 reklama/muzyka.py muzyka.wav
    node reklama/render.mjs muzyka.wav czytanko-reklama.mp4

Zmiana czasu sceny w `film.js` wymaga przesunięcia dźwięków w `muzyka.py`. Rok na okładce w finale jest wpisany na stałe.

## 2. Mól książkowy (38 s, lektor)

Film przyrodniczy śmiertelnie poważnym głosem: mól, którego skrzydła są otwartą książką, żeruje nocą i łączy się w stada.
Podgląd: `index.html?film=mol`. Korzysta z `kit.js`, `litery.json`, `znak.js` i `synteza.py`.

- `mol/lektor.py`: teksty lektora, głos i tempo; zapisuje `mol/lektor.mp3` i `mol/kwestie.json` (kiedy pada każde słowo)
- `mol/film.js`: sceny przypięte do słów z `kwestie.json`; `mol/mol.js`: rysunek mola
- `mol/dzwiek.py`: muzyka i efekty, ściszane pod głosem

Składanie:

    python3 reklama/mol/dzwiek.py sciezka.wav
    node reklama/render.mjs sciezka.wav czytanko-mol.mp4 8 mol

Żywy lektor zamiast syntetycznego: podmienić `lektor.mp3` i wpisać nowe czasy w `kwestie.json`; obraz i muzyka dopasują się same.
Głos to model Supertonic 3 (licencja OpenRAIL-M, przed płatną kampanią warto ją przeczytać).
