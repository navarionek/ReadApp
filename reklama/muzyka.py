# Muzyka i dźwięki reklamy, w całości z syntezy (bez cudzych nagrań, więc bez licencji).
# Czas w uderzeniach, tak jak w film.js. Użycie: python3 muzyka.py muzyka.wav   (potrzebne: numpy, scipy, pyloudnorm)
import sys
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
from scipy.io import wavfile
import pyloudnorm

SR = 48000
BEAT = 14 / 30
BEATS = 56
N = round(BEATS * BEAT * SR)
TAIL = 4 * SR
rng = np.random.default_rng(7)
bus = {k: np.zeros((N + TAIL, 2)) for k in ('drums', 'music', 'fx', 'send')}


def env(n, a=0.002, d=0.2):
    t = np.arange(n) / SR
    return np.minimum(1, t / a) * np.exp(-t / d)


def fade(x, ms=4):
    k = min(len(x), int(SR * ms / 1000))
    x[-k:] *= np.linspace(1, 0, k)
    return x


def put(to, beat, x, gain=1.0, pan=0.0, send=0.0):
    i = round(beat * BEAT * SR)
    if i < 0:
        i += N  # dźwięk sprzed początku należy do końca pętli
    x = fade(np.array(x, dtype=float))
    lr = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * gain * 1.2
    end = min(i + len(x), N + TAIL)
    bus[to][i:end] += lr[:end - i]
    if send:
        bus['send'][i:end] += lr[:end - i] * send


def filt(x, kind, f, order=2):
    return sosfilt(butter(order, f, kind, fs=SR, output='sos'), x)


def noise(sec):
    return rng.standard_normal(int(sec * SR))


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


# ----- Instrumenty -----
def saw(f, sec, bright=6.0, decay=0.15, floor=0.6, det=0.0):
    """Piła złożona z harmonicznych; wyższe gasną szybciej, co brzmi jak zamykający się filtr."""
    t = np.arange(int(sec * SR)) / SR
    out = np.zeros_like(t)
    for c in ([0] if not det else [-det, 0, det]):
        g = f * 2 ** (c / 1200)
        ph = rng.random() * 6.28
        for h in range(1, int(min(44, 11000 / g)) + 1):
            cut = floor + bright * np.exp(-t / decay)
            out += np.sin(2 * np.pi * g * h * t + ph * h) / h * np.exp(-h / (cut * 3))
    return out


def kick(g=1.0):
    t = np.arange(int(0.34 * SR)) / SR
    return g * (np.sin(2 * np.pi * (47 * t + 30 * 0.045 * (1 - np.exp(-t / 0.045)) * 3.4)) * np.exp(-t / 0.13) + 0.25 * np.exp(-t / 0.003) * rng.standard_normal(len(t)))


def clap():
    x = np.zeros(int(0.26 * SR))
    for d in (0, 0.011, 0.021):
        i = int(d * SR)
        x[i:] += rng.standard_normal(len(x) - i) * np.exp(-np.arange(len(x) - i) / SR / (0.009 if d < 0.02 else 0.07))
    return filt(x, 'bandpass', [900, 5200])


def hat(d=0.03):
    return filt(noise(d * 5) * env(int(d * 5 * SR), 0.0005, d), 'highpass', 7500)


def mallet(m, d=0.28):
    f = hz(m)
    t = np.arange(int(d * 5 * SR)) / SR
    return np.sin(2 * np.pi * f * t) * np.exp(-t / d) + 0.45 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t / (d * 0.22)) + 0.12 * np.sin(2 * np.pi * f * 9.2 * t) * np.exp(-t / 0.02)


def bell(f, d=0.9):
    t = np.arange(int(d * 3.5 * SR)) / SR
    return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / (d * k)) for r, a, k in ((1, 1, 1), (2.0, .6, .7), (2.99, .5, .45), (4.2, .35, .3), (5.43, .25, .2), (6.8, .15, .12)))


def whoosh(sec, lo, hi, peak=0.5):
    """Szum z pasmem jadącym od lo do hi; tak brzmi machnięcie i kartka."""
    n = int(sec * SR)
    x = noise(sec)
    k = np.linspace(0, 1, n)
    out = np.zeros(n)
    fs = np.geomspace(lo, hi, 7)
    for i, f in enumerate(fs):
        out += filt(x, 'bandpass', [f * 0.75, min(f * 1.35, 20000)]) * np.exp(-((k * 6 - i) ** 2) / 1.1)
    shape = np.where(k < peak, (k / peak) ** 2, ((1 - k) / (1 - peak)) ** 1.6)
    return out * shape


def page(sec=0.16):
    n = int(sec * SR)
    crackle = np.repeat(rng.random(n // 90 + 1), 90)[:n] ** 2
    return whoosh(sec, 1800, 7000, 0.35) * (0.5 + crackle)


def pop(f0=300, f1=900, d=0.07):
    t = np.arange(int(d * 3 * SR)) / SR
    f = f0 + (f1 - f0) * (1 - np.exp(-t / 0.02))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / d)


def boom(d=0.5):
    t = np.arange(int(d * 3 * SR)) / SR
    return np.sin(2 * np.pi * np.cumsum(38 + 90 * np.exp(-t / 0.05)) / SR) * np.exp(-t / d) + 0.5 * filt(rng.standard_normal(len(t)) * np.exp(-t / 0.07), 'lowpass', 2600)


def crash(d=0.7):
    return filt(noise(d * 3) * env(int(d * 3 * SR), 0.001, d), 'highpass', 4200)


def coin(up=0):
    return np.concatenate([bell(hz(83 + up), 0.05)[:int(0.06 * SR)], bell(hz(88 + up), 0.3)])


# ----- Harmonia: a-moll, F, C, G i powrót, po jednym akordzie na 2 albo 4 uderzenia -----
AM, F, CC, G, DM, GS = [57, 60, 64, 67], [53, 57, 60, 64], [55, 60, 64, 67], [55, 59, 62, 67], [53, 57, 62, 65], [55, 60, 62, 65]
ROOT = {id(AM): 33, id(F): 29, id(CC): 36, id(G): 31, id(DM): 38, id(GS): 31}
CHORDS = [(0, AM), (4, F), (8, G), (12, CC), (16, F), (18, G), (20, AM), (22, F), (24, G), (26, CC), (28, AM), (30, F), (32, CC), (34, G),
          (36, DM), (39, GS), (42, CC), (44, CC), (46, F), (48, AM), (50, F), (52, CC), (54, G), (56, AM)]


def chord_at(b):
    return [c for s, c in CHORDS if s <= b + 1e-6][-1]


kicks = []


def drums(a, b, clap_on=True, hats=True, four=True, g=1.0):
    for q in np.arange(a, b, 0.25):
        pos = round((q % 4) * 4)
        sw = 0.03 if pos % 2 else 0
        if pos % 4 == 0 and (four or pos in (0, 8)) or pos in (11,):
            put('drums', q, kick(), (0.95 if pos % 4 == 0 else 0.5) * g)
            kicks.append(q)
        if clap_on and pos in (4, 12):
            put('drums', q, clap(), 0.62 * g, send=0.25)
        if hats:
            put('drums', q + sw, hat(0.075 if pos % 4 == 2 else 0.022), (0.34 if pos % 4 == 2 else 0.17) * g, pan=0.25 if pos % 2 else -0.1)


def bass(a, b, g=1.0):
    # Oktawy z oddechem na „raz”
    pattern = [(0, 0), (.75, 12), (1, 0), (1.5, 0), (1.75, 12), (2, 0), (2.5, 7), (2.75, 12), (3, 0), (3.5, 10), (3.75, 12)]
    for bar in np.arange(a, b, 4):
        for p, up in pattern:
            q = bar + p
            if q < b:
                f = hz(ROOT[id(chord_at(q))] + up)
                x = 1.25 * saw(f, 0.2, 4.2, 0.08, 0.6) + 0.55 * np.sin(2 * np.pi * f * np.arange(int(0.2 * SR)) / SR)
                put('music', q, x * env(len(x), 0.003, 0.16), 0.40 * g)


def stabs(a, b, g=1.0, spots=(0.5, 1.5, 2.25, 3.5)):
    for bar in np.arange(a, b, 4):
        for p in spots:
            q = bar + p
            if q < b:
                for i, m in enumerate(chord_at(q)):
                    x = saw(hz(m + 12), 0.28, 2.4, 0.07, 0.25, det=9)
                    put('music', q, x * env(len(x), 0.003, 0.1), 0.085 * g, pan=(i - 1.5) * 0.6, send=0.5)


def hold(a, sec, chord, g=1.0, bright=1.8, d=0.9):
    for i, m in enumerate(chord + [chord[0] + 24, chord[2] + 12]):
        x = saw(hz(m + 12 if i < 4 else m), sec, bright, 0.35, 0.35, det=11)
        put('music', a, x * env(len(x), 0.004, d), 0.062 * g, pan=(i - 2.5) * 0.4, send=0.6)


def tune(notes, g=0.2, d=0.2, up=0):
    for q, m in notes:
        put('music', q, mallet(m + up, d), g * 1.55, pan=0.35 * np.sin(q * 3), send=0.45)


# ----- 0–4: przewijanie. Lekki, znudzony rytm; kciuk macha tuż przed każdym uderzeniem -----
SWIPE = 0.42
drums(0, 4, clap_on=False, g=0.85)
bass(0, 4, 0.8)
stabs(0, 4, 0.7)
tune([(0, 76), (.5, 72), (1, 76), (1.5, 72), (2, 79), (2.5, 76), (3, 74), (3.5, 72)], 0.17)
for k in range(5):
    put('fx', k - SWIPE, whoosh(0.3, 500, 5200, 0.35), 0.62, pan=0.2)
    put('fx', k - 0.02, pop(500, 260, 0.03), 0.2)

# ----- 4–8: trening -----
drums(4, 7.5)
bass(4, 7.5)
stabs(4, 7.5)
tune([(4, 77), (4.5, 76), (4.75, 77), (5.5, 81), (6, 84), (6.5, 81), (6.75, 79), (7, 77)], 0.2)
for q in (4, 5, 6, 7):
    put('fx', q + 0.5, filt(bell(410, 0.06), 'highpass', 900), 0.11, pan=-0.4)  # brzęk sztangi
for q in (5, 6):
    put('drums', q, boom(0.22), 0.35)
put('fx', 7.5, whoosh(0.5 * BEAT, 300, 9000, 0.9), 0.75)

# ----- 8–12: CZAS / NA / ZAWODY -----
for q in (8, 9):
    put('drums', q, boom(0.3), 0.75, send=0.2)
    hold(q, 0.5, G, 1.25, 3, 0.16)
    for i in range(4):
        put('drums', q + i / 4, kick() if i == 0 else clap(), 0.8 if i == 0 else 0.34 + 0.08 * i, pan=(i - 1.5) * 0.3)
        put('music', q + i / 4, mallet([67, 71, 74, 79][i] + (0 if q == 8 else 5), 0.1), 0.24, send=0.3)
    kicks.append(q)
put('drums', 10, boom(0.6), 0.95, send=0.3)
put('drums', 10, crash(0.6), 0.28, send=0.3)
hold(10, 1.0, G, 1.4, 3.2, 0.5)
for q in (10, 10.33, 10.66):
    put('fx', q, bell(1180, 0.55), 0.17, pan=0.15, send=0.35)  # gong bokserski
for q in (10.5, 11, 11.25, 11.5, 11.625, 11.75, 11.875):
    put('drums', q, clap(), 0.3 + (q - 10.5) * 0.2, send=0.15)
put('drums', 11, kick(), 0.9)
put('fx', 11, whoosh(BEAT, 400, 8000, 0.96), 0.5)

# ----- 12–18: PRZEWIJASZ → PRZEWRACASZ. Prawie cisza, słychać każdą literę -----
put('drums', 12, kick(), 0.8)
hold(12, 0.5, CC, 0.8, 1.5, 0.15)
for q in np.arange(12, 16, 0.5):
    put('drums', q, hat(0.02), 0.2)
for q in (12.5, 13.5, 14.5, 15.5):
    put('drums', q, filt(clap(), 'highpass', 1800), 0.26, send=0.3)
put('fx', 12.86, whoosh(0.16, 700, 6000, 0.7), 0.5)
put('fx', 13, pop(240, 1500, 0.09), 0.6, send=0.3)
put('fx', 13.06, pop(320, 1900, 0.09), 0.45, pan=0.4, send=0.3)
for i, q in enumerate((14, 14.5, 15)):
    put('music', q, mallet([72, 76, 79][i], 0.35), 0.42, pan=(i - 1) * 0.3, send=0.5)
    put('drums', q, kick(), 0.62)
    put('fx', q - 0.3, whoosh(0.15, 4000, 900, 0.8), 0.22)
tune([(15.25, 84), (15.5, 88)], 0.2)
drums(16, 18)
bass(16, 18)
put('drums', 16, boom(0.5), 0.85, send=0.25)
put('drums', 16, crash(0.5), 0.22)
hold(16, 0.9, F, 1.3, 2.8, 0.35)
for i in range(6):
    put('fx', 17.02 + i * 0.1, page(0.1), 0.5, pan=-0.6 + i * 0.24)

# ----- 18–28: kartka, strona = punkt, licznik -----
put('fx', 18.05, page(0.62), 1.0, pan=0.1, send=0.2)
put('fx', 18.1, whoosh(0.66, 300, 4200, 0.6), 0.7)
hold(18, 0.8, G, 0.8, 1.4, 0.5)
for q in (18, 19):
    put('drums', q, kick(), 0.8)
    kicks.append(q)
for q in np.arange(18.5, 20, 0.5):
    put('drums', q, hat(0.05), 0.25)
drums(20, 25.5)
bass(20, 25.75)
stabs(20, 24, 0.9)
for q in (20, 21):
    put('drums', q, boom(0.3), 0.55)
    hold(q, 0.4, chord_at(q), 1.0, 2.6, 0.16)
flips = [20 + i / 2 for i in range(4)] + [22 + i / 4 for i in range(8)] + [24 + i / 9 for i in range(16)]
scale = [69, 72, 74, 76, 79, 81, 84, 86, 88, 91, 93]
for i, q in enumerate(flips):
    put('fx', q, page(0.09 if q > 22 else 0.15), 0.42, pan=-0.3 + 0.6 * (i % 2))
    m = scale[min(len(scale) - 1, i * 11 // 28)] + (12 if i % 3 == 2 else 0)
    put('music', q + 0.02, mallet(m, 0.12), 0.17 + 0.004 * i, pan=0.35 * (-1) ** i, send=0.35)
for i, q in enumerate(np.arange(24, 25.75, 0.125)):
    put('drums', q, clap(), 0.07 + 0.022 * i)
put('fx', 24.4, whoosh(1.35 * BEAT, 300, 9000, 0.97), 0.7)
put('drums', 26, boom(0.7), 1.0, send=0.3)
put('drums', 26, crash(0.8), 0.32, send=0.3)
hold(26, 1.3, CC, 1.6, 3.2, 0.55)
put('fx', 26.02, coin(), 0.3, send=0.4)
put('fx', 26.25, coin(4), 0.2, pan=0.4, send=0.4)
tune([(26.5, 84), (26.75, 79), (27, 84), (27.25, 88)], 0.22)
put('drums', 27, kick(), 0.8)
for q in (27.5, 27.625, 27.75, 27.875):
    put('drums', q, clap(), 0.2 + (q - 27.5) * 0.8)
put('fx', 27.5, whoosh(0.3, 400, 3500, 0.7), 0.5)

# ----- 28–36: wyścig -----
drums(28, 36)
bass(28, 36)
stabs(28, 36, 1.1)
put('drums', 28, crash(0.7), 0.25, send=0.2)
for i in range(5):
    put('fx', 28.08 + i * 0.25, whoosh(0.16, 900, 5000, 0.5), 0.3, pan=(-1) ** i * 0.7)
tune([(28, 76), (28.75, 76), (29, 79), (29.5, 81), (30, 84), (30.75, 81), (31, 79), (31.5, 76), (32, 79), (32.5, 84), (32.75, 86), (33, 88), (33.75, 86), (34, 83), (34.5, 86), (34.75, 83), (35, 79), (35.5, 83)], 0.24)
for q in (30, 32):
    put('fx', q - 0.6, whoosh(0.27, 500, 4500, 0.9), 0.4)
    put('drums', q, boom(0.28), 0.6)
    put('fx', q + 0.03, coin(0 if q == 30 else 3), 0.3, send=0.35)
put('fx', 32.4, filt(noise(1.6) * env(int(1.6 * SR), 0.12, 0.5), 'bandpass', [700, 3800]), 0.16, send=0.4)  # trybuny
hold(33, 0.5, CC, 0.9, 2.8, 0.2)

# ----- 36–39: Zosia wyprzedza, płyta staje -----
t = np.arange(int(0.75 * SR)) / SR
stop = sum(np.sin(2 * np.pi * np.cumsum(hz(m) * np.exp(-t * 2.6)) / SR * h) / h for m in (48, 60, 64) for h in (1, 2, 3)) * (1 - t / 0.75) ** 1.2
put('music', 36.02, stop, 0.17)
put('drums', 36, boom(0.6), 0.9, send=0.3)
put('fx', 36.35, bell(hz(88), 0.25), 0.2, send=0.4)   # powiadomienie
put('fx', 36.6, bell(hz(84), 0.45), 0.2, send=0.4)
for q, m in ((37, 53), (37.5, 52), (38, 50)):  # „o nie”
    x = saw(hz(m), 0.3 if m > 50 else 0.62, 1.6, 0.2, 0.9, det=14)
    put('music', q, x * np.minimum(1, np.arange(len(x)) / 900) * np.linspace(1, 0.3, len(x)), 0.13, send=0.4)
for q in np.arange(37, 39, 0.5):
    put('drums', q, hat(0.015), 0.14)

# ----- 39–42: noc, jeszcze jeden rozdział -----
tune([(39, 79), (39.25, 84), (39.5, 86), (39.75, 91), (40, 79), (40.25, 84), (40.5, 86), (40.75, 91), (41, 81), (41.25, 86), (41.5, 88), (41.75, 93)], 0.17, 0.4)
hold(39, 1.3, GS, 0.75, 0.7, 1.4)
for q in np.arange(39, 42, 0.5):
    put('fx', q, pop(1900 if q % 1 == 0 else 1400, 1700, 0.012), 0.16, pan=0.3)  # zegar
for i in range(4):
    put('fx', 39.5 + i * 0.62, page(0.17), 0.55, pan=-0.2)
for q in (39, 40, 41):
    put('drums', q, kick(), 0.45 + (q - 39) * 0.12)
for i, q in enumerate(np.arange(41, 42, 0.125)):
    put('drums', q, clap(), 0.06 + 0.045 * i)
put('fx', 40.6, whoosh(1.4 * BEAT, 250, 9500, 0.98), 0.85)

# ----- 42–48: Chłopi, pierwsze miejsce, podium -----
put('drums', 42, boom(0.8), 1.05, send=0.3)
put('drums', 42, crash(0.8), 0.3, send=0.3)
put('fx', 42.03, coin(5), 0.32, send=0.4)
hold(42, 0.7, F, 1.4, 3, 0.3)
hold(42.5, 1.1, G, 1.5, 3, 0.4)
drums(42.5, 43.5)
bass(42, 43.5)
tune([(42.5, 86), (42.75, 88), (43, 91), (43.25, 95)], 0.26)
put('fx', 43.4, whoosh(0.6 * BEAT, 250, 6000, 0.9), 0.7)
drums(44, 48, g=1.05)
bass(44, 48, 1.1)
stabs(44, 48, 1.2)
put('drums', 44, boom(0.5), 0.9)
put('drums', 44, crash(0.9), 0.32, send=0.3)
# Fanfary
for q, sec, c in ((44, .32, CC), (44.5, .15, CC), (44.75, .15, CC), (45, .9, CC), (46, .32, F), (46.5, .15, G), (46.75, .15, G), (47, .6, G)):
    hold(q, sec + 0.15, c, 1.35, 3.4, max(0.12, sec * 0.6))
tune([(44, 84), (44.5, 84), (44.75, 84), (45, 88), (45.5, 91), (46, 89), (46.5, 91), (46.75, 91), (47, 95)], 0.26)
put('drums', 45, boom(0.3), 0.7)
cheer = filt(noise(4 * BEAT + 0.6), 'bandpass', [600, 4200]) * np.interp(np.linspace(0, 1, int((4 * BEAT + 0.6) * SR)), [0, 0.15, 0.8, 1], [0, 1, 0.7, 0])
put('fx', 44, cheer, 0.13, send=0.5)
for q in rng.uniform(44.3, 47.6, 70):
    put('fx', q, clap(), 0.06, pan=rng.uniform(-0.9, 0.9), send=0.2)
put('fx', 47.35, whoosh(0.65 * BEAT, 400, 7500, 0.85), 0.6)

# ----- 48–56: finał i powrót na początek -----
put('fx', 48.05, whoosh(0.55, 3500, 500, 0.4), 0.45)
put('drums', 48, boom(0.4), 0.7)
drums(48, 55.5, g=0.95)
bass(48, 56, 0.95)
stabs(48, 56, 1.0)
tune([(49, 76), (49.25, 79), (49.5, 84), (50, 84), (50.5, 81), (51, 79), (52, 76), (52.5, 79), (53, 84), (53.5, 79), (54, 74), (54.5, 79), (55, 83), (55.5, 79)], 0.2)
for q, m in ((49.5, 72), (50, 76), (50.5, 79)):
    put('fx', q, bell(hz(m + 12), 0.5), 0.09, send=0.5)
    put('drums', q, boom(0.18), 0.35)
put('fx', 53.5, pop(350, 1000, 0.06), 0.4)

# ----- Miks -----
duck = np.ones(N + TAIL)
for q in kicks:
    i = round(q * BEAT * SR)
    n = int(0.2 * SR)
    duck[i:i + n] = np.minimum(duck[i:i + n], 0.42 + 0.58 * np.linspace(0, 1, n) ** 0.8)
bus['music'] *= duck[:, None]
ir = rng.standard_normal((int(1.1 * SR), 2)) * np.exp(-np.arange(int(1.1 * SR)) / SR / 0.24)[:, None]
ir = np.stack([filt(ir[:, c], 'bandpass', [350, 6500]) for c in (0, 1)], 1)
ir /= np.sqrt((ir ** 2).sum(0))
wet = np.stack([fftconvolve(bus['send'][:, c], ir[:, c])[:N + TAIL] for c in (0, 1)], 1)
mix = bus['drums'] * 0.8 + bus['music'] * 1.25 + bus['fx'] * 0.95 + wet * 0.38
mix[:TAIL] += mix[N:N + TAIL]  # ogon wraca na początek, więc pętla nie ma szwu
mix = mix[:N]
mix = np.stack([filt(np.concatenate([mix[:, c]] * 2), 'highpass', 32)[N:] for c in (0, 1)], 1)
# Głośnik telefonu nie gra basu: dół ciszej, góra jaśniej
mix = np.stack([mix[:, c] - 0.42 * filt(mix[:, c], 'lowpass', 110, 1) + 0.55 * filt(mix[:, c], 'highpass', 2600, 1) for c in (0, 1)], 1)
meter = pyloudnorm.Meter(SR)
drive = 10 ** ((-12.5 - meter.integrated_loudness(mix)) / 20)
mix = np.tanh(mix * drive * 1.05) / 1.05
mix *= 10 ** ((-14 - meter.integrated_loudness(mix)) / 20)
peak = max(np.abs(resample_poly(mix[:, c], 4, 1)).max() for c in (0, 1))
if peak > 0.89:
    mix *= 0.89 / peak
print(f'{N / SR:.3f} s, {meter.integrated_loudness(mix):.1f} LUFS, szczyt {20 * np.log10(min(peak, 0.89)):.1f} dBTP')
wavfile.write(sys.argv[1], SR, (mix * 32767).astype(np.int16))
