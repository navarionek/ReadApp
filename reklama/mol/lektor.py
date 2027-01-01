# Lektor: każda kwestia w kilku podejściach, wygrywa to, które rozpoznawanie mowy rozumie co do słowa.
# Wynik: lektor.mp3 (cała ścieżka głosu) i kwestie.json (start i koniec każdej kwestii oraz każdego słowa).
# Użycie: python3 lektor.py KATALOG_GLOSU KATALOG_ASR   (potrzebne: sherpa-onnx numpy scipy, ffmpeg)
#   głos: sherpa-onnx-supertonic-3-tts-int8-2026-05-11, ASR: sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8
#   (oba z wydań github.com/k2-fsa/sherpa-onnx: tts-models i asr-models)
import difflib, json, re, subprocess, sys
from multiprocessing import Pool
from pathlib import Path
import numpy as np
from scipy.signal import butter, resample_poly, sosfiltfilt

LEKTOR, MOL = 7, 1
# id, kto, tekst, cisza przed kwestią (s), tempo
KWESTIE = [
    ('mol', LEKTOR, 'Mól książkowy.', 0.95, 0.8),
    ('nocny', LEKTOR, 'Gatunek nocny.', 0.4, 0.84),
    ('dzien', LEKTOR, 'W dzień udaje, że ma inne zajęcia.', 0.7, 0.88),
    ('zeruje', LEKTOR, 'Nocą żeruje.', 0.75, 0.82),
    ('jeszcze', MOL, 'Jeszcze jeden rozdział!', 1.15, 0.95),
    ('klamie', LEKTOR, 'Kłamie.', 0.35, 0.85),
    ('samotnie', LEKTOR, 'Przez lata sądzono, że żyje samotnie.', 0.8, 0.88),
    ('blad', LEKTOR, 'Błąd.', 0.5, 0.82),
    ('stada', LEKTOR, 'Mole książkowe łączą się w stada.', 0.9, 0.9),
    ('rywalizuja', LEKTOR, 'I rywalizują.', 0.3, 0.86),
    ('punkt', LEKTOR, 'Każda przeczytana strona to punkt.', 0.5, 0.9),
    ('zosia', LEKTOR, 'Tu Zosia właśnie wyprzedza Bartka.', 0.55, 0.9),
    ('bartek', LEKTOR, 'Bartek twierdzi, że go to nie rusza.', 0.5, 0.88),
    ('rusza', LEKTOR, 'Bartka to rusza.', 1.05, 0.84),
    ('czytanko', LEKTOR, 'Czytanko.', 1.4, 0.78),
    ('liga', LEKTOR, 'Liga czytania dla znajomych.', 0.25, 0.86),
    ('stado', LEKTOR, 'Znajdź swoje stado.', 0.45, 0.84),
    ('jeszcze2', MOL, 'Jeszcze jeden rozdział!', 1.45, 0.95),
    ('klamie2', LEKTOR, 'Kłamie.', 0.4, 0.85),
]
KONIEC = 0.55
SR = 44100
plain = lambda s: re.sub(r'[^a-ząćęłńóśźż ]', '', s.lower()).replace('ó', 'u').split()


def trim(x):
    e = np.sqrt(np.convolve(x ** 2, np.ones(441) / 441, 'same'))
    on = np.where(e > 0.012 * 1.2)[0]
    return x[max(0, on[0] - 900):on[-1] + 2600]


def init(voice, asr):
    global tts, rec, s
    import sherpa_onnx as s
    m = s.OfflineTtsSupertonicModelConfig(*[f'{voice}/{f}' for f in ('duration_predictor.int8.onnx', 'text_encoder.int8.onnx', 'vector_estimator.int8.onnx', 'vocoder.int8.onnx', 'tts.json', 'unicode_indexer.bin', 'voice.bin')])
    tts = s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(supertonic=m, num_threads=1)))
    rec = s.OfflineRecognizer.from_transducer(*[f'{asr}/{f}' for f in ('encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt')], model_type='nemo_transducer', num_threads=1)


def take(job):
    i, n = job
    _, who, text, _, speed = KWESTIE[i]
    g = s.GenerationConfig()
    g.sid, g.num_steps, g.speed, g.extra = who, 16, speed * (1 + 0.02 * (n % 3 - 1)), {'lang': 'pl'}
    x = trim(np.array(tts.generate(text, g).samples))
    if who == MOL:  # cieniutki głosik: pięć półtonów wyżej i odrobinę szybciej
        x = resample_poly(x, 3, 4)
    st = rec.create_stream()
    st.accept_waveform(SR, np.concatenate([np.zeros(9000), x, np.zeros(13000)]).astype('float32'))
    rec.decode_stream(st)
    r = st.result
    score = difflib.SequenceMatcher(None, ' '.join(plain(text)), ' '.join(plain(r.text))).ratio()
    return i, n, score, x, r.text, [(t, max(0, a - 9000 / SR)) for t, a in zip(r.tokens, r.timestamps)]


if __name__ == '__main__':
    here = Path(__file__).parent
    takes = {}
    jobs = [(i, n) for n in range(4) for i in range(len(KWESTIE))]
    with Pool(4, init, sys.argv[1:3]) as pool:
        for i, n, score, x, heard, toks in pool.imap_unordered(take, jobs):
            takes.setdefault(i, []).append((score, x, heard, toks))
    track, out, now = [], [], 0.0
    for i, (key, who, text, gap, _) in enumerate(KWESTIE):
        best = max(t[0] for t in takes[i])
        good = sorted((t for t in takes[i] if t[0] >= best - 1e-6), key=lambda t: len(t[1]))
        score, x, heard, toks = good[len(good) // 2]  # ze zrozumiałych bierzemy środkową długość
        x = sosfiltfilt(butter(2, 70, 'highpass', fs=SR, output='sos'), x)
        x = x / np.sqrt((x[np.abs(x) > 0.02] ** 2).mean()) * (0.13 if who == LEKTOR else 0.105)
        x[:200] *= np.linspace(0, 1, 200); x[-1200:] *= np.linspace(1, 0, 1200)
        now += gap
        words = text.split()
        starts = [a for t, a in toks if t[0] in ' ▁'] or [0]
        if len(starts) != len(words):  # bez zgodności co do słowa: podział według długości
            c = np.cumsum([0] + [len(w) + 1 for w in words]); starts = list(c[:-1] / c[-1] * len(x) / SR)
        starts[0] = 0
        out.append({'id': key, 'text': text, 'from': round(now, 3), 'to': round(now + len(x) / SR, 3), 'words': [round(now + a, 3) for a in starts]})
        print(f'{key:11}{now:6.2f} {len(x) / SR:5.2f}s  {score:.2f} ({len(good)}/4)  {heard}')
        track += [np.zeros(int(gap * SR)), x]
        now += len(x) / SR
    track.append(np.zeros(int(KONIEC * SR)))
    full = np.concatenate(track)
    print(f'razem {len(full) / SR:.2f} s, szczyt {np.abs(full).max():.2f}')
    (here / 'kwestie.json').write_text(json.dumps({'duration': round(len(full) / SR, 3), 'lines': out}, ensure_ascii=False, indent=1))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '160k', str(here / 'lektor.mp3')], input=np.clip(full, -1, 1).astype('float32').tobytes(), check=True)
