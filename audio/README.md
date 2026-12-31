Muzyka Czytanko Wrapped (`wrapped.mp3`), skomponowana na potrzeby apki i wyrenderowana skryptami z `src/`.

- `src/eng.py`: silnik (nuty, bębny, miks), `src/disco.py`, `src/boombap.py`, `src/house.py`: trzy utwory. W apce gra `disco`.
- Instrumenty: FluidR3 GM (Frank Wen, licencja MIT), pakiet `fluid-soundfont-gm`; bębny i syntezatory liczone w kodzie.
- Uruchomienie: `apt install fluidsynth fluid-soundfont-gm`, `pip install numpy scipy pedalboard mido pyloudnorm`,
  potem w `src/`: `python3 disco.py` i `ffmpeg -i disco.wav -b:a 128k ../wrapped.mp3`.
- Skrypt wypisuje początek i koniec pętli w sekundach; te liczby trafiają do `LOOP` w `js/wrapped/music.js`.
