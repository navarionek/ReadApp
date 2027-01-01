/* ----------------- Reklama: klocki do rysowania na canvasie ----------------- */
// Wszystko jest funkcją czasu (bez stanu i bez Math.random), więc każdą klatkę można policzyć osobno.
export const W = 1080;
export const H = 1920;
export const TAU = Math.PI * 2;
export const C = {
  ink: '#15110e', paper: '#fff6e4', orange: '#eb6834', orangeDark: '#b8431a', pink: '#ec4899', indigo: '#6366f1',
  amber: '#eda100', gold: '#ffc93c', green: '#1baf7a', teal: '#0d8fa8', red: '#e34948',
};

/* ----- Ruch ----- */
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const prog = (b, from, len) => clamp((b - from) / len);
export const outExpo = k => (k >= 1 ? 1 : 1 - 2 ** (-10 * k));
export const outCubic = k => 1 - (1 - k) ** 3;
export const inCubic = k => k ** 3;
export const inOut = k => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
export const outBack = (k, s = 1.9) => 1 + (s + 1) * (k - 1) ** 3 + s * (k - 1) ** 2;
// Sprężyna od 0 do 1; x w uderzeniach od startu
export const spring = (x, freq = 1.6, damp = 5) => (x <= 0 ? 0 : 1 - Math.exp(-damp * x) * Math.cos(TAU * freq * x));
// Podskok po uderzeniu: 1 w chwili uderzenia, potem gaśnie
export const pulse = (x, len = 0.5) => (x < 0 ? 0 : Math.exp((-4 * x) / len));
export const rnd = seed => { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/* ----- Ścieżki SVG zamienione na punkty, żeby dało się je wyginać ----- */
const quad = (out, x0, y0, x1, y1, x2, y2, n) => {
  for (let i = 1; i <= n; i++) { const t = i / n; const u = 1 - t; out.push(u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2); }
};
export function flatten(d, n = 8) {
  const shapes = [];
  let cur = null;
  let x = 0;
  let y = 0;
  for (const [, op, rest] of d.matchAll(/([MLHVQCZ])([^MLHVQCZ]*)/g)) {
    const v = (rest.match(/-?\d*\.?\d+/g) || []).map(Number);
    if (op === 'M') { cur = []; shapes.push(cur); [x, y] = v; cur.push(x, y); for (let i = 2; i < v.length; i += 2) cur.push(x = v[i], y = v[i + 1]); }
    if (op === 'L') for (let i = 0; i < v.length; i += 2) cur.push(x = v[i], y = v[i + 1]);
    if (op === 'H') cur.push(x = v.at(-1), y);
    if (op === 'V') cur.push(x, y = v.at(-1));
    if (op === 'Q') for (let i = 0; i < v.length; i += 4) { quad(cur, x, y, v[i], v[i + 1], v[i + 2], v[i + 3], n); x = v[i + 2]; y = v[i + 3]; }
    if (op === 'C') {
      for (let i = 0; i < v.length; i += 6) {
        for (let j = 1; j <= n * 2; j++) {
          const t = j / (n * 2); const u = 1 - t;
          cur.push(u ** 3 * x + 3 * u * u * t * v[i] + 3 * u * t * t * v[i + 2] + t ** 3 * v[i + 4], u ** 3 * y + 3 * u * u * t * v[i + 1] + 3 * u * t * t * v[i + 3] + t ** 3 * v[i + 5]);
        }
        x = v[i + 4]; y = v[i + 5];
      }
    }
  }
  return shapes;
}
export function trace(shapes, map) {
  const path = new Path2D();
  for (const s of shapes) {
    for (let i = 0; i < s.length; i += 2) {
      const [x, y] = map ? map(s[i], s[i + 1]) : [s[i], s[i + 1]];
      if (i) path.lineTo(x, y); else path.moveTo(x, y);
    }
    path.closePath();
  }
  return path;
}

/* ----- Litery Anybody ----- */
// litery.json: te same krzywe w sześciu szerokościach (50–150%); pomiędzy nimi liczymy średnią
let FONT = null;
export const setFont = json => { FONT = json; };
const at = w => {
  const ws = FONT.w;
  const x = clamp(w, ws[0], ws.at(-1));
  let i = 0;
  while (i < ws.length - 2 && x > ws[i + 1]) i++;
  return [i, (x - ws[i]) / (ws[i + 1] - ws[i])];
};
const mix = (list, w) => { const [i, k] = at(w); return lerp(list[i], list[i + 1], k); };
const advance = (c, w) => mix(FONT.g[c].a, w);
const kern = (a, b, w) => (FONT.k[a + b] ? mix(FONT.k[a + b], w) : 0);

// Kontury litery w jednostkach wersalika = 1, punkt (0,0) na linii pisma z lewej
function outline(c, w, fine) {
  const g = FONT.g[c];
  const [i, k] = at(w);
  const A = g.p[i];
  const B = g.p[i + 1];
  const s = 1 / FONT.cap;
  const v = j => lerp(A[j], B[j], k) * s;
  const shapes = [];
  let cur = null;
  let j = 0;
  const line = (x, y) => {
    const [px, py] = cur.slice(-2);
    const n = fine ? Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / 0.12)) : 1;
    for (let q = 1; q <= n; q++) cur.push(lerp(px, x, q / n), lerp(py, y, q / n));
  };
  for (const op of g.o) {
    if (op === 'M') { cur = [v(j), -v(j + 1)]; shapes.push(cur); j += 2; }
    if (op === 'L') { line(v(j), -v(j + 1)); j += 2; }
    if (op === 'Q') { const [x, y] = cur.slice(-2); quad(cur, x, y, v(j), -v(j + 1), v(j + 2), -v(j + 3), 5); j += 4; }
    if (op === 'Z' && fine) line(cur[0], cur[1]);
  }
  return shapes;
}

// Układ linii: szerokości liter dobrane tak, żeby napis miał dokładnie `width`; mod(i) rozpycha pojedyncze litery
export function layout(str, { cap, width, wd, mod }) {
  const s = cap / FONT.cap;
  const chars = [...str];
  const widths = base => chars.map((_, i) => clamp(base + (mod ? mod(i, chars.length) : 0), 50, 150));
  const total = ws => chars.reduce((sum, c, i) => sum + advance(c, ws[i]) + (i ? kern(chars[i - 1], c, ws[i]) : 0), 0) * s;
  let ws = widths(wd ?? 100);
  if (width) {
    let lo = -20;
    let hi = 220;
    for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (total(widths(mid)) < width) lo = mid; else hi = mid; }
    ws = widths(lo);
  }
  const real = total(ws);
  const sx = width ? width / real : 1;  // poza zakresem fontu dociągamy skalą
  let x = 0;
  const items = chars.map((c, i) => {
    if (i) x += kern(chars[i - 1], c, ws[i]) * s * sx;
    const a = advance(c, ws[i]) * s * sx;
    const item = { c, i, x, a, w: ws[i], cap, sx };
    x += a;
    return item;
  });
  return { items, width: x, cap };
}

// Rysuje gotowy układ. letter(item) => { x, y, r, sx, sy, fill, hide }; ext = [dx, dy, kolor] to bok 3D
export function drawLine(ctx, L, { x = 0, y = 0, fill = C.ink, ext, letter, map } = {}) {
  const list = L.items.filter(it => it.c !== ' ').map(it => {
    const m = letter?.(it, L.items.length) || {};
    const shapes = outline(it.c, it.w, !!map);
    const u = it.cap;
    const path = map
      ? trace(shapes, (px, py) => map(x + it.x + px * u * it.sx, y + py * u, it))
      : trace(shapes, (px, py) => [px * u * it.sx - it.a / 2, py * u + u / 2]);
    return { it, m, path };
  }).filter(o => !o.m.hide);
  const put = ({ it, m, path }, dx, dy, color) => {
    ctx.save();
    ctx.translate(dx, dy);
    if (!map) {
      ctx.translate(x + it.x + it.a / 2 + (m.x || 0), y - it.cap / 2 + (m.y || 0));
      if (m.r) ctx.rotate(m.r);
      ctx.scale(m.sx ?? 1, m.sy ?? 1);
    }
    ctx.fillStyle = color;
    ctx.fill(path);
    ctx.restore();
  };
  if (ext) {
    const n = Math.ceil(Math.hypot(ext[0], ext[1]) / 2.5);
    for (let q = n; q > 0; q--) list.forEach(o => put(o, (ext[0] * q) / n, (ext[1] * q) / n, o.m.ext || ext[2]));
  }
  list.forEach(o => put(o, 0, 0, o.m.fill || fill));
}

// Skrót: linia na środku kadru, `y` = linia pisma
export function text(ctx, str, o) {
  if (o.cap < 2) return null;
  const L = layout(str, o);
  drawLine(ctx, L, { ...o, x: o.left ?? (o.cx ?? W / 2) - L.width / 2 });
  return L;
}

/* ----- Tło i drobiazgi ----- */
export function fillAll(ctx, color) { ctx.fillStyle = color; ctx.fillRect(-W, -H, W * 3, H * 3); }
export function rays(ctx, x, y, color, angle = 0, n = 24, r = 2600) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < n; i += 2) {
    const a = angle + (i / n) * TAU;
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    ctx.lineTo(x + Math.cos(a + TAU / n) * r, y + Math.sin(a + TAU / n) * r);
    ctx.closePath();
  }
  ctx.fill();
}
export function disc(ctx, x, y, r, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); ctx.fill(); }
export function box(ctx, x, y, w, h, r, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), r); ctx.fill(); }
export function poly(ctx, pts, color) { ctx.fillStyle = color; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill(); }
export function starPath(ctx, x, y, r, rot = 0, inner = 0.45) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = rot - Math.PI / 2 + (i * Math.PI) / 5; const q = i % 2 ? r * inner : r; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  ctx.closePath();
}
export function star(ctx, x, y, r, color, rot = 0) { ctx.fillStyle = color; starPath(ctx, x, y, r, rot); ctx.fill(); }
export function heart(ctx, x, y, s, color, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s / 100, s / 100); ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(0, 42); ctx.bezierCurveTo(-60, 2, -58, -46, -26, -46); ctx.bezierCurveTo(-10, -46, 0, -34, 0, -24);
  ctx.bezierCurveTo(0, -34, 10, -46, 26, -46); ctx.bezierCurveTo(58, -46, 60, 2, 0, 42); ctx.fill(); ctx.restore();
}
// Zwykły tekst; font przeglądarki
export function label(ctx, str, x, y, size, color, { font = 'Instrument Sans', weight = 600, align = 'left' } = {}) {
  ctx.font = `${weight} ${size}px "${font}"`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

// Taśma z napisem w ruchu (jak w zaproszeniu)
export function tape(ctx, str, y, tilt, shift, { h = 108, bg = C.ink, fg = C.gold } = {}) {
  ctx.save();
  ctx.translate(W / 2, y);
  ctx.rotate(tilt);
  ctx.fillStyle = bg;
  ctx.fillRect(-900, -h / 2, 1800, h);
  const L = layout(str, { cap: h * 0.5, wd: 112 });
  const gap = h * 1.1;
  const step = L.width + gap;
  for (let x = -900 - step + (((shift % step) + step) % step); x < 900; x += step) {
    drawLine(ctx, L, { x, y: h * 0.25, fill: fg });
    star(ctx, x + L.width + gap / 2, 2, h * 0.3, fg);
  }
  ctx.restore();
}

/* ----- Konfetti: pozycja liczona wprost z czasu (opór powietrza + grawitacja) ----- */
export function burst(ctx, sec, x, y, { n = 90, seed = 1, speed = 2300, colors, g = 1700, spread = TAU, dir = -Math.PI / 2, size = 1, life = 2.6 }) {
  if (sec <= 0 || sec > life) return;
  for (let i = 0; i < n; i++) {
    const r = k => rnd(seed * 97 + i * 7.3 + k);
    const a = dir + (r(1) - 0.5) * spread;
    const v = speed * (0.25 + 0.75 * Math.sqrt(r(2)));
    const k = 2.6 + r(3) * 1.4;
    const e = (1 - Math.exp(-k * sec)) / k;
    const px = x + Math.cos(a) * v * e + Math.sin(sec * 4 + i) * 18 * sec;
    const py = y + Math.sin(a) * v * e + (g / k) * (sec - e);
    if (py > H + 80 || py < -400) continue;
    const s = (18 + r(4) * 24) * size * Math.min(1, (life - sec) * 3);
    const col = colors[Math.floor(r(5) * colors.length)];
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(r(6) * TAU + sec * (r(7) - 0.5) * 14);
    const kind = i % 5;
    if (kind === 0) star(ctx, 0, 0, s * 0.9, col);
    else {
      ctx.scale(1, Math.cos(sec * (5 + r(8) * 8) + i) * 0.9 + 0.1);
      if (kind === 1) {  // karteczka z linijkami
        ctx.fillStyle = C.paper; ctx.fillRect(-s * 0.7, -s * 0.9, s * 1.4, s * 1.8);
        ctx.fillStyle = C.ink; for (let q = 0; q < 4; q++) ctx.fillRect(-s * 0.45, -s * 0.55 + q * s * 0.34, s * (q === 3 ? 0.5 : 0.9), s * 0.1);
      } else { ctx.fillStyle = col; ctx.fillRect(-s * 0.35, -s * 0.8, s * 0.7, s * 1.6); }
    }
    ctx.restore();
  }
}

/* ----- Kciuk, główny bohater ----- */
// Opuszek w (0,0), ciało w dół. bend = zgięcie w radianach, face = mina na paznokciu
const THUMB = flatten('M-185 1500 C-185 1100 -152 830 -138 660 C-128 540 -142 480 -157 385 C-177 260 -168 130 -120 60 C-80 5 -35 0 0 0 C35 0 80 5 120 60 C168 130 177 260 157 385 C142 480 130 540 147 660 C166 800 250 910 420 1050 L760 1330 L760 1800 L-185 1800 Z');
const SHADE = flatten('M60 12 C95 24 110 45 120 60 C168 130 177 260 157 385 C142 480 130 540 147 660 C166 800 250 910 420 1050 L760 1330 L760 1800 L330 1800 C300 1200 120 900 98 660 C88 540 104 470 120 385 C140 250 130 100 60 12 Z');
const NAIL = flatten('M-104 330 C-122 220 -118 120 -84 76 C-54 40 54 40 84 76 C118 120 122 220 104 330 C84 384 -84 384 -104 330 Z');
const BAND = flatten('M-146 96 C-70 134 70 134 146 96 L165 176 C80 216 -80 216 -165 176 Z');
const CREASE = ['M-92 560 C-40 590 40 590 96 556 L96 568 C40 603 -40 603 -92 572 Z', 'M-104 606 C-40 640 40 640 108 602 L108 614 C40 653 -40 653 -104 618 Z'].map(d => flatten(d));

const bender = bend => {
  const base = 1000;
  return (x, y) => {
    const d = base - y;
    if (d <= 0 || Math.abs(bend) < 1e-4) return [x, y];
    const k = bend / base;
    const a = k * d;
    return [(1 - Math.cos(a)) / k + x * Math.cos(a), base - Math.sin(a) / k + x * Math.sin(a)];
  };
};

function faceOn(ctx, face, b) {
  ctx.strokeStyle = ctx.fillStyle = C.ink;
  ctx.lineWidth = 11;
  ctx.lineCap = ctx.lineJoin = 'round';
  const path = pts => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); };
  const arc = (x, y, r, a0, a1) => { ctx.beginPath(); ctx.arc(x, y, r, a0, a1); ctx.stroke(); };
  const eye = (x, y, r = 15) => { ctx.beginPath(); ctx.ellipse(x, y, r, r * 1.25, 0, 0, TAU); ctx.fill(); ctx.fillStyle = C.paper; ctx.beginPath(); ctx.arc(x + 4, y - 6, r * 0.34, 0, TAU); ctx.fill(); ctx.fillStyle = C.ink; };
  const blink = (b % 3.5) < 0.12;
  if (face === 'bored') {
    [-42, 42].forEach(x => { ctx.beginPath(); ctx.arc(x, 0, 17, 0, Math.PI); ctx.fill(); path([[x - 25, 0], [x + 25, 0]]); });
    path([[-20, 62], [22, 62]]);
  } else if (face === 'strain') {
    path([[-62, -18], [-28, 0], [-62, 18]]); path([[62, -18], [28, 0], [62, 18]]);
    ctx.beginPath(); ctx.roundRect(-34, 42, 68, 32, 12); ctx.fill();
    ctx.fillStyle = C.paper; [-25, -5, 15].forEach(x => ctx.fillRect(x, 49, 13, 18)); ctx.fillStyle = C.ink;
  } else if (face === 'focus') {
    path([[-68, -30], [-24, -14]]); path([[68, -30], [24, -14]]); eye(-42, 8, 14); eye(42, 8, 14);
    path([[-22, 62], [0, 56], [22, 62]]);
  } else if (face === 'happy') {
    arc(-44, 8, 20, Math.PI * 1.1, Math.PI * 1.9); arc(44, 8, 20, Math.PI * 1.1, Math.PI * 1.9);
    ctx.beginPath(); ctx.arc(0, 40, 36, 0, Math.PI); ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.red; ctx.beginPath(); ctx.ellipse(0, 66, 18, 10, 0, 0, TAU); ctx.fill();
  } else if (face === 'shock') {
    eye(-44, -4, 19); eye(44, -4, 19); ctx.beginPath(); ctx.ellipse(0, 62, 17, 24, 0, 0, TAU); ctx.fill();
  } else {  // zwykła mina
    if (blink) { path([[-58, 0], [-28, 0]]); path([[28, 0], [58, 0]]); } else { eye(-42, 0); eye(42, 0); }
    arc(0, 40, 24, 0.2, Math.PI - 0.2);
  }
}

export function thumb(ctx, { x, y, s = 1, r = 0, bend = 0, sx = 1, sy = 1, face = 'plain', band = true, b = 0 }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(r);
  ctx.scale(s * sx, s * sy);
  const m = bender(bend);
  const put = (shape, color) => { ctx.fillStyle = color; ctx.fill(trace(shape, m)); };
  // Końcówki opaski powiewają za kciukiem
  if (band) {
    [0, 1].forEach(q => {
      const pts = [];
      for (let i = 0; i <= 8; i++) pts.push(m(150 + i * (17 + q * 3), 140 + q * 14 + i * i * (1.4 + q * 1.6) + Math.sin(b * 5 + i * 0.8 + q) * i * 2.6));
      poly(ctx, [...pts.map(([px, py]) => [px, py - 17]), ...pts.reverse().map(([px, py]) => [px, py + 17])], q ? C.ink : '#3a3029');
    });
  }
  put(THUMB, C.orange);
  put(SHADE, '#d9541f');
  CREASE.forEach(c => put(c, C.orangeDark));
  put(NAIL, '#ffe9d2');
  if (band) put(BAND, C.ink);
  const spot = (py, draw) => { const [cx, cy] = m(0, py); const [ux, uy] = m(0, py - 10); ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.atan2(ux - cx, cy - uy)); draw(); ctx.restore(); };
  if (band) spot(154, () => star(ctx, 0, 2, 36, C.gold));
  spot(band ? 260 : 190, () => { if (!band) ctx.scale(1.12, 1.12); faceOn(ctx, face, b); });
  ctx.restore();
}

// Pięść z kciukiem w górę; (0,0) = spód pięści
const PALM = flatten('M-120 -470 C-60 -560 150 -560 220 -470 C290 -400 300 -150 250 -60 C220 10 -60 10 -130 0 Z');
export function fist(ctx, { x, y, s = 1, r = 0, squash = 0, b = 0, face = 'happy' }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(r);
  ctx.scale(s * (1 + squash * 0.12), s * (1 - squash * 0.16));
  // Nadgarstek z frotką wychodzi w prawo
  box(ctx, 120, -400, 330, 330, 60, '#d9541f');
  box(ctx, 290, -428, 130, 386, 44, C.paper);
  box(ctx, 290, -330, 130, 62, 0, C.pink); box(ctx, 290, -210, 130, 62, 0, C.indigo);
  ctx.fillStyle = '#d9541f'; ctx.fill(trace(PALM));
  ctx.save(); ctx.beginPath(); ctx.rect(-500, -1400, 1100, 1010); ctx.clip();
  thumb(ctx, { x: 30, y: -1010, s: 1, bend: Math.sin(b * Math.PI) * 0.05, face, b });
  ctx.restore();
  // Cztery zgięte palce, każdy z paznokciem i cieniem pod spodem
  for (let i = 3; i >= 0; i--) {
    const [w, px] = [[390, -250], [430, -285], [412, -268], [350, -228]][i];
    const py = -496 + i * 122;
    box(ctx, px + 4, py + 12, w, 126, 63, C.orangeDark);
    box(ctx, px, py, w, 122, 61, C.orange);
    box(ctx, px + w - 92, py + 27, 72, 68, 30, '#ffe9d2');
  }
  ctx.restore();
}

export function crown(ctx, x, y, s, r = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(r); ctx.scale(s, s);
  poly(ctx, [[-100, 0], [-118, -112], [-56, -62], [0, -140], [56, -62], [118, -112], [100, 0]], C.gold);
  poly(ctx, [[0, -140], [56, -62], [118, -112], [100, 0], [0, 0]], '#f0ae12');
  [[-118, -116], [0, -146], [118, -116]].forEach(([cx, cy]) => disc(ctx, cx, cy, 15, C.gold));
  box(ctx, -102, 8, 204, 28, 8, C.gold);
  [-56, 0, 56].forEach((cx, i) => disc(ctx, cx, -24, 12, [C.pink, C.indigo, C.green][i]));
  ctx.restore();
}

/* ----- 3D: prosty rzut perspektywiczny ----- */
export function camera({ cx, cy, ry = 0, rx = 0, rz = 0, s = 1, f = 2600 }) {
  const [sy, cyy, sx, cxx, sz, cz] = [Math.sin(ry), Math.cos(ry), Math.sin(rx), Math.cos(rx), Math.sin(rz), Math.cos(rz)];
  return (x, y, z) => {
    const x1 = x * cyy + z * sy;
    const z1 = -x * sy + z * cyy;
    const y2 = y * cxx - z1 * sx;
    const z2 = y * sx + z1 * cxx;
    const k = (f / (f + z2 * s)) * s;
    return [cx + (x1 * cz - y2 * sz) * k, cy + (x1 * sz + y2 * cz) * k, z2];
  };
}
const facing = p => p.reduce((sum, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return sum + x * v - u * y; }, 0) > 0;
const shadeOf = (color, k) => { const n = parseInt(color.slice(1), 16); const f = c => Math.round(clamp(c * k, 0, 255)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };

// Zamknięta książka. front(ctx, map) rysuje okładkę w układzie 0..w × 0..h
export function book3d(ctx, { w = 480, h = 700, d = 90, color, dark, front, back, spine, ...cam }) {
  const P = camera(cam);
  const face = (pts, paint) => { const q = pts.map(p => P(...p)); if (facing(q)) paint(q); };
  const [x, y, z] = [w / 2, h / 2, d / 2];
  const pad = w * 0.022;
  const lit = 1 + Math.sin(cam.ry || 0) * 0.12;
  const frontPts = [[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z]];
  const backPts = [[x, -y, z], [-x, -y, z], [-x, y, z], [x, y, z]];
  // Wewnętrzna strona dalszej okładki wystaje zza kartek
  face(frontPts, () => poly(ctx, backPts.map(p => P(...p)), dark));
  face(backPts, () => poly(ctx, frontPts.map(p => P(...p)), dark));
  const sheets = (pts, along) => face(pts, q => {
    poly(ctx, q, '#f2e4c8');
    ctx.strokeStyle = '#cdbb95'; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 1; i < 9; i++) { const k = i / 9; const e = (a, b2) => [lerp(a[0], b2[0], k), lerp(a[1], b2[1], k)]; const [a, c] = along ? [e(q[0], q[1]), e(q[3], q[2])] : [e(q[0], q[3]), e(q[1], q[2])]; ctx.moveTo(...a); ctx.lineTo(...c); }
    ctx.stroke();
  });
  sheets([[x - pad, -y + pad, -z], [x - pad, -y + pad, z], [x - pad, y - pad, z], [x - pad, y - pad, -z]], true);
  sheets([[-x, -y + pad, z], [x - pad, -y + pad, z], [x - pad, -y + pad, -z], [-x, -y + pad, -z]], false);
  sheets([[-x, y - pad, -z], [x - pad, y - pad, -z], [x - pad, y - pad, z], [-x, y - pad, z]], false);
  face([[-x, -y, z], [-x, -y, -z], [-x, y, -z], [-x, y, z]], q => {
    poly(ctx, q, shadeOf(color, 0.78));
    spine?.((u, v) => P(-x, v - y, z - u));
  });
  const cover = (pts, m, art) => face(pts, q => {
    poly(ctx, q, shadeOf(color, lit));
    ctx.save(); ctx.beginPath(); q.forEach(([a, b2], i) => (i ? ctx.lineTo(a, b2) : ctx.moveTo(a, b2))); ctx.clip();
    art?.(ctx, m);
    ctx.restore();
  });
  cover(backPts, (u, v) => P(x - u, v - y, z), back);
  cover(frontPts, (u, v) => P(u - x, v - y, -z), (c, m) => {
    front?.(c, m);
    poly(c, [[w * 0.06, 0], [w * 0.075, 0], [w * 0.075, h], [w * 0.06, h]].map(p => m(...p)), 'rgb(0 0 0 / 0.16)');
  });
}
export const circle = (x, y, r, n = 48) => [Array.from({ length: n * 2 }, (_, i) => (i % 2 ? y + Math.sin(((i >> 1) / n) * TAU) * r : x + Math.cos(((i >> 1) / n) * TAU) * r))];

// Otwarta książka z lecącymi kartkami: flips = [0..1] położenie każdej kartki w locie
export function openBook(ctx, { flips = [], left = 0.4, cover = C.ink, tint = C.paper, pw = 430, ph = 600, ...cam }) {
  const P = camera(cam);
  const [hw, hh] = [pw, ph / 2];
  const line = (pts, color) => poly(ctx, pts.map(p => P(...p)), color);
  const m = 16;
  line([[-hw - m, -hh - m, 8], [hw + m, -hh - m, 8], [hw + m, hh + m, 8], [-hw - m, hh + m, 8]], cover);
  // Bloki kartek po obu stronach: grubość zależy od tego, ile już przeczytane
  const sheet = (fi, lift, N = 14, back = false) => {
    const pts = [];
    let x = 0;
    let z = -4 - lift;
    const curl = Math.sin(fi) * 1.25;
    for (let i = 0; i <= N; i++) {
      pts.push([x, z]);
      const u = (i + 0.5) / N;
      const rest = (1 - Math.abs(Math.sin(fi))) * 0.75 * Math.exp(-u * 7);  // przy grzbiecie kartka zawsze się wygina
      const a = fi - curl * (0.62 - u) * 1.1 + (fi < Math.PI / 2 ? rest : -rest);
      x += (Math.cos(a) * hw) / N;
      z -= (Math.sin(a) * hw) / N;
    }
    const strips = pts.slice(1).map((p, i) => ({ p0: pts[i], p1: p, i }));
    const quads = strips.map(({ p0, p1, i }) => ({ i, p0, p1, q: [P(p0[0], -hh, p0[1]), P(p1[0], -hh, p1[1]), P(p1[0], hh, p1[1]), P(p0[0], hh, p0[1])] }));
    quads.forEach(({ q, p0, p1, i }) => {
      const a = Math.atan2(p0[1] - p1[1], p1[0] - p0[0]);
      const light = 0.84 + 0.16 * Math.abs(Math.cos(a - 0.35)) - 0.14 * Math.exp(-i * 0.9);
      ctx.fillStyle = shadeOf(tint, light);
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1.5;
      ctx.beginPath(); q.forEach(([px, py], j) => (j ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath(); ctx.fill(); ctx.stroke();
    });
    // Linijki tekstu
    ctx.strokeStyle = 'rgb(21 17 14 / 0.5)';
    for (let k = 0; k < 11; k++) {
      const y = -hh + ph * (0.11 + k * 0.075);
      const end = k === 10 ? 0.55 : 0.9;
      ctx.lineWidth = 7 * (cam.s || 1);
      ctx.beginPath();
      pts.forEach(([px, pz], i) => { const u = i / N; if (u < 0.13 || u > end) return; const [X, Y] = P(px, y, pz); if (u < 0.2) ctx.moveTo(X, Y); else ctx.lineTo(X, Y); });
      ctx.stroke();
    }
    return back;
  };
  const thickR = 44 * (1 - left);
  const thickL = 44 * left;
  for (let q = 0; q < 4; q++) { line([[0, -hh, -4 - (thickR * q) / 4], [hw, -hh, -(thickR * q) / 4], [hw, hh, -(thickR * q) / 4], [0, hh, -4 - (thickR * q) / 4]], q % 2 ? '#d9caa9' : '#f2e4c8'); line([[0, -hh, -4 - (thickL * q) / 4], [-hw, -hh, -(thickL * q) / 4], [-hw, hh, -(thickL * q) / 4], [0, hh, -4 - (thickL * q) / 4]], q % 2 ? '#d9caa9' : '#f2e4c8'); }
  sheet(0.02, thickR); sheet(Math.PI - 0.02, thickL);
  const list = flips.map(k => k * Math.PI);
  [...list.filter(a => a <= Math.PI / 2).sort((a, b) => a - b), ...list.filter(a => a > Math.PI / 2).sort((a, b) => b - a)].forEach(a => sheet(a, lerp(thickR, thickL, a / Math.PI)));
}

// Cały kadr jako kartka przewracana wokół lewej krawędzi; k: 0 = leży, 1 = przewrócona
export function turnPage(ctx, img, k, backColor) {
  const fi = k * Math.PI;
  const curl = Math.sin(fi) * 1.5;
  const N = 120;
  const f = 2500;
  let x = 0;
  let z = 0;
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const s = f / (f + z);
    pts.push([W / 2 + (x - W / 2) * s, s]);
    const a = clamp(fi + curl * (i / N - 0.72), 0, Math.PI);
    x += (Math.cos(a) * W) / N;
    z -= (Math.sin(a) * W) / N;
  }
  const edge = Math.max(...pts.map(p => p[0]));
  const g = ctx.createLinearGradient(edge - 40, 0, edge + 320, 0);
  g.addColorStop(0, `rgb(0 0 0 / ${0.42 * Math.sin(fi)})`); g.addColorStop(1, 'rgb(0 0 0 / 0)');
  ctx.fillStyle = g; ctx.fillRect(edge - 40, 0, 400, H);
  const sw = W / N;
  for (let i = 0; i < N; i++) {
    const [[x0, s0], [x1, s1]] = [pts[i], pts[i + 1]];
    const a = clamp(fi + curl * (i / N - 0.72), 0, Math.PI);
    const quadPts = [[x0, H / 2 - (H / 2) * s0], [x1, H / 2 - (H / 2) * s1], [x1, H / 2 + (H / 2) * s1], [x0, H / 2 + (H / 2) * s0]];
    if (x1 > x0) {
      const s = (s0 + s1) / 2;
      ctx.drawImage(img, i * sw, 0, sw, H, x0, H / 2 - (H / 2) * s, x1 - x0 + 1, H * s);
      quadPts[1][0] += 1; quadPts[2][0] += 1;
      poly(ctx, quadPts, `rgb(21 17 14 / ${0.42 * Math.sin(a) ** 2})`);
    } else {
      quadPts[1][0] -= 1; quadPts[2][0] -= 1;
      poly(ctx, quadPts, shadeOf(backColor, 0.7 + 0.3 * Math.abs(Math.cos(a))));
    }
  }
}
