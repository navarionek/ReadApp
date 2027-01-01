# Instrumenty i dźwięki z czystej syntezy, wspólne dla obu reklam.
import numpy as np
from scipy.signal import butter, sosfilt

SR = 48000
rng = np.random.default_rng(7)


def env(n, a=0.002, d=0.2):
    t = np.arange(n) / SR
    return np.minimum(1, t / a) * np.exp(-t / d)


def fade(x, ms=4):
    k = min(len(x), int(SR * ms / 1000))
    x[-k:] *= np.linspace(1, 0, k)
    return x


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
