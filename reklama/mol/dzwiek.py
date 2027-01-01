# Ścieżka dźwiękowa filmu o molu: lektor + muzyka i efekty z syntezy, ściszane pod głosem.
# Czas w sekundach, przypięty do kwestii lektora tak jak w film.js. Użycie: python3 dzwiek.py sciezka.wav
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.ndimage import maximum_filter1d, uniform_filter1d
from scipy.signal import fftconvolve, resample_poly
from scipy.io import wavfile
import pyloudnorm
sys.path.insert(0, str(Path(__file__).parent.parent))
from synteza import *
from synteza import rng, SR

here = Path(__file__).parent
data = json.loads((here / 'kwestie.json').read_text())
SAY = {l['id']: l for l in data['lines']}
D = round(data['duration'] * 30) / 30
N = round(D * SR)
TAIL = 4 * SR
bus = {k: np.zeros((N + TAIL, 2)) for k in ('music', 'fx', 'send')}
at = lambda k: SAY[k]['from']
end = lambda k: SAY[k]['to']
# Te same cięcia co CUT w film.js
CUT = dict(day=at('dzien') - .28, eat=at('zeruje') - .35, more=at('jeszcze') - .25, block=at('samotnie') - .45, swarm=at('stada') - .5, page=at('punkt') - .25,
           race=at('zosia') - .25, face=at('bartek') - .2, rush=at('rusza') - .12, end=at('czytanko') - .35, off=end('stado') + .45)
BEAT = D / 64  # 16 taktów, więc pętla się domyka


def put(to, sec, x, gain=1.0, pan=0.0, send=0.0):
    i = round(sec * SR) % N
    x = fade(np.array(x, dtype=float))
    lr = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * gain * 1.2
    stop = min(i + len(x), N + TAIL)
    bus[to][i:stop] += lr[:stop - i]
    if send:
        bus['send'][i:stop] += lr[:stop - i] * send


# ----- Instrumenty tylko do tego filmu -----
def pizz(m, d=0.16):
    f = hz(m); t = np.arange(int(d * 5 * SR)) / SR
    return sum(np.sin(2 * np.pi * f * h * (1 + 0.0004 * h * h) * t) / h ** 1.25 * np.exp(-t / d * (0.7 + 0.45 * h)) for h in range(1, 12)) + 0.25 * filt(rng.standard_normal(len(t)) * np.exp(-t / 0.006), 'lowpass', 2400)


def strings(m, sec, swell=0.5, bright=2.2):
    n = int(sec * SR); k = np.linspace(0, 1, n)
    return saw(hz(m), n / SR + 0.001, bright, 9, 0.4, det=12)[:n] * np.interp(k, [0, swell, 0.9, 1], [0.05, 1, 0.8, 0])


def cricket(sec=0.34, f=4300):
    t = np.arange(int(sec * SR)) / SR
    return np.sin(2 * np.pi * f * t) * np.maximum(0, np.sin(2 * np.pi * 27 * t)) ** 2 * np.sin(np.pi * t / sec)


def flutter(sec, rate=24, f=900):
    t = np.arange(int(sec * SR)) / SR
    return filt(rng.standard_normal(len(t)), 'bandpass', [f * 0.4, f * 2]) * np.maximum(0, np.sin(2 * np.pi * rate * t)) ** 1.5 * np.sin(np.pi * np.clip(t / sec, 0, 1)) ** 0.6


def crunch():
    x = np.zeros(int(0.1 * SR))
    for _ in range(9):
        i = rng.integers(0, int(0.055 * SR)); n = int(rng.uniform(0.004, 0.014) * SR)
        x[i:i + n] += rng.standard_normal(n) * np.linspace(1, 0, n) * rng.uniform(0.4, 1)
    return filt(x, 'bandpass', [700, 5200])


def switch():
    return np.concatenate([filt(noise(0.006), 'bandpass', [1500, 7000]) * 1.2, np.zeros(int(0.035 * SR)), filt(noise(0.012) * env(int(0.012 * SR), 0.0005, 0.004), 'bandpass', [900, 6000]), pop(260, 170, 0.02)])


def squeak(f0, f1, sec=0.12):
    t = np.arange(int(sec * SR)) / SR
    return np.sin(2 * np.pi * np.cumsum(np.linspace(f0, f1, len(t)) * (1 + 0.03 * np.sin(2 * np.pi * 38 * t))) / SR) * np.sin(np.pi * t / sec)


# ----- Harmonia: skradający się d-moll; od stada rośnie, w finale F-dur -----
DM, GM, A7, BB, F, C7 = (38, [62, 65, 69]), (43, [62, 67, 70]), (45, [61, 64, 67]), (46, [62, 65, 70]), (41, [60, 65, 69]), (48, [60, 64, 70])
BARS = [DM, DM, GM, A7, DM, DM, BB, C7, F, DM, GM, A7, BB, F, C7, DM]
bar_at = lambda b: BARS[int(b // 4) % 16]


def grid(a, b, step=0.5):
    """Uderzenia siatki, które wypadają między chwilami a i b (w sekundach)."""
    return [q for q in np.arange(0, 64, step) if a - 1e-6 <= q * BEAT < b]


def sneak(a, b, g=1.0, high=True):
    for q in grid(a, b):
        root, tri = bar_at(q); p = q % 4
        if p % 1 == 0:
            put('music', q * BEAT, pizz(root + 12 + (7 if p == 2 else 0), 0.24), 0.5 * g * (1 if p % 2 == 0 else 0.6), -0.15, 0.2)
        else:
            for i, m in enumerate(tri):
                put('music', q * BEAT, pizz(m, 0.11), 0.17 * g, (i - 1) * 0.5, 0.35)
    if high:
        line = {0: 74, 0.5: 73, 1: 74, 2: 77, 3: 74, 4: 72, 4.5: 71, 5: 72, 6: 70, 7: 69}
        for q in grid(a, b):
            if q % 8 in line:
                put('music', q * BEAT, 0.7 * mallet(line[q % 8], 0.14) + 0.4 * pizz(line[q % 8], 0.14), 0.2 * g, 0.3, 0.45)


def groove(a, b, g=1.0, fast=False):
    for q in grid(a, b, 0.25):
        root, tri = bar_at(q); p = round((q % 1) * 4); s = q * BEAT
        if p == 0 or (fast and p == 2):
            put('music', s, kick(), 0.55 * g)
        if p == 2 and not fast or fast and p in (1, 3):
            put('music', s, clap(), (0.24 if not fast else 0.12) * g, send=0.2)
        put('music', s, hat(0.02), 0.13 * g, 0.3)
        if p != 1:
            put('music', s, pizz(root + 12 + (12 if p == 3 else 0), 0.14), 0.42 * g)
        if p in (2, 3):
            for i, m in enumerate(tri):
                put('music', s, pizz(m + 12, 0.08), 0.12 * g, (i - 1) * 0.6, 0.3)


def crickets(a, b, g=1.0):
    for k, (f, pan, every) in enumerate(((4300, -0.6, 0.83), (3900, 0.7, 1.07), (4750, 0.1, 1.61))):
        for s in np.arange(a + k * 0.21, b - 0.3, every):
            put('fx', s, cricket(0.34, f), 0.05 * g, pan, 0.3)


# ----- 1. Pstryk, książka się budzi -----
crickets(0, CUT['day'], 1.0)
put('fx', 0.42 - 0.04, switch(), 0.75, send=0.15)
for s in (0.62, 0.69, 0.76, 0.83):
    put('fx', s, pop(210, 150, 0.018), 0.4, 0.2 * (-1) ** int(s * 100))
put('fx', at('mol') - 0.06, page(0.3), 0.9, send=0.3)
put('fx', at('mol') - 0.02, flutter(0.9, 17, 700), 0.5, send=0.2)
for i, m in enumerate((74, 77, 81, 86)):
    put('music', at('mol') + 0.05 + i * 0.06, mallet(m, 0.3), 0.2, (i - 1.5) * 0.4, 0.6)
sneak(at('mol') + 0.3, CUT['day'])

# ----- 2. Biuro: klawiatura, a pod biurkiem kartki -----
put('fx', CUT['day'], pop(700, 500, 0.03), 0.3)
for s in np.arange(CUT['day'] + 0.15, CUT['eat'] - 0.15, 0.12):
    if rng.random() < 0.72:
        put('fx', s + rng.uniform(-0.02, 0.02), filt(noise(0.012), 'bandpass', [1400, 5200]), 0.13, rng.uniform(-0.3, 0.3))
for i in range(5):
    s = at('dzien') + (i + 0.1) / 1.7
    if s < CUT['eat'] - 0.2:
        put('fx', s, page(0.22), 0.4, 0.1)
for q in grid(CUT['day'], CUT['eat'], 0.5):  # winda z biurowca: banalne dur na cymbałkach
    put('music', q * BEAT, pizz(41 + (12 if q % 1 else 0), 0.18), 0.4)
    put('music', q * BEAT, mallet([77, 81, 84, 81, 79, 82, 84, 88][int(q * 2) % 8], 0.16), 0.17, 0.3, 0.4)

# ----- 3. i 4. Żeruje -----
put('fx', CUT['eat'] - 0.04, switch(), 0.5)
crickets(CUT['eat'], CUT['more'] + 0.2, 0.8)
sneak(CUT['eat'], end('jeszcze') + 0.05, 1.05)
for s in np.arange(CUT['eat'] + 0.05, CUT['more'] - 0.05, 1 / 8.27):
    put('fx', s, crunch(), 0.5 if (s < at('zeruje') - 0.05 or s > end('zeruje')) else 0.2, rng.uniform(-0.2, 0.2))
roll = (end('jeszcze'), at('klamie') - 0.06)
for s in np.arange(*roll, 0.045):  # zegar pędzi do 3:47
    put('fx', s, pop(1500 + 3000 * (s - roll[0]), 1700, 0.01), 0.3, 0.3)
put('music', at('klamie') - 0.05, boom(0.6), 0.75, send=0.4)
for m in (50, 51, 56):
    put('music', at('klamie') - 0.05, strings(m, 1.3, 0.05, 1.6), 0.1, send=0.5)

# ----- 5. Blok: samotnie... i nagle okna -----
crickets(CUT['block'], at('blad'), 1.2)
for m, pan in ((50, -0.4), (57, 0.4), (62, 0)):
    put('music', CUT['block'], strings(m, at('blad') - CUT['block'] - 0.1, 0.6, 0.9), 0.055, pan, 0.6)
for i, m in enumerate((81, 77, 76, 74)):
    put('music', CUT['block'] + 0.4 + i * 0.68, mallet(m, 0.5), 0.17, 0.2, 0.8)
js_rnd = lambda x: (np.sin(x * 127.1 + 311.7) * 43758.5453) % 1  # rnd z kit.js, żeby dźwięk trafiał w zapalane okna
put('music', at('blad') - 0.03, boom(0.5), 0.85, send=0.3)
lit = sorted(at('blad') + 0.02 + js_rnd(i + 3) * 0.5 for i in range(77) if js_rnd(i + 60) < 0.88)
for i, s in enumerate(lit):
    put('fx', s, pop(300, 900, 0.018), 0.16, rng.uniform(-0.7, 0.7))
    if i % 4 == 0:
        put('music', s, mallet([62, 65, 69, 72, 74, 77, 81, 84, 86, 89, 93, 96][(i // 4) % 12 + 0], 0.2), 0.2, rng.uniform(-0.6, 0.6), 0.5)

# ----- 6. Stado -----
form = at('rywalizuja') - 0.1
n = CUT['page'] - CUT['swarm']
for k in range(7):
    put('fx', CUT['swarm'] - 0.15 + k * 0.08, flutter(form - CUT['swarm'] + 0.5, 19 + k * 1.7, 700 + 130 * k), 0.16, (k - 3) * 0.28, 0.2)
for m, pan in ((38, 0), (50, -0.3), (57, 0.3), (62, -0.5), (65, 0.5), (69, 0)):
    put('music', CUT['swarm'], strings(m, form - CUT['swarm'] + 0.1, 0.85, 2.4), 0.062, pan, 0.5)
sneak(CUT['swarm'], form, 0.9, high=False)
for i, s in enumerate((form, form + 0.18, form + 0.36, form + 0.6)):
    put('music', s, boom(0.3), 0.5 + 0.13 * i, send=0.3)
put('fx', form, whoosh(0.55, 500, 6000, 0.8), 0.55)
for i in range(5):  # mole siadają na słupkach, pierwszy dostaje koronę
    put('music', form + 0.5 + i * 0.06, mallet(86 - i * 3, 0.2), 0.24, (i - 2) * 0.35, 0.4)
put('fx', form + 0.64, coin(), 0.2, -0.5, 0.4)

# ----- 7. Strona to punkt: machnięcie, kartka, moneta -----
groove(CUT['page'], CUT['race'])
k = 0
while CUT['page'] + (k + 0.5) / 4.2 < CUT['race']:
    s = CUT['page'] + (k + 0.5) / 4.2
    put('fx', s - 0.04, page(0.13), 0.5, 0.5 * (-1) ** k)
    put('music', s, mallet([77, 81, 84, 86, 89][k % 5] + 0, 0.13), 0.17, 0.4 * (-1) ** k, 0.3)
    k += 1

# ----- 8. Wyścig -----
put('fx', CUT['race'] - 0.1, whoosh(0.4, 400, 5000, 0.4), 0.5)
groove(CUT['race'], CUT['face'], 1.0, fast=True)
put('fx', CUT['race'], flutter(CUT['face'] - CUT['race'], 26, 900), 0.28, -0.2)
go = SAY['zosia']['words'][3]
put('fx', SAY['zosia']['words'][1] - 0.1, flutter(go - at('zosia') + 0.8, 31, 1300), 0.34, 0.3)
put('fx', go - 0.25, whoosh(0.5, 500, 6500, 0.6), 0.6, 0.3)
put('fx', end('zosia') + 0.02, coin(3), 0.24, 0.4, 0.4)

# ----- 9. „Nie rusza go to”: muzyka staje, słychać tylko powiekę -----
t = np.arange(int(0.6 * SR)) / SR
put('music', CUT['face'], sum(np.sin(2 * np.pi * np.cumsum(hz(m) * np.exp(-t * 2.8)) / SR * h) / h for m in (50, 57, 62) for h in (1, 2, 3)) * (1 - t / 0.6) ** 1.3, 0.13)
crickets(CUT['face'] + 0.5, CUT['rush'], 1.3)
for s in np.arange(CUT['face'] + 0.6, end('bartek'), 0.6):
    put('fx', s, pop(1700, 1500, 0.01), 0.14, 0.2)
quiet = end('bartek')
for i, s in enumerate((0.2, 0.27, 0.34, 0.5, 0.57, 0.64, 0.71, 0.78)):
    put('fx', quiet + s, squeak(1500 + 90 * i, 2100 + 110 * i, 0.05), 0.1 + 0.012 * i, 0.3, 0.2)
put('fx', CUT['rush'] - 0.5, whoosh(0.52, 300, 9000, 0.95), 0.6)

# ----- 10. Rusza! -----
put('music', CUT['rush'], boom(0.7), 0.95, send=0.3)
put('music', CUT['rush'], crash(0.7), 0.28, send=0.3)
groove(CUT['rush'], CUT['end'] - 0.1, 1.25, fast=True)
for m in (50, 57, 62, 65, 69):
    put('music', CUT['rush'], strings(m, CUT['end'] - CUT['rush'], 0.7, 3.2), 0.065, (m - 59) / 14, 0.3)
put('fx', CUT['rush'], flutter(CUT['end'] - CUT['rush'], 40, 1000), 0.42)
for s in np.arange(CUT['rush'] + 0.1, CUT['end'] - 0.1, 0.09):
    put('fx', s, page(0.1), 0.24, rng.uniform(-0.8, 0.2))
put('fx', CUT['end'] - 0.34, whoosh(0.5, 500, 7500, 0.6), 0.7, 0.5)

# ----- 11. Finał -----
hit = at('czytanko')
for i in range(5):
    put('fx', CUT['end'] + i * 0.07, flutter(0.7, 28 + i * 2, 900 + 120 * i), 0.24, (i - 2) * 0.4)
for m, pan in ((41, 0), (53, -0.3), (60, 0.3), (65, -0.5), (69, 0.5), (72, 0)):
    put('music', CUT['end'] + 0.1, strings(m, CUT['off'] - CUT['end'] - 0.1, 0.2, 1.5), 0.05, pan, 0.6)
for i, m in enumerate((65, 69, 72, 77, 81, 84)):
    put('music', hit - 0.05 + i * 0.055, mallet(m + 12, 0.4), 0.2, (i - 2.5) * 0.3, 0.6)
put('music', hit - 0.05, boom(0.45), 0.5, send=0.2)
for q in grid(hit + 0.4, CUT['off'] - 0.05):
    put('music', q * BEAT, pizz([53, 60, 57, 60][int(q * 2) % 4], 0.2), 0.34, -0.1, 0.2)
    put('music', q * BEAT, mallet([77, 81, 84, 81, 79, 84, 89, 84][int(q * 2) % 8], 0.18), 0.15, 0.35, 0.5)
put('fx', end('liga') - 0.12, pop(350, 950, 0.05), 0.35)

# ----- 12. Gasną światła -----
put('fx', CUT['off'] - 0.04, switch(), 0.85, send=0.15)
crickets(CUT['off'] + 0.1, D, 1.3)
for i in range(5):
    put('fx', CUT['off'] + 0.3 + [0, .12, .17, .27, .32][i], pop(900 + 130 * i, 1300 + 130 * i, 0.02), 0.2, [0, -.8, -.4, .4, .8][i], 0.3)
put('music', at('klamie2') - 0.04, boom(0.5), 0.6, send=0.4)

# ----- Miks: pod głosem muzyka i efekty cichną -----
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(here / 'lektor.mp3'), '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
v = np.frombuffer(raw, 'float32').astype(float)
v = np.pad(v, (0, max(0, N + TAIL - len(v))))[:N + TAIL]
v = v + 0.35 * filt(v, 'bandpass', [2200, 5500], 1) - 0.2 * filt(v, 'lowpass', 180, 1)
v = np.tanh(v * 1.6) / 1.6  # lekkie wyrównanie głośności sylab
talk = np.zeros(N + TAIL)
for l in data['lines']:
    talk[int((l['from'] - 0.06) * SR):int((l['to'] + 0.02) * SR)] = 1
talk = uniform_filter1d(maximum_filter1d(talk, int(0.1 * SR)), int(0.14 * SR))


def room(x, sec, d, lo, hi):
    ir = rng.standard_normal((int(sec * SR), 2)) * np.exp(-np.arange(int(sec * SR)) / SR / d)[:, None]
    ir = np.stack([filt(ir[:, c], 'bandpass', [lo, hi]) for c in (0, 1)], 1); ir /= np.sqrt((ir ** 2).sum(0))
    return np.stack([fftconvolve(x[:, c], ir[:, c])[:N + TAIL] for c in (0, 1)], 1)


wet = room(bus['send'], 1.2, 0.27, 350, 6500)
voice = np.stack([v, v], 1)
voice += room(voice, 0.5, 0.09, 300, 5000) * 0.09
meter = pyloudnorm.Meter(SR)
bed = bus['music'] * 1.1 + bus['fx'] * 1.0 + wet * 0.4
bed = np.stack([bed[:, c] - 0.4 * filt(bed[:, c], 'lowpass', 110, 1) for c in (0, 1)], 1)
bed *= 10 ** ((-17.5 - meter.integrated_loudness(bed[:N])) / 20)
voice *= 10 ** ((-14.0 - meter.integrated_loudness(voice[:N])) / 20)
bed *= (1 - 0.7 * talk)[:, None]
mix = bed + voice
mix[:TAIL] += mix[N:]
mix = mix[:N]
mix *= 10 ** ((-14 - meter.integrated_loudness(mix)) / 20)
over = np.maximum(maximum_filter1d(np.abs(mix).max(1), int(0.006 * SR)), 1e-6)  # ogranicznik szczytów: ścisza na chwilę, zamiast zniekształcać
mix *= uniform_filter1d(np.minimum(1, 0.8 / over), int(0.006 * SR))[:, None]
mix *= 10 ** ((-14 - meter.integrated_loudness(mix)) / 20)
peak = max(np.abs(resample_poly(mix[:, c], 4, 1)).max() for c in (0, 1))
mix *= min(1, 0.87 / peak)
loud = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9)
for l in data['lines']:
    a, b = int(l['from'] * SR), int(l['to'] * SR)
    print(f"{l['id']:11} głos nad tłem: {loud(voice[a:b]) - loud(bed[a:b]):5.1f} dB")
print(f'{N / SR:.3f} s, {meter.integrated_loudness(mix):.1f} LUFS, szczyt {20 * np.log10(min(peak, 0.87)):.1f} dBTP')
wavfile.write(sys.argv[1], SR, (mix * 32767).astype(np.int16))
