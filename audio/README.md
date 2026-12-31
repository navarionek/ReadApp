Muzyka Czytanko Wrapped (`wrapped.mp3`), skomponowana na potrzeby apki i wyrenderowana skryptami z `src/`.

- `src/eng.py` to silnik (nuty, bębny, miks), a `jazz.py`, `disco.py`, `boombap.py`, `house.py` to utwory. W apce gra `jazz`.
- Fortepian w `jazz`: Salamander Grand Piano, Alexander Holm, licencja CC BY 3.0
  (https://creativecommons.org/licenses/by/3.0/), https://github.com/sfzinstruments/SalamanderGrandPiano.
  Próbki zostały przestrojone, wyrównane i zmiksowane z resztą.
- Pozostałe instrumenty: FluidR3 GM (Frank Wen, licencja MIT), pakiet `fluid-soundfont-gm`.
- Uruchomienie: `apt install fluidsynth fluid-soundfont-gm`, `pip install numpy scipy pedalboard mido pyloudnorm`,
  potem w `src/`: `SALAMANDER=ścieżka python3 jazz.py` i `ffmpeg -i jazz.wav -b:a 128k ../wrapped.mp3`.
- Skrypt wypisuje początek i koniec pętli w sekundach; te liczby trafiają do `LOOP` w `js/wrapped/music.js`.
