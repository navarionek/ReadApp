"""Muzyka i dźwięki reklamy, w całości policzone tutaj (bez sampli i bez licencji). Wynik: dzwiek.wav obok obrazu.
Czasy są te same co w film.js: 120 uderzeń na minutę, 26 s, koniec przechodzi w początek."""
import os
import sys
import wave

import numpy as np

SR = 48000
LEN = 26.0
N = int(SR * LEN)
rnd = np.random.default_rng(7)
TAU = 2 * np.pi

bus = {name: np.zeros((N + SR * 6, 2)) for name in ('drums', 'music', 'night', 'fx')}


def T(d):
    return np.arange(int(d * SR)) / SR


def hz(midi):
    return 440 * 2 ** ((midi - 69) / 12)


def put(name, at, sig, gain=1.0, pan=0.0):
    i = int(round(at * SR))
    if i < 0:
        sig, i = sig[-i:], 0
    a = (pan + 1) * np.pi / 4
    bus[name][i:i + len(sig)] += np.outer(sig * gain, [np.cos(a) * 1.414, np.sin(a) * 1.414])


def filt(sig, low=None, high=None, order=2):
    """Łagodny filtr w dziedzinie częstotliwości."""
    n = len(sig)
    f = np.fft.rfftfreq(n * 2, 1 / SR)
    g = np.ones_like(f)
    if high:
        g /= np.sqrt(1 + (f / high) ** (2 * order))
    if low:
        g *= 1 / np.sqrt(1 + (low / np.maximum(f, 1e-3)) ** (2 * order))
    return np.fft.irfft(np.fft.rfft(sig, n * 2) * g)[:n]


def noise(d):
    return rnd.standard_normal(int(d * SR))


def env(t, a=0.003, d=0.2):
    return np.minimum(1, t / a) * np.exp(-t / d)


def fade(sig, ms=4):
    k = min(len(sig) // 2, int(SR * ms / 1000))
    sig = sig.copy()
    sig[-k:] *= np.linspace(1, 0, k)
    return sig


# ---------- instrumenty ----------
def kick(power=1.0):
    t = T(0.42)
    ph = TAU * (48 * t + 110 * 0.035 * (1 - np.exp(-t / 0.035)))
    return fade(np.tanh(1.7 * np.sin(ph) * np.exp(-t / 0.15)) * power + filt(noise(0.42), 2500, 9000) * np.exp(-t / 0.004) * 0.25)


def clap():
    t = T(0.26)
    e = sum(np.where(t >= o, np.exp(-np.maximum(0, t - o) / (0.008 if o < 0.02 else 0.07)), 0) for o in (0, 0.011, 0.021))
    return fade(filt(noise(0.26), 900, 5200) * e * 0.5)


def hat(d=0.035):
    t = T(0.2)
    return fade(filt(noise(0.2), 7500, 15000) * env(t, 0.001, d) * 0.45)


def rim():
    t = T(0.08)
    return fade((np.sin(TAU * 1750 * t) + 0.6 * np.sin(TAU * 2540 * t)) * np.exp(-t / 0.011))


def bass(midi, d=0.22):
    t = T(d + 0.08)
    f = hz(midi)
    s = np.sin(TAU * f * t) + 0.5 * np.sin(TAU * 2 * f * t) * np.exp(-t / 0.12) + 0.28 * np.sin(TAU * 3 * f * t) * np.exp(-t / 0.06)
    return np.tanh(1.5 * s) * np.minimum(1, t / 0.004) * np.where(t < d, 1, np.exp(-(t - d) / 0.02)) * np.exp(-t / 0.55)


def rhodes(midi, d=0.5, bright=1.0):
    t = T(d * 2.2 + 0.2)
    f = hz(midi)
    mod = np.sin(TAU * f * t) * 1.3 * bright * np.exp(-t / 0.25) + 0.35 * bright * np.sin(TAU * 7 * f * t) * np.exp(-t / 0.05)
    return fade(np.sin(TAU * f * t + mod) * env(t, 0.004, d))


def marimba(midi, d=0.16):
    t = T(0.7)
    f = hz(midi)
    return fade((np.sin(TAU * f * t) + 0.32 * np.sin(TAU * 3.93 * f * t) * np.exp(-t / 0.03) + 0.12 * np.sin(TAU * 9.2 * f * t) * np.exp(-t / 0.012)) * env(t, 0.0015, d))


def bell(midi, d=0.5):
    t = T(1.6)
    f = hz(midi)
    return fade(sum(a * np.sin(TAU * f * r * t) * np.exp(-t / (d * k)) for r, a, k in ((1, 1, 1), (2, 0.5, 0.7), (3.01, 0.28, 0.45), (5.4, 0.12, 0.2))))


def brass(midi, d=0.5):
    t = T(d + 0.15)
    f = hz(midi) * (1 + 0.004 * np.sin(TAU * 5.5 * t) * np.minimum(1, t / 0.3))
    ph = np.cumsum(TAU * f / SR)
    swell = np.minimum(1, t / 0.035)
    s = sum(np.sin(k * ph) / k * np.exp(-(k - 1) * 0.12 * (2 - swell)) for k in range(1, 12))
    return s * swell * np.where(t < d, 1, np.exp(-(t - d) / 0.05)) * 0.7


# ---------- efekty ----------
def whoosh(d=0.3, lo=400, hi=5000, peak=0.35):
    """Szum przesuwający się po częstotliwościach: mieszanka kilku pasm z przesuniętą obwiednią."""
    t = T(d)
    x = t / d
    n = noise(d)
    out = np.zeros_like(t)
    for i, c in enumerate(np.geomspace(lo, hi, 6)):
        center = peak * (0.35 + 1.3 * i / 5)
        out += filt(n, c * 0.7, c * 1.4) * np.exp(-((x - center) / 0.22) ** 2)
    return fade(out * np.sin(np.pi * x) ** 0.7)


def paper(d=0.5, hard=1.0):
    """Przewracana kartka: szelest z drobnymi trzaskami i klapnięcie na końcu."""
    t = T(d)
    x = t / d
    crackle = np.repeat(np.abs(rnd.standard_normal(int(d * 190) + 2)) ** 1.7, SR // 190)[:len(t)]
    crackle = filt(np.pad(crackle, (0, len(t) - len(crackle))), None, 140, 1)
    s = filt(noise(d), 1600, 8500) * crackle * np.sin(np.pi * x) ** 1.3 * 0.9
    s += filt(noise(d), 350, 2200) * np.exp(-((x - 0.72) / 0.13) ** 2) * 0.55 * hard
    return fade(s)


def flip():
    t = T(0.07)
    return fade(filt(noise(0.07), 1800 + rnd.random() * 1500, 9000) * np.sin(np.pi * t / 0.07) ** 2)


def thud(size=1.0):
    t = T(0.5 + 0.5 * size)
    f0 = 88 / (0.7 + 0.5 * size)
    s = np.sin(TAU * (f0 * t + 60 * 0.03 * (1 - np.exp(-t / 0.03)))) * np.exp(-t / (0.09 + 0.13 * size))
    s += filt(noise(len(t) / SR), 180, 1500) * np.exp(-t / 0.028) * 0.9
    s += filt(noise(len(t) / SR), 2500, 8000) * np.exp(-t / 0.008) * 0.35
    return fade(np.tanh(1.5 * s))


def fall(d, a, b):
    t = T(d)
    ph = np.cumsum(TAU * (a * (b / a) ** (t / d)) / SR)
    return fade((np.sin(ph) + 0.2 * np.sin(2 * ph)) * np.sin(np.pi * np.minimum(1, t / d * 0.75 + 0.1)) ** 0.8 * (t / d) ** 0.6, 15)


def bloop(a, b, d=0.09):
    t = T(d)
    ph = np.cumsum(TAU * (a + (b - a) * t / d) / SR)
    return fade(np.sin(ph) * np.sin(np.pi * np.minimum(1, t / d + 0.12)) ** 0.8)


# ---------- harmonia ----------
CH = {'Dm9': (38, [60, 64, 65, 69]), 'G13': (43, [59, 64, 65, 69]), 'C6': (36, [59, 62, 64, 67]), 'A7': (45, [61, 65, 67, 70])}


def groove(start, end, chords, lead=None, hats=True, quiet=()):
    """Takt = 2 s. Synkopowany bas, akordy na „i”, klaśnięcie na 2 i 4."""
    bars = int(np.ceil((end - start) / 2))
    for b in range(bars):
        root, notes = CH[chords[b % len(chords)]]
        t0 = start + b * 2

        def ok(x):
            return t0 + x < end - 0.01 and not any(a <= t0 + x < z for a, z in quiet)
        for x in (0, 0.75, 1.0, 1.75) if b % 2 else (0, 0.5, 1.0, 1.5):
            if ok(x):
                put('drums', t0 + x, kick(), 0.7)
        for x in (0.5, 1.5):
            if ok(x):
                put('drums', t0 + x, clap(), 0.62)
        if hats:
            for k in range(16):
                x = k * 0.125 + (0.018 if k % 2 else 0)
                if ok(x):
                    put('drums', t0 + x, hat(0.09 if k % 4 == 2 else 0.022), 0.34 if k % 4 == 2 else 0.17 + 0.05 * rnd.random(), 0.25)
        for x, n, d in ((0, 0, 0.2), (0.375, 0, 0.1), (0.5, 12, 0.11), (0.75, 7, 0.16), (1.0, 0, 0.18), (1.375, 10, 0.1), (1.5, 12, 0.13), (1.75, 7, 0.1), (1.875, 5, 0.08)):
            if ok(x):
                put('music', t0 + x, bass(root + n, d), 0.28)
        for x, d in ((0.25, 0.16), (0.625, 0.1), (1.25, 0.2), (1.625, 0.1)):
            if ok(x):
                for i, m in enumerate(notes):
                    put('music', t0 + x + i * 0.003, rhodes(m, d), 0.125, (i - 1.5) * 0.35)
        for x, m in (lead or {}).get(b, ()):
            if ok(x):
                put('music', t0 + x, marimba(m), 0.24, -0.2)
                put('music', t0 + x + 0.19, marimba(m), 0.06, 0.6)


# 0–3: feed. Lekko, prawie nic, żeby urwało się z hukiem
for b, chord in ((0, 'Dm9'), (1, 'G13')):
    root, notes = CH[chord]
    for x in np.arange(0, 2, 0.25):
        t = b * 2 + x
        if t < 2.95:
            put('drums', t, rim(), 0.09 if x % 0.5 else 0.15, 0.3)
            put('drums', t + 0.125, hat(0.018), 0.16, -0.3)
    for x, n in ((0, 0), (0.375, 7), (0.75, 12), (1.0, 0), (1.375, 7), (1.75, 10)):
        if b * 2 + x < 2.9:
            put('music', b * 2 + x, bass(root + n, 0.12), 0.27)
    for x in (0.25, 0.625, 1.25, 1.625):
        if b * 2 + x < 2.9:
            for i, m in enumerate(notes):
                put('music', b * 2 + x, rhodes(m, 0.1), 0.06, (i - 1.5) * 0.35)
for k in range(4):
    put('drums', k * 0.5, kick(), 0.55)
for at, m in ((0.02, 81), (0.14, 84), (0.9, 79), (1.02, 76), (1.64, 81), (1.76, 88)):
    put('music', at, marimba(m), 0.2, 0.2)
for at in (0.72, 1.47):
    put('fx', at, whoosh(0.3), 0.34, 0.2)
at, step = 2.2, 0.16
while at < 2.96:  # bez opamiętania
    put('fx', at, whoosh(0.16, 600, 6000), 0.22 + (at - 2.2) * 0.2, rnd.uniform(-0.5, 0.5))
    put('drums', at, kick(), 0.5)
    put('music', at, marimba(74 + int((at - 2.2) * 24)), 0.18)
    step = max(0.055, step * 0.86)
    at += step
put('fx', 2.2, filt(noise(0.8), 900, 7000) * (T(0.8) / 0.8) ** 2.4, 0.3)

# 3–6: hamowanie i cisza, potem litery
t = T(0.55)
put('fx', 3.0, np.sin(np.cumsum(TAU * 420 * np.exp(-t / 0.16) / SR)) * np.exp(-t / 0.2), 0.3)
put('fx', 3.0, thud(1.3), 0.75)
for k, x in enumerate((3.25, 3.5, 3.75)):
    put('fx', x, rim(), 0.10 + k * 0.03, -0.2 if k % 2 else 0.2)
put('fx', 4.0, bloop(520, 260, 0.14), 0.3, 0.2)
put('fx', 4.07, bloop(470, 190, 0.18), 0.3, 0.3)
for k, x in enumerate((4.19, 4.275, 4.36)):  # R, A, C
    put('fx', x, thud(0.35), 0.62, -0.1 + k * 0.1)
    put('music', x, brass([62, 65, 69][k], 0.1), 0.16)
for k in range(7):
    put('fx', 4.40 + k * 0.03, rim(), 0.16, -0.5 + k / 6)
put('music', 4.5, marimba(74, 0.3), 0.2)
put('fx', 4.64, bloop(300, 760), 0.34, -0.3)
put('fx', 5.02, bloop(360, 980), 0.36, 0.1)
for k, m in enumerate((62, 65, 69, 72)):
    put('music', 5.5 + k * 0.125, marimba(m, 0.2), 0.15 + k * 0.03, -0.3 + k * 0.2)
for x in (5.25, 5.5, 5.625, 5.75, 5.8125, 5.875, 5.9375):
    put('drums', x, clap(), 0.16 + (x - 5.25) * 0.4)

# przewrócone kadry
for at in (5.5, 14.25, 18.0, 21.0):
    put('fx', at - 0.02, paper(0.68), 0.68, 0.3)
    put('fx', at + 0.05, whoosh(0.6, 250, 2600, 0.5), 0.3, -0.3)

# 6–14,25: główny motyw; przy „Chłopach” wszystko milknie na pół taktu
TUNE = {0: [(0, 74), (0.25, 77), (0.5, 81), (1.0, 79), (1.375, 77), (1.5, 76)], 1: [(0, 74), (0.375, 71), (0.5, 74), (1.0, 77), (1.5, 76)],
        2: [(0, 79), (0.25, 76), (0.5, 72), (1.0, 76), (1.25, 79), (1.5, 83)], 3: [(0, 82), (0.25, 79), (0.5, 76), (0.75, 73), (1.0, 76), (1.5, 79)]}
groove(6.0, 14.2, ['Dm9', 'G13', 'C6', 'A7'], {2: TUNE[2]}, quiet=((8.52, 9.48), (11.5, 12.74)))
put('fx', 5.9, thud(0.6), 0.45)
for k in range(6):
    put('fx', 5.95 + k * 0.02, rim(), 0.10)
    put('fx', 6.62 + k * 0.02, rim(), 0.10)

# kartki: te same odstępy co FLIP w film.js
at, gap, k = 6.32, 0.42, 0
SCALE = [62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84, 86, 88, 89, 91, 93, 95, 96]
while at < 8.28:
    put('fx', at + gap * 0.3, flip(), 0.4, rnd.uniform(-0.4, 0.4))
    put('music', at + gap * 0.3, marimba(SCALE[min(k // 1, len(SCALE) - 1)] + 0, 0.09), 0.13, 0.3)
    gap = max(0.045, gap * 0.78)
    at += gap
    k += 1
for x in np.arange(8.28, 8.5, 0.045):
    put('fx', x, flip(), 0.36)
put('fx', 8.74, thud(0.8), 0.8)
put('fx', 8.76, bell(86, 0.2), 0.14)
put('fx', 9.02, fall(0.46, 1500, 420), 0.13)
put('fx', 9.5, thud(0.9), 0.85)
for x, size in ((10.5, 0.7), (11.0, 0.25)):
    put('fx', x, thud(size), 0.6 if size > 0.5 else 0.45, -0.5)
put('fx', 11.02, bell(93, 0.12), 0.09, -0.5)
for k in range(10):
    put('fx', 9.86 + k * 0.022, rim(), 0.07, -0.4 + k * 0.08)
put('fx', 9.78, bell(88, 0.2), 0.08)

# „Chłopi” lecą
put('fx', 11.3, fall(0.7, 1300, 240), 0.22, 0.4)
put('fx', 12.0, thud(2.6), 1.25, 0.15)
put('fx', 12.0, filt(noise(1.1), 40, 420) * np.exp(-T(1.1) / 0.26), 0.9)
for k in range(9):
    put('fx', 12.03 + k * 0.03, rim(), 0.13 * (1 - k / 10), rnd.uniform(-0.8, 0.8))
put('fx', 12.28, whoosh(0.42, 500, 3000, 0.5), 0.16, 0.2)
for m, x in ((84, 12.56), (88, 12.68)):  # powiadomienie
    put('fx', x, bell(m, 0.45), 0.32)
for m, x in ((64, 12.75), (63, 13.0), (62, 13.25), (61, 13.5)):  # „ua ua ua”
    put('music', x, filt(brass(m, 0.2 if x < 13.5 else 0.55), None, 1500), 0.17, -0.1)

# 14,5–18: noc
for x in np.arange(14.5, 17.5, 0.5):
    put('night', x, rim() * 0.9, 0.16 if (x * 2) % 2 else 0.11, 0.4)
for start, chord in ((14.75, [50, 57, 60, 64, 65]), (15.75, [43, 53, 59, 64, 69]), (16.75, [48, 55, 59, 62, 67])):
    for i, m in enumerate(chord):
        put('night', start + i * 0.03, rhodes(m, 0.9, 0.45), 0.13, (i - 2) * 0.3)
for at, m in ((14.95, 76), (15.2, 74), (15.45, 72), (15.95, 74), (16.2, 71), (16.5, 69), (16.95, 67), (17.3, 64)):
    put('night', at, rhodes(m, 0.35, 0.4), 0.12, 0.25)
t = T(3.3)  # świerszcze
put('night', 14.4, np.sin(TAU * 4300 * t) * np.maximum(0, np.sin(TAU * 21 * t)) ** 2 * (np.sin(TAU * 1.25 * t) > 0.1) * 0.02, 1, -0.7)
for idx, (a, z, beat) in enumerate(((14.75, 15.7, 0.5), (15.75, 16.7, 0.42), (16.75, 17.0, 1))):
    for x in np.arange(a, z, beat):
        put('night', x, flip(), 0.35)
for k in range(5):  # przewijające się cyfry zegara
    for a in (15.75, 16.75):
        put('night', a - 0.06 + k * 0.05, rim(), 0.10)
put('night', 17.1, filt(noise(0.45), 180, 700) * np.sin(np.pi * T(0.45) / 0.45) ** 2, 0.35)  # chrapnięcie
put('fx', 17.58, bloop(420, 1250, 0.11), 0.28)
for x in (17.625, 17.75, 17.8125, 17.875, 17.9375):
    put('drums', x, clap(), 0.14 + (x - 17.6) * 0.6)

# 18–26: powrót, teraz z melodią
groove(18.0, 25.4, ['Dm9', 'G13', 'C6', 'A7'], TUNE, quiet=((18.5, 18.74),))
put('fx', 18.42, fall(0.33, 1500, 500), 0.14)
put('fx', 18.75, thud(1.1), 0.95)
put('fx', 18.98, whoosh(0.42, 500, 3500, 0.5), 0.18)
for k, (x, notes) in enumerate(((19.4, [65, 69, 74]), (19.625, [65, 71, 74]), (19.75, [67, 71, 77, 79]))):  # fanfara
    for m in notes:
        put('music', x, brass(m, 0.14 if k < 2 else 0.6), 0.12, (m - 71) * 0.06)
put('fx', 19.4, filt(noise(0.35), 700, 6000) * np.exp(-T(0.35) / 0.05), 0.5)
for k in range(14):
    put('fx', 19.45 + k * 0.045, bell(86 + [0, 2, 5, 7, 9, 12, 14][k % 7] + 5 * (k // 7), 0.16), 0.055, np.sin(k) * 0.7)
for k, m in enumerate((72, 74, 76, 79, 81, 84, 86, 88)):  # C Z Y T A N K O
    put('fx', 21.46 + k * 0.05, marimba(m, 0.22), 0.3, -0.6 + k * 0.17)
    put('fx', 22.1 + k * 0.0786, bell(m + 12, 0.1), 0.045, -0.6 + k * 0.17)
put('fx', 22.03, bloop(300, 700), 0.2)
put('fx', 22.52, bloop(380, 1000), 0.3)
put('fx', 24.02, bloop(260, 820, 0.1), 0.4)
for k in range(8):  # kot mówi
    put('fx', 24.08 + k * 0.11, filt(bloop(310 + 90 * (k * 5 % 3), 420 + 70 * (k * 7 % 4), 0.075), 250, 1700), 0.22)
put('fx', 25.39, whoosh(0.32), 0.36, 0.2)
put('drums', 25.5, kick(), 0.5)


# ---------- miks ----------
def reverb(x, d, high, pre=0.012):
    n = int(d * SR)
    t = np.arange(n) / SR
    out = np.zeros_like(x)
    for ch in range(2):
        ir = filt(rnd.standard_normal(n) * np.exp(-t / (d / 5)), 250, high)
        ir /= np.sqrt(np.sum(ir ** 2))
        size = 1 << int(np.ceil(np.log2(len(x) + n)))
        wet = np.fft.irfft(np.fft.rfft(x[:, ch], size) * np.fft.rfft(ir, size))[:len(x)]
        s = int(pre * SR)
        out[s:, ch] = wet[:len(x) - s]
    return out


# Stopa przygasza akordy, więc całość „pompuje”
duck = np.ones(len(bus['music']))
level = np.abs(bus['drums']).max(axis=1)
pulse = np.maximum.reduceat(level, np.arange(0, len(level), 480))
g = 1.0
curve = []
for p in pulse:
    target = 1 - min(0.4, p * 0.42)
    g = target if target < g else g + (target - g) * 0.07
    curve.append(g)
duck = np.interp(np.arange(len(level)), np.arange(len(curve)) * 480, curve)[:, None]

mix = bus['drums'] * 0.95 + bus['music'] * duck * 1.15 + bus['night'] * 0.95 + bus['fx'] * 0.9
mix += reverb(bus['music'] * 0.5 + bus['fx'] * 0.35 + bus['drums'] * 0.06, 1.1, 5000) * 0.2
mix += reverb(bus['night'], 2.4, 3200) * 0.55
tail = mix[N:N + SR * 2].copy()
mix = mix[:N]
mix[:len(tail)] += tail  # ogon wraca na początek: pętla bez szwu
mix -= mix.mean(axis=0)
mix = np.tanh(mix / np.percentile(np.abs(mix), 99.7) * 0.85) * 0.9
out = os.path.join(os.environ.get('KATALOG') or os.path.join(os.path.dirname(os.path.abspath(__file__)), 'wynik'), 'dzwiek.wav')
with wave.open(out, 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((np.clip(mix, -1, 1) * 32767).astype('<i2').tobytes())
if '-v' in sys.argv:
    for s in np.arange(0, LEN, 1):
        part = mix[int(s * SR):int((s + 1) * SR)]
        print(f'{s:4.0f} s  {20 * np.log10(np.sqrt((part ** 2).mean()) + 1e-9):6.1f} dB')
