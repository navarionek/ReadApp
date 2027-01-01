/* ----------------- Reklama: klocki (czas, litery, cząsteczki) ----------------- */
// Cały film to funkcja czasu: seek(t) rysuje klatkę od zera, bez stanu. Dzięki temu render klatka po klatce
// (render.cjs) i podgląd na żywo (index.html) pokazują dokładnie to samo.
export const W = 1080;
export const H = 1920;
export const INK = '#15110e';
export const PAPER = '#fff6e4';
export const GOLD = '#ffc93c';
export const TAU = Math.PI * 2;

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const ease = {
  in: x => x ** 3,
  in2: x => x * x,
  out: x => 1 - (1 - x) ** 3,
  expo: x => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)),
  inOut: x => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2),
  sine: x => 0.5 - 0.5 * Math.cos(Math.PI * x),
  back: x => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2,
};
// Sprężyna: 0 przed startem, potem dobija do 1 z odbiciem (f = drgania na sekundę, z = tłumienie)
export function spring(x, f = 3, z = 0.35) {
  if (x <= 0) return 0;
  const w = TAU * f;
  const d = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * x) * (Math.cos(d * x) + ((z * w) / d) * Math.sin(d * x));
}
// Zanikające drganie po uderzeniu
export const ring = (x, f = 5, k = 7) => (x <= 0 ? 0 : Math.exp(-k * x) * Math.sin(TAU * f * x));

export function rng(seed) {
  let a = seed * 7919 + 13;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function el(cls = '', html = '', parent = null, tag = 'div') {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (html) node.innerHTML = html;
  parent?.append(node);
  return node;
}
export const svg = (markup, parent, cls = 'full', box = `0 0 ${W} ${H}`) => el(cls, `<svg viewBox="${box}" xmlns="http://www.w3.org/2000/svg">${markup}</svg>`, parent).firstChild;
export const show = (node, on) => { const v = on ? '' : 'none'; if (node.style.display !== v) node.style.display = v; };

// Promienie jak w apce, ale jako kliny SVG (gładkie krawędzie)
export function rays(parent, color, cx, cy, n = 16) {
  const R = 2600;
  const step = TAU / n;
  const wedges = Array.from({ length: n }, (_, i) => {
    const a = i * step;
    const b = a + step / 2;
    return `M0 0L${(R * Math.cos(a)).toFixed(1)} ${(R * Math.sin(a)).toFixed(1)}L${(R * Math.cos(b)).toFixed(1)} ${(R * Math.sin(b)).toFixed(1)}z`;
  }).join('');
  const root = svg(`<g transform="translate(${cx} ${cy})"><path d="${wedges}" fill="${color}"/></g>`, parent);
  const path = root.querySelector('path');
  return deg => path.setAttribute('transform', `rotate(${deg.toFixed(3)})`);
}

/* ----- Gumowe litery (Anybody, oś szerokości 50–150%) ----- */
// Szerokości liter mierzymy raz dla kilku ustawień osi, a potem każda klatka sama układa linię: litera może się
// rozepchnąć, a reszta ścieśnia się tak, żeby całość dalej miała zadaną szerokość.
const STEPS = Array.from({ length: 11 }, (_, i) => 50 + i * 10);
const wghtFor = w => 720 + 180 * Math.min(1, (w - 50) / 45);  // węższe = odrobinę cieńsze, bo inaczej zlewają się w plamę
const adv = new Map();
export let CAP = 0.7;

export function measure(chars) {
  const box = el('ml', '', document.body);
  const jobs = [];
  for (const c of new Set(chars)) {
    for (const w of STEPS) {
      const s = el('', '', box, 'span');
      s.textContent = c === ' ' ? '\u00a0' : c;
      s.style.cssText = `font-stretch:${w}%;font-weight:${Math.round(wghtFor(w))};font-size:400px;position:absolute`;
      jobs.push([c, s]);
    }
  }
  jobs.forEach(([c, s]) => { if (!adv.has(c)) adv.set(c, []); adv.get(c).push(s.getBoundingClientRect().width / 400); });
  box.remove();
  const g = document.createElement('canvas').getContext('2d');
  g.font = '900 400px Anybody';
  CAP = g.measureText('H').actualBoundingBoxAscent / 400;
}
function advance(c, w) {
  const x = clamp((w - 50) / 10, 0, 9.999);
  const i = Math.floor(x);
  const a = adv.get(c);
  return lerp(a[i], a[i + 1], x - i);
}

export class Line {
  // x = środek, y = linia pisma, w = szerokość docelowa, cap = wysokość wersalików w px
  constructor(parent, text, { x = W / 2, y = 0, w = 960, cap = 300, color = PAPER, side = INK, depth = 16, fixed = null } = {}) {
    Object.assign(this, { text: [...text], x: x - depth / 2, y, w, fixed });  // środek liczony razem z bokiem liter
    this.fs = cap / CAP;
    this.node = el('ml', '', parent);
    this.node.style.fontSize = `${this.fs}px`;
    this.paint(color, side, depth);
    this.spans = this.text.map(c => { const s = el('', '', this.node, 'span'); s.textContent = c; return s; });
  }

  paint(color, side, depth = this.depth) {
    this.depth = depth;
    this.node.style.color = color;
    this.node.style.textShadow = side && depth ? Array.from({ length: Math.ceil(depth / 2) }, (_, i) => `${(i + 1) * 2}px ${(i + 1) * 2}px 0 ${side}`).join(',') : 'none';
  }

  // free = litera wypadła z linii (nie zajmuje miejsca), ale dalej ją widać
  // letter(i, n) → { p: obecność 0..1, b: dopchnięcie szerokości, y, r, s, sx, sy, o }
  draw(letter = () => ({}), { w = this.w, x = this.x, y = this.y, r = 0, s = 1, o = 1 } = {}) {
    show(this.node, o > 0.002);
    if (o <= 0.002) return;
    const n = this.text.length;
    const L = this.text.map((_, i) => ({ p: 1, b: 0, x: 0, y: 0, r: 0, s: 1, sx: 1, sy: 1, o: 1, ...letter(i, n) }));
    const total = base => L.reduce((sum, l, i) => sum + l.p * advance(this.text[i], clamp(base + l.b, 50, 150)), 0) * this.fs;
    let base = this.fixed;
    if (base === null) {
      let lo = 20;
      let hi = 150;
      for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; if (total(mid) <= w) lo = mid; else hi = mid; }
      base = lo;
    }
    const full = total(base);
    const squeeze = this.fixed === null ? Math.min(1, w / full) : 1;
    this.width = full * squeeze;
    let at = (-full * squeeze) / 2;
    this.at = [];
    L.forEach((l, i) => {
      const wdth = clamp(base + l.b, 50, 150);
      const a = advance(this.text[i], wdth) * this.fs * squeeze;
      const span = this.spans[i];
      const on = (l.free || l.p > 0.01) && l.o > 0.002;
      show(span, on);
      this.at.push(at + (a * l.p) / 2);
      if (on) {
        const st = span.style;
        st.fontStretch = `${wdth.toFixed(1)}%`;
        st.fontWeight = String(Math.round(wghtFor(wdth)));
        st.opacity = l.o;
        st.width = `${a / squeeze}px`;
        st.transformOrigin = `50% ${l.oy ?? 100}%`;
        st.transform = `translate(${(at + (a * l.p) / 2 - a / squeeze / 2 + l.x).toFixed(2)}px,${l.y.toFixed(2)}px) rotate(${l.r.toFixed(3)}deg) scale(${(l.s * l.sx * squeeze * (l.free ? 1 : Math.min(1, l.p + 0.0001))).toFixed(4)},${(l.s * l.sy).toFixed(4)})`;
      }
      at += a * l.p;
    });
    this.node.style.opacity = o;
    this.node.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${r.toFixed(3)}deg) scale(${s.toFixed(4)})`;
  }
}
// Gotowe wejścia i ruchy liter
export const pop = (t, at, gap = 0.035) => i => { const k = spring(t - at - i * gap, 3.2, 0.42); return { s: Math.max(0, k), o: t > at + i * gap ? 1 : 0, r: (1 - k) * -14 }; };
export const drop = (t, at, gap = 0.03, from = 700) => i => {
  const x = t - at - i * gap;
  const k = seg(x, 0, 0.16);
  const hit = ring(x - 0.16, 4.5, 9);
  return { o: x > 0 ? 1 : 0, y: -from * (1 - k * k), sy: 1 - hit * 0.3 + (k < 1 && x > 0 ? 0.25 : 0), sx: 1 + hit * 0.1 };
};
export const wave = (t, speed = 1, amp = 34, len = 5) => i => ({ b: amp * Math.sin(t * speed * TAU - (i / len) * TAU) });
export const mix = (...fns) => (i, n) => fns.reduce((all, f) => {
  const v = f(i, n);
  for (const k in v) all[k] = k in all ? (['s', 'sx', 'sy', 'o', 'p'].includes(k) ? all[k] * v[k] : all[k] + v[k]) : v[k];
  return all;
}, {});

/* ----- Papierowe konfetti: tor każdego kawałka to wzór, więc też jest funkcją czasu ----- */
export function burst(g, t, { at, x, y, n = 60, power = 1500, spread = TAU, dir = -Math.PI / 2, colors, size = 26, life = 1.6, gravity = 1900, seed = 1 }) {
  const age = t - at;
  if (age <= 0 || age > life) return;
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = dir + (r() - 0.5) * spread;
    const v = power * (0.35 + 0.65 * r());
    const drag = 2.2 + r() * 1.6;
    const run = (1 - Math.exp(-drag * age)) / drag;
    const px = x + Math.cos(a) * v * run + Math.sin(age * 5 + i) * 12;
    const py = y + Math.sin(a) * v * run + (gravity * age * age) / 2 / (1 + drag * age * 0.9);
    const spin = (r() - 0.5) * 16;
    const s = size * (0.5 + r()) * Math.min(1, (life - age) * 4);
    const kind = Math.floor(r() * 4);
    g.save();
    g.translate(px, py);
    g.rotate(r() * TAU + spin * age);
    g.scale(1, kind === 1 ? 1 : 0.25 + 0.75 * Math.abs(Math.cos(age * (5 + r() * 9) + i)));
    g.fillStyle = colors[i % colors.length];
    if (kind === 1) star(g, s * 0.8); else if (kind === 2) { g.beginPath(); g.arc(0, 0, s * 0.45, 0, TAU); g.fill(); } else {
      g.fillRect(-s * 0.6, -s * 0.8, s * 1.2, s * 1.6);
      if (kind === 3) { g.fillStyle = 'rgba(21,17,14,.45)'; for (let k = 0; k < 4; k++) g.fillRect(-s * 0.4, -s * 0.55 + k * s * 0.32, s * (k === 3 ? 0.5 : 0.8), s * 0.1); }  // mała kartka z tekstem
    }
    g.restore();
  }
}
export function star(g, s) {
  g.beginPath();
  for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.32 : s; g.lineTo(r * Math.cos((i * TAU) / 8), r * Math.sin((i * TAU) / 8)); }
  g.fill();
}
// Kreski rozchodzące się od uderzenia
export function sparks(g, t, { at, x, y, r0 = 120, r1 = 330, n = 18, color = GOLD, life = 0.4, width = 12, from = 0, to = TAU }) {
  const k = (t - at) / life;
  if (k <= 0 || k >= 1) return;
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.lineWidth = width * (1 - k);
  const a = lerp(r0, r1, ease.out(clamp(k * 1.05)));
  const b = lerp(r0, r1, ease.out(clamp(k * 1.6)));
  for (let i = 0; i < n; i++) {
    const q = from + ((i + 0.5) / n) * (to - from);
    g.beginPath();
    g.moveTo(x + Math.cos(q) * a, y + Math.sin(q) * a);
    g.lineTo(x + Math.cos(q) * b, y + Math.sin(q) * b);
    g.stroke();
  }
}
