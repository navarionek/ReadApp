import * as K from '../kit.js';
import { LOGO } from '../znak.js';
import { moth, PEOPLE, speck } from './mol.js';

/* ----------------- Druga reklama: film przyrodniczy o molu książkowym ----------------- */
// Czas w sekundach. Sceny są przypięte do kwestii lektora (kwestie.json z lektor.py), nie do sztywnych liczb.
const { C, W, H, TAU, clamp, lerp, prog, spring, pulse, outExpo, outCubic, inCubic, inOut, outBack, layout, drawLine, rnd } = K;
const DATA = await (await fetch(new URL('kwestie.json', import.meta.url))).json();
const SAY = Object.fromEntries(DATA.lines.map(l => [l.id, l]));
export const DURATION = Math.round(DATA.duration * 30) / 30;
export const blurFactor = () => 1;
const NIGHT = '#15163d';
const DEEP = '#0d0e2b';
const LOGO_SHAPES = K.flatten(LOGO, 6);

// Cięcia między scenami: tuż przed kwestią, która je otwiera
const CUT = {
  day: SAY.dzien.from - 0.28, eat: SAY.zeruje.from - 0.35, more: SAY.jeszcze.from - 0.25, block: SAY.samotnie.from - 0.45, swarm: SAY.stada.from - 0.5,
  page: SAY.punkt.from - 0.25, race: SAY.zosia.from - 0.25, face: SAY.bartek.from - 0.2, rush: SAY.rusza.from - 0.12, end: SAY.czytanko.from - 0.35, off: SAY.stado.to + 0.45,
};
export const TIMES = CUT;

/* ----- Napisy: każde słowo wyskakuje dokładnie wtedy, gdy pada ----- */
function caption(ctx, id, rows, { y, cap = 130, width = 900, gap = 34, fill = C.paper, hot = {}, ext = C.ink, until = 1e9, t, cx = W / 2 }) {
  const line = SAY[id];
  const words = line.text.toUpperCase().replace(/[„”]/g, '').split(' ');
  let n = 0;
  let base = y;
  rows.forEach((count, r) => {
    const [num, size = cap, wide = width] = Array.isArray(count) ? count : [count];
    const list = words.slice(n, n + num);
    const from = list.map((_, i) => line.words[n + i]);
    const L = layout(list.join(' '), { cap: size, width: wide });
    base += size + (r ? gap + (/[ŚŻŹĆÓŃ]/.test(list.join('')) ? 30 : 0) : 0);
    let w = 0;
    const which = L.items.map(it => (it.c === ' ' ? w++ : w));
    const first = n;
    const out = 1 - inCubic(prog(t, until - 0.16, 0.16));
    drawLine(ctx, L, {
      x: cx - L.width / 2, y: base, ext: [12, 12, ext],
      fill,
      letter: it => {
        const k = prog(t, from[which[it.i]] - 0.06, 0.24);
        const s = outBack(k, 2.4) * out;
        return { hide: s < 0.02, sy: s, sx: 0.6 + 0.4 * Math.min(1, s), y: (1 - s) * size * 0.5, fill: hot[first + which[it.i]] };
      },
    });
    n += num;
  });
}

// Nakładka ukrytej kamery
function hud(ctx, t, time, color = C.paper) {
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = color; ctx.lineWidth = 6; ctx.lineCap = 'butt';
  for (const [x, y, a, b] of [[48, 190, 1, 1], [1032, 190, -1, 1], [48, 1560, 1, -1], [1032, 1560, -1, -1]]) { ctx.beginPath(); ctx.moveTo(x + 70 * a, y); ctx.lineTo(x, y); ctx.lineTo(x, y + 70 * b); ctx.stroke(); }
  if (t % 1 < 0.6) K.disc(ctx, 96, 236, 13, C.red);
  K.label(ctx, 'Ukryta kamera', 122, 250, 38, color, { weight: 600 });
  ctx.font = '700 38px "Instrument Sans"';
  K.label(ctx, time, 984, 250, 38, color, { weight: 700, align: 'right' });
  ctx.restore();
}
const clock = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.floor(m) % 60).padStart(2, '0')}`;

function glow(ctx, x, y, r, color, a = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  const n = parseInt(color.slice(1), 16);
  const rgb = `${n >> 16} ${(n >> 8) & 255} ${n & 255}`;
  g.addColorStop(0, `rgb(${rgb} / ${a})`); g.addColorStop(0.5, `rgb(${rgb} / ${a * 0.35})`); g.addColorStop(1, `rgb(${rgb} / 0)`);
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function lamp(ctx, t, on = 1, { x = 540, y = 150, s = 1, swing = 0.02, spread = 620, floor = 1750 } = {}) {
  ctx.save();
  ctx.translate(x, -60); ctx.rotate(Math.sin(t * 1.7) * swing);
  const L = y + 60;
  if (on > 0) {
    const g = ctx.createLinearGradient(0, L, 0, floor);
    g.addColorStop(0, `rgb(255 214 110 / ${0.62 * on})`); g.addColorStop(0.55, `rgb(255 201 90 / ${0.26 * on})`); g.addColorStop(1, 'rgb(255 190 80 / 0)');
    for (const k of [1, 0.72]) { ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-105 * s * k, L); ctx.lineTo(105 * s * k, L); ctx.lineTo(spread * k, floor); ctx.lineTo(-spread * k, floor); ctx.fill(); }
  }
  ctx.strokeStyle = C.ink; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(0, -400); ctx.lineTo(0, L - 90 * s); ctx.stroke();
  K.disc(ctx, 0, L + 2, 40 * s, on > 0.05 ? '#fff3c9' : '#3a3763');
  ctx.fillStyle = on > 0.05 ? C.orange : '#2c2a55'; ctx.beginPath(); ctx.moveTo(-130 * s, L + 6); ctx.quadraticCurveTo(-112 * s, L - 92 * s, -28 * s, L - 104 * s); ctx.lineTo(28 * s, L - 104 * s); ctx.quadraticCurveTo(112 * s, L - 92 * s, 130 * s, L + 6); ctx.fill();
  ctx.restore();
}

function dust(ctx, t, n = 34, color = '#ffe9b0', box = [180, 300, 900, 1700]) {
  for (let i = 0; i < n; i++) {
    const x = lerp(box[0], box[2], rnd(i)) + Math.sin(t * 0.8 + i) * 30;
    const y = box[3] - ((rnd(i + 40) * (box[3] - box[1]) + t * (24 + 30 * rnd(i + 80))) % (box[3] - box[1]));
    ctx.globalAlpha = 0.25 + 0.4 * rnd(i + 120); K.disc(ctx, x, y, 2.5 + 3.5 * rnd(i + 160), color);
  }
  ctx.globalAlpha = 1;
}
function stars(ctx, t, n = 60, yMax = 1100) { for (let i = 0; i < n; i++) { ctx.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(t * (0.6 + rnd(i)) + i)); K.disc(ctx, rnd(i + 7) * W, rnd(i + 77) * yMax, 2 + 3.2 * rnd(i + 177), C.paper); } ctx.globalAlpha = 1; }

// Stos leżących książek
const SPINES = [C.pink, C.teal, C.gold, C.green, C.indigo, C.red, C.orange, C.paper];
function pile(ctx, x, base, n, seed, w = 300) {
  for (let i = 0; i < n; i++) {
    const h = 44 + rnd(seed + i) * 34; const ww = w * (0.75 + 0.3 * rnd(seed + i + 9)); const dx = (rnd(seed + i + 20) - 0.5) * 50;
    base -= h;
    K.box(ctx, x - ww / 2 + dx, base, ww, h - 3, 8, SPINES[Math.floor(rnd(seed + i + 5) * 8)]);
    ctx.fillStyle = 'rgb(21 17 14 / 0.3)'; ctx.fillRect(x - ww / 2 + dx + 26, base, 12, h - 3); ctx.fillRect(x + ww / 2 + dx - 52, base, 12, h - 3);
  }
}
const talkAt = (id, t) => { const l = SAY[id]; return t > l.from && t < l.to ? 0.35 + 0.65 * Math.abs(Math.sin((t - l.from) * 19)) : 0; };

/* ----- 1. Oto mól ----- */
function sceneIntro(ctx, t) {
  const click = 0.42;
  const on = t < click ? 0 : t < click + 0.07 ? 1 : t < click + 0.12 ? 0.25 : 1;
  K.fillAll(ctx, on ? '#191a47' : '#07071a');
  lamp(ctx, t, on);
  if (!on) return;
  ctx.fillStyle = '#0f1030'; ctx.fillRect(0, 1560, W, 400);
  ctx.fillStyle = 'rgb(255 205 100 / 0.28)'; ctx.beginPath(); ctx.ellipse(540, 1600, 520, 60, 0, 0, TAU); ctx.fill();
  dust(ctx, t);
  const wake = SAY.mol.from;
  const x = t - wake;
  if (x < 0.02) {
    const sh = Math.max(0, prog(t, 0.62, 0.3)) * Math.sin(t * 75);
    K.book3d(ctx, { cx: 540 + sh * 9, cy: 1215 - Math.abs(sh) * 14, w: 440, h: 620, d: 96, ry: -0.32, rx: 0.07, rz: sh * 0.035, s: 1, color: C.orange, dark: PEOPLE.ja.dark,
      front: (c, m) => { c.fillStyle = C.gold; c.fill(K.trace(K.circle(235, 400, 130), m)); drawLine(c, layout('MÓL', { cap: 120, width: 340 }), { x: 56, y: 215, fill: C.paper, map: m }); } });
  } else {
    const up = spring(x, 1.5, 4.2);
    const flap = lerp(1.25, 0, spring(x, 1.9, 4.5)) + Math.max(0, Math.sin(t * 9)) * 0.28 * prog(x, 0.6, 0.6);
    moth(ctx, { x: 540, y: lerp(1260, 1160, up) + Math.sin(t * 4.5) * 14, s: lerp(0.75, 1.28, up), flap, t, perk: spring(x - 0.1, 2, 4), eyes: x < 0.3 ? 'shut' : x < 0.5 ? 'half' : (t % 2.3) < 0.1 ? 'shut' : 'open', look: [Math.sin(t * 2.1) * 0.5, 0], mouth: x < 0.45 ? 'flat' : 'smile' });
    K.burst(ctx, x, 540, 1200, { n: 60, seed: 3, colors: [C.gold, C.paper, C.orange], speed: 1900, g: 900, size: 0.8, life: 1.6 });
  }
  const swap = SAY.nocny.from - 0.12;
  caption(ctx, 'mol', [[1, 150, 520], [1, 176]], { y: 330, t, until: swap, ext: C.orange });
  caption(ctx, 'nocny', [[1, 150, 760], [1, 190, 760]], { y: 320, t, fill: C.gold, ext: '#8a3a12' });
}

/* ----- 2. W dzień ----- */
function sceneDay(ctx, t) {
  K.fillAll(ctx, '#ffd271');
  const l = SAY.dzien;
  const pan = lerp(360, 75, inOut(prog(t, l.words[2] - 0.1, 0.55)));
  ctx.save(); ctx.translate(0, pan);
  // Ściana, okno, wykres
  K.box(ctx, 70, 620, 250, 330, 16, C.paper); K.box(ctx, 88, 638, 214, 294, 8, '#8fd3ff'); K.disc(ctx, 245, 715, 44, C.gold); ctx.fillStyle = C.paper; ctx.fillRect(189, 638, 12, 294);
  K.box(ctx, 770, 640, 250, 210, 14, C.paper); ctx.strokeStyle = C.red; ctx.lineWidth = 12; ctx.lineJoin = 'round'; ctx.beginPath(); [[796, 690], [850, 740], [900, 720], [990, 815]].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
  const peek = t > l.words[2] + 0.35 && ((t - l.from) * 1.5) % 1 < 0.72;
  moth(ctx, { x: 540, y: 985, s: 1.05, t, flap: 0.95, tie: true, eyes: peek ? 'open' : 'half', look: peek ? [0.1, 1] : [Math.sin(t * 1.5) * 0.6, 0], mouth: 'flat', feet: false });
  // Laptop od tyłu i biurko w przekroju
  const y = 1240;
  K.poly(ctx, [[345, y - 250], [735, y - 250], [755, y], [325, y]], '#4b4a63'); K.poly(ctx, [[355, y - 240], [725, y - 240], [742, y], [338, y]], '#5d5c78');
  K.star(ctx, 540, y - 120, 40, C.gold, 0.1);
  for (const [q, d] of [[300, 0], [780, 1]]) K.box(ctx, q - 34, y - 26 - 12 * Math.max(0, Math.sin(t * 24 + d * 3)), 68, 34, 17, PEOPLE.ja.fur);
  ctx.fillStyle = '#3c2415'; ctx.fillRect(0, y + 56, W, 1200);
  glow(ctx, 540, 1500, 520, '#ffc060', 0.85);
  K.box(ctx, -20, y, W + 40, 62, 0, '#a85a24'); K.box(ctx, -20, y, W + 40, 18, 0, '#cf7a3c');
  const f = ((t - l.from) * 1.7) % 1;
  K.openBook(ctx, { flips: f < 0.8 ? [inOut(f / 0.8)] : [], left: 0.5, cover: C.pink, cx: 540, cy: 1530, rx: -0.72, s: 0.62, f: 1900 });
  for (const q of [-1, 1]) { ctx.strokeStyle = PEOPLE.ja.dark; ctx.lineWidth = 17; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(540 + q * 110, y + 60); ctx.quadraticCurveTo(540 + q * 330, 1400, 540 + q * 282, 1560); ctx.stroke(); }
  ctx.restore();
  caption(ctx, 'dzien', [[3, 124], [3, 124], [1, 118, 640]], { y: 262, t, gap: 24, fill: C.ink, ext: C.paper, hot: { 6: C.red } });
}

/* ----- 3. i 4. Żerowanie ----- */
let sheet = null;
function eating(ctx, t, { bites, munch, zoom = 1, eyes = 'happy', mouth = 'munch', talk = 0, red = 0, look = [0, 0.3], piles = 2 }) {
  K.fillAll(ctx, NIGHT);
  ctx.save();
  ctx.translate(540, 980); ctx.scale(zoom, zoom); ctx.translate(-540, -980);
  lamp(ctx, t, 1);
  ctx.fillStyle = DEEP; ctx.fillRect(-400, 1660, 1900, 900);
  pile(ctx, 120, 1680, piles, 3); pile(ctx, 975, 1680, piles + 1, 31);
  dust(ctx, t, 26);
  const bob = munch ? Math.sin(t * 26) * 9 : 0;
  moth(ctx, { x: 540, y: 1030 + bob, s: 1.14, t, flap: 0.12 + 0.1 * Math.sin(t * 7), eyes, mouth, talk, red, look, feet: false });
  // Kartka z wygryzionymi dziurami
  sheet ??= Object.assign(document.createElement('canvas'), { width: W, height: 760 });
  const c = sheet.getContext('2d');
  c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, 760);
  c.save(); c.translate(540, 400); c.rotate(-0.03);
  K.box(c, -330, -300, 660, 720, 10, '#dccba4'); K.box(c, -342, -312, 660, 720, 10, C.paper);
  c.strokeStyle = 'rgb(21 17 14 / 0.6)'; c.lineWidth = 12; c.lineCap = 'round';
  for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(-280, -245 + i * 62); c.lineTo(i % 4 === 3 ? 60 : 262, -245 + i * 62); c.stroke(); }
  c.restore();
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < bites; i++) { const a = i * 2.4; const r = Math.sqrt(i) * 62; K.disc(c, 540 + Math.cos(a) * r * 1.25, 88 + Math.abs(Math.sin(a)) * r * 0.95, 66 * Math.min(1, bites - i), '#000'); }
  c.globalCompositeOperation = 'source-over';
  ctx.drawImage(sheet, 0, 1120 + bob * 0.3);
  for (const q of [-1, 1]) K.box(ctx, 540 + q * 300 - 32, 1290 + bob * 0.5, 64, 96, 32, PEOPLE.ja.furDark);
  // Lecą okruszki, czyli litery
  if (munch) for (let i = 0; i < 16; i++) {
    const x = ((t * 1.5 + i / 16) % 1);
    const q = rnd(i + Math.floor(t * 1.5 + i / 16) * 31);
    const a = -Math.PI / 2 + (q - 0.5) * 2.6;
    ctx.save(); ctx.translate(540 + Math.cos(a) * 460 * x, 1150 + Math.sin(a) * 420 * x + 560 * x * x); ctx.rotate(q * 9 + x * 5);
    K.text(ctx, 'AŻKOĘMBŁSRWZPTIN'[i], { cap: 46 * (1 - x * 0.5), wd: 90, cx: 0, y: 20, fill: i % 3 ? C.paper : C.gold });
    ctx.restore();
  }
  ctx.restore();
}

function bubble(ctx, t, id, rows, { x, y, w, tail, size = 78, color = C.paper, ink = C.ink, up = 1 }) {
  const l = SAY[id];
  const k = outBack(prog(t, l.from - 0.12, 0.25), 2);
  if (k <= 0.02) return;
  const words = l.text.toUpperCase().split(' ');
  const h = rows.length * (size + 34) + 66;
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.025); ctx.scale(k, k);
  K.poly(ctx, [[tail[0] - 46, up * (h / 2 - 14)], [tail[0] + 46, up * (h / 2 - 14)], [tail[1], up * (h / 2 + 84)]], color);
  K.box(ctx, -w / 2, -h / 2, w, h, 60, color);
  let n = 0;
  rows.forEach((c, i) => { K.text(ctx, words.slice(n, n + c).join(' '), { cap: size, width: w - 110, cx: 0, y: -h / 2 + 46 + size + i * (size + 34), fill: ink }); n += c; });
  ctx.restore();
}

function sceneEat(ctx, t) {
  const x = t - CUT.eat;
  eating(ctx, t, { bites: 1 + x * 6.5, munch: true, zoom: 1 + x * 0.02 });
  hud(ctx, t, clock(23 * 60 + 12 + x * 2));
  caption(ctx, 'zeruje', [[1, 160, 620], [1, 210]], { y: 330, t, hot: { 1: C.gold }, ext: C.orange });
}
function sceneMore(ctx, t) {
  const lie = t > SAY.klamie.from - 0.05;
  const roll = inOut(prog(t, SAY.jeszcze.to - 0.05, SAY.klamie.from - SAY.jeszcze.to));
  const x = t - SAY.klamie.from;
  eating(ctx, t, {
    bites: lerp(14, 27, roll), munch: roll > 0.02 && !lie, zoom: lie ? 1.3 + 0.05 * outExpo(clamp(x / 0.5)) : 1.12, piles: lie ? 7 : 2,
    eyes: lie ? 'wide' : talkAt('jeszcze', t) ? 'open' : 'happy', mouth: lie ? 'wobble' : t < SAY.jeszcze.to ? 'talk' : 'munch', talk: talkAt('jeszcze', t), red: lie ? 0.9 : 0, look: [0, 0],
  });
  hud(ctx, t, clock(23 * 60 + 48 + roll * 239));
  if (!lie) bubble(ctx, t, 'jeszcze', [2, 1], { x: 540, y: 500, w: 880, tail: [60, 20], size: 96 });
  else caption(ctx, 'klamie', [[1, 250]], { y: 345, t, hot: { 0: C.gold }, ext: C.red });
}

/* ----- 5. Blok ----- */
const COLS = 7;
const ROWS = 9;
const CELL = [124, 116];
const HOME = [4, 4];
function sceneBlock(ctx, t) {
  K.fillAll(ctx, DEEP);
  const l = SAY.samotnie;
  const k = inOut(prog(t, CUT.block, 2.3));
  const z = Math.exp(lerp(Math.log(8.6), Math.log(1), k));
  const bx = (W - COLS * CELL[0]) / 2;
  const by = 760;
  const hx = bx + (HOME[0] + 0.5) * CELL[0];
  const hy = by + 40 + (HOME[1] + 0.5) * CELL[1];
  const wrong = SAY.blad.from;
  stars(ctx, t, 60, 1000);
  ctx.save();
  const pan = lerp(1, 0, k);
  ctx.translate(lerp(hx, 540, pan), lerp(hy, 980, pan)); ctx.scale(z, z); ctx.translate(-hx, -hy);
  // Dalsze bloki
  [[-180, 980, 300], [940, 900, 320], [-420, 1100, 330]].forEach(([x, y, w]) => { ctx.fillStyle = '#181a47'; ctx.fillRect(x, y, w, 1500); });
  ctx.fillStyle = '#2b2d70'; ctx.fillRect(bx - 34, by, COLS * CELL[0] + 68, 1700);
  ctx.fillStyle = '#35388a'; ctx.fillRect(bx - 50, by - 22, COLS * CELL[0] + 100, 34);
  ctx.fillStyle = '#2b2d70'; ctx.fillRect(bx + 110, by - 110, 120, 90);
  ctx.strokeStyle = '#35388a'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(bx + 620, by - 20); ctx.lineTo(bx + 620, by - 190); ctx.moveTo(bx + 580, by - 160); ctx.lineTo(bx + 660, by - 160); ctx.moveTo(bx + 592, by - 130); ctx.lineTo(bx + 648, by - 130); ctx.stroke();
  for (let r = 0; r < ROWS + 2; r++) for (let c = 0; c < COLS; c++) {
    const home = c === HOME[0] && r === HOME[1];
    const i = r * COLS + c;
    const at = wrong + 0.02 + rnd(i + 3) * 0.5;
    const lit = home || (t > at && rnd(i + 60) < 0.88);
    const x = bx + c * CELL[0] + 16; const y = by + 40 + r * CELL[1] + 12;
    const [w, h] = [CELL[0] - 32, CELL[1] - 30];
    const pop = home ? 1 : 1 + 0.3 * pulse(t - at, 0.3);
    if (lit) { glow(ctx, x + w / 2, y + h / 2, 130, '#ffc24d', home ? 0.5 : 0.35); }
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(pop, pop);
    K.box(ctx, -w / 2, -h / 2, w, h, 6, lit ? ['#ffd36b', '#ffc24d', '#ffdf94'][i % 3] : '#1a1b4c');
    if (lit) {
      ctx.save(); ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w, h); ctx.clip();
      const who = home ? 'ja' : ['zosia', 'bartek', 'hania', 'leon', 'ja'][Math.floor(rnd(i + 90) * 5)];
      moth(ctx, { x: 0, y: 4 + Math.sin(t * 3 + i) * 1.5, s: 0.115, who, t: t + i, flap: 0.25 + 0.2 * Math.sin(t * 7 + i), eyes: home && t > wrong ? 'wide' : 'open', look: home && t > wrong ? [Math.sin(t * 9), 0] : [0, 0.6] });
      ctx.restore();
    }
    ctx.fillStyle = lit ? '#b9772a' : '#25276a'; ctx.fillRect(-2, -h / 2, 4, h); ctx.fillRect(-w / 2 - 6, h / 2, w + 12, 7);
    ctx.restore();
  }
  ctx.restore();
  hud(ctx, t, clock(3 * 60 + 52));
  caption(ctx, 'samotnie', [[2, 112, 620], [1, 130, 620], [2, 96, 480], [1, 128, 820]], { y: 296, gap: 20, t, until: wrong - 0.06, hot: { 5: C.gold }, ext: C.indigo });
  caption(ctx, 'blad', [[1, 290, 900]], { y: 335, t, fill: C.red, ext: C.paper });
}

/* ----- 6. Stado, które układa się w ranking ----- */
const BARS = [['zosia', 26], ['bartek', 22], ['ja', 17], ['hania', 12], ['leon', 7]];
const SWARM = BARS.flatMap(([who, n], c) => Array.from({ length: n }, (_, j) => ({ who, c, j })));
function skyline(ctx, shift, color, base, seed, lit = true) {
  for (let i = -1; i < 9; i++) {
    const w = 190; const x = i * w - (((shift % (w * 8)) + w * 8) % (w * 8)); const xx = x < -w ? x + w * 9 : x;
    const k = Math.round((xx + shift) / w); const h = 200 + 260 * rnd(seed + ((k % 8) + 8) % 8);
    ctx.fillStyle = color; ctx.fillRect(xx, base - h, w - 16, h + 900);
    if (lit) for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) if (rnd(seed + r * 7 + c * 3 + ((k % 8) + 8) % 8) > 0.45) K.box(ctx, xx + 24 + c * 46, base - h + 30 + r * 58, 28, 34, 3, '#ffc24d');
  }
}
function sceneSwarm(ctx, t) {
  K.fillAll(ctx, NIGHT);
  stars(ctx, t, 60, 1500);
  const form = SAY.rywalizuja.from - 0.1;
  const f = prog(t, form, 0.6);
  const moon = 1 - inOut(prog(t, form - 0.05, 0.5));
  if (moon > 0) { glow(ctx, 540, 1120, 760 * moon, '#ffd36b', 0.55); K.disc(ctx, 540, 1120, 330 * moon, '#ffe08a'); K.disc(ctx, 450, 1030, 52 * moon, '#f7cd66'); K.disc(ctx, 640, 1190, 74 * moon, '#f7cd66'); K.disc(ctx, 590, 980, 30 * moon, '#f7cd66'); }
  skyline(ctx, 0, '#0b0c27', 1800 + f * 300, 5);
  const x0 = t - CUT.swarm;
  SWARM.forEach(({ who, c, j }, i) => {
    const a = i * 2.399 + t * (1.5 + rnd(i) * 1.1);
    const R = (350 + 190 * rnd(i + 20)) * (1 + 0.08 * Math.sin(t * 3 + i));
    const up = outCubic(clamp((x0 - rnd(i + 50) * 0.7) / 1.25));
    const px = lerp(rnd(i + 70) * W, 540 + Math.cos(a) * R, up);
    const py = lerp(2050, 1120 + Math.sin(a) * R * 0.62, up);
    const gx = 540 + (c - 2) * 186 + (j % 2 ? 42 : -42);
    const gy = 1540 - Math.floor(j / 2) * 62;
    const k = outBack(clamp((t - form - 0.012 * j - c * 0.03) / 0.42), 1.3);
    const size = lerp(0.9 + 0.9 * (0.5 + 0.5 * Math.sin(a)), 1.02, clamp(k));
    speck(ctx, lerp(px, gx, k), lerp(py, gy, k), size, lerp(Math.sin(a) * 0.6, 0, clamp(k)), 0.45 + 0.45 * Math.sin(t * 22 + i), PEOPLE[who].cover);
  });
  BARS.forEach(([who, n], c) => {
    const k = spring(t - form - 0.45 - c * 0.06, 1.6, 5);
    if (k > 0.01) moth(ctx, { x: 540 + (c - 2) * 186, y: 1540 - Math.ceil(n / 2) * 62 - 34 - 20 * Math.abs(Math.sin(t * 5 + c)), s: 0.27 * k, who, t, flap: 0.5 + 0.4 * Math.sin(t * 16 + c), eyes: c ? 'open' : 'happy', mouth: c ? 'flat' : 'grin', look: c ? [-1, -0.3] : [0, 0] });
  });
  if (f > 0.5) K.crown(ctx, 540 - 372, 1540 - 13 * 62 - 86 - 20 * Math.abs(Math.sin(t * 5)), 0.3 * spring(t - form - 0.55, 2, 5));
  caption(ctx, 'stada', [[2, 104], [2, 120, 640], [2, 150, 760]], { y: 262, gap: 24, t, until: form, hot: { 4: C.gold, 5: C.gold }, ext: C.indigo });
  caption(ctx, 'rywalizuja', [[1, 90, 80], [1, 180]], { y: 232, gap: 20, t, hot: { 1: C.gold }, ext: C.pink });
}

/* ----- 7. Strona = punkt ----- */
function scenePage(ctx, t) {
  K.fillAll(ctx, C.orange);
  K.rays(ctx, 540, 1090, '#f27a47', t * 0.25);
  const x = t - CUT.page;
  const rate = 4.2;
  const beat = (x * rate) % 1;
  const flap = Math.sin(beat * Math.PI) ** 0.8;
  const n = 212 + Math.floor(x * rate + 0.5);
  moth(ctx, { x: 540, y: 1060 - flap * 46, s: 1.3, t, who: 'ja', flap: flap * 1.02, eyes: 'happy', mouth: 'grin', perk: 1 + flap * 0.12 });
  // Z każdym machnięciem odlatuje jedna strona i jeden punkt
  for (let i = 0; i < x * rate - 0.4; i++) {
    const a = (x - (i + 0.5) / rate) / 0.85;
    if (a < 0 || a > 1) continue;
    const q = i % 2 ? 1 : -1;
    ctx.save(); ctx.translate(540 + q * (250 + 330 * outCubic(a)), 1000 - 250 * outCubic(a) + 170 * a * a); ctx.rotate(q * (0.2 + a * 0.5));
    const s = Math.min(1, a * 7) * (1 - inCubic(prog(a, 0.7, 0.3))); ctx.scale(s, s);
    K.box(ctx, -66, -84, 132, 168, 8, C.paper); K.text(ctx, '+1', { cap: 72, wd: 90, cx: 0, y: 36, fill: C.ink });
    ctx.restore();
  }
  const pop = 1 + 0.07 * pulse(beat / rate, 0.25);
  ctx.save(); ctx.translate(540, 1555); ctx.scale(pop, pop);
  K.box(ctx, -330, -62, 660, 124, 62, C.ink);
  K.label(ctx, `${n} str. = ${n} pkt`, 0, 21, 60, C.gold, { font: 'Anybody', weight: 900, align: 'center' });
  ctx.restore();
  caption(ctx, 'punkt', [[2, 96], [1, 190], [2, 150, 780]], { y: 255, gap: 26, t, hot: { 3: C.gold, 4: C.gold }, ext: C.ink });
}

/* ----- 8. i 10. Wyścig ----- */
function dusk(ctx, t, speed, a = '#3b2a7e', b = '#e8567c', c = '#ffb35c') {
  const g = ctx.createLinearGradient(0, 0, 0, 1750);
  g.addColorStop(0, a); g.addColorStop(0.62, b); g.addColorStop(1, c);
  ctx.fillStyle = g; ctx.fillRect(-60, -60, W + 120, H + 120);
  K.disc(ctx, 800, 1290, 210, '#ffe08a');
  skyline(ctx, t * speed * 0.35, '#7c2f6c', 1560, 11, false);
  skyline(ctx, t * speed * 0.8 + 500, '#2a1650', 1760, 23);
  ctx.strokeStyle = 'rgb(255 246 228 / 0.55)'; ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) { const len = 120 + 260 * rnd(i); const x = W + 300 - ((rnd(i + 5) * 1900 + t * speed * (1.5 + rnd(i + 8))) % 1900); ctx.lineWidth = 3 + 5 * rnd(i + 3); const y = 700 + rnd(i + 30) * 850; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke(); }
}
function tag(ctx, x, y, who, pts, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.font = '900 46px Anybody'; const str = `${PEOPLE[who].name} ${pts} pkt`; const w = ctx.measureText(str).width + 64;
  K.box(ctx, -w / 2, -42, w, 84, 42, C.ink); K.label(ctx, str, 0, 16, 46, PEOPLE[who].cover === C.indigo ? '#a5a7ff' : PEOPLE[who].cover, { font: 'Anybody', weight: 900, align: 'center' });
  ctx.restore();
}
function sceneRace(ctx, t) {
  dusk(ctx, t, 1500);
  const l = SAY.zosia;
  const pass = l.words[3];
  const z = inOut(prog(t, l.words[1] - 0.25, pass - l.words[1] + 0.75));
  const after = t > pass + 0.15;
  const bx = 600 + Math.sin(t * 2.2) * 24 - 200 * inOut(prog(t, pass, 0.8)); const by = 1375 + Math.sin(t * 5) * 14;
  const zx = lerp(-330, 730, z) + Math.sin(t * 2.6) * 14; const zy = 1010 + Math.sin(t * 6 + 1) * 16;
  moth(ctx, { x: bx, y: by - 60, s: 0.72, r: 0.2, who: 'bartek', t, flap: 0.45 + 0.45 * Math.sin(t * 26), eyes: after ? 'wide' : 'open', look: after ? [1, -0.9] : [0.9, 0], mouth: after ? 'wobble' : 'smile', sweat: after ? 1 : 0 });
  tag(ctx, bx - 20, by + 205, 'bartek', 1180, 0.9);
  moth(ctx, { x: zx, y: zy - 40, s: 0.8, r: 0.26, who: 'zosia', t, flap: 0.45 + 0.5 * Math.sin(t * 31), eyes: after ? 'happy' : 'open', look: [1, 0.2], mouth: 'grin' });
  tag(ctx, zx - 30, zy + 240, 'zosia', Math.round(lerp(1120, 1196, inOut(prog(t, pass - 0.4, 0.8)))), 1);
  hud(ctx, t, 'Na żywo');
  caption(ctx, 'zosia', [[2, 128, 660], [1, 100, 560], [1, 128, 900], [1, 128, 660]], { y: 282, gap: 16, t, hot: { 1: '#ff9ed0', 4: '#b9bbff' }, ext: '#2a1650' });
}

function sceneFace(ctx, t) {
  K.fillAll(ctx, '#8385f5');
  const l = SAY.bartek;
  const x = t - CUT.face;
  const quiet = t - l.to;  // po kwestii zapada cisza, a powieka zaczyna drgać
  const tw = quiet > 0.12 ? Math.max(0, Math.sin(quiet * 46)) * (0.5 + 0.5 * Math.sin(quiet * 13)) * clamp(quiet * 3) : 0;
  K.rays(ctx, 540, 1120, '#8f91fa', 0.2);
  moth(ctx, { x: 540, y: 1180, s: 3.3 + x * 0.16, who: 'bartek', t: t * 0.4, wings: false, body: false, eyes: 'half', mouth: 'flat', look: [quiet > 0.25 ? 0.05 : 0, 0], twitch: tw, perk: 0.8, sweat: 0 });
  if (quiet > 0.3) { const d = prog(quiet, 0.3, 0.9); ctx.fillStyle = '#3f8ef0'; ctx.beginPath(); ctx.ellipse(880, lerp(880, 1330, inCubic(d)), 26, 42, 0, 0, TAU); ctx.fill(); }
  caption(ctx, 'bartek', [[2, 124], [3, 108, 640], [2, 140, 820]], { y: 262, gap: 24, t, ext: '#2a2c8f', hot: { 5: C.gold, 6: C.gold } });
}

function sceneRush(ctx, t) {
  const l = SAY.rusza;
  const x = t - CUT.rush;
  dusk(ctx, t, 4200, '#1c1650', '#c2386f', '#ff8a3c');
  const sh = [Math.sin(t * 61) * 7, Math.cos(t * 53) * 7];
  ctx.save(); ctx.translate(...sh);
  const zx = lerp(640, -500, inCubic(prog(t, l.from + 0.1, 0.95)));
  moth(ctx, { x: zx, y: 1000, s: 0.62, r: 0.2 - 0.9 * prog(t, l.from + 0.3, 0.7), who: 'zosia', t, flap: 0.5 + 0.45 * Math.sin(t * 30), eyes: 'wide', look: [1, 0.4], mouth: 'talk', talk: 1 });
  const by = 1010 + Math.sin(t * 11) * 20;
  const inn = spring(x, 1.3, 4);
  const bx = lerp(-500, 560, inn) + Math.max(0, prog(t, CUT.end - 0.32, 0.32)) ** 2 * 1300;
  // Smuga kartek
  for (let i = 0; i < 14; i++) { const k = (t * 2.3 + i / 14) % 1; ctx.save(); ctx.translate(bx - 120 - k * 900, 1230 + (rnd(i) - 0.5) * 420 * (0.3 + k)); ctx.rotate(k * 9 + i); K.box(ctx, -32, -42, 64, 84, 5, i % 3 ? C.paper : C.gold); ctx.restore(); }
  moth(ctx, { x: bx, y: by, s: 1.02, r: 0.2, who: 'bartek', t, flap: 0.5 + 0.55 * Math.sin(t * 44), eyes: 'wide', mouth: 'grin', look: [0.8, 0], sweat: 1, red: 0.6 });
  K.book3d(ctx, { cx: bx + 10, cy: by + 380 + Math.sin(t * 11 - 0.8) * 16, w: 380, h: 440, d: 190, ry: -0.55, rx: 0.12, rz: 0.12 + Math.sin(t * 9) * 0.04, s: 0.98, color: C.green, dark: '#0d6b49',
    front: (c, m) => { drawLine(c, layout('CHŁOPI', { cap: 96, width: 300 }), { x: 48, y: 150, fill: C.paper, map: m }); c.fillStyle = C.gold; c.fill(K.trace(K.circle(200, 285, 74), m)); drawLine(c, layout('1032 STR.', { cap: 38, width: 250 }), { x: 50, y: 410, fill: C.paper, map: m }); } });
  ctx.restore();
  caption(ctx, 'rusza', [[1, 200], [2, 200]], { y: 262, gap: 40, t, hot: { 2: C.gold }, ext: C.ink });
}

/* ----- 11. Finał i 12. zgaszone światło ----- */
const CREW = [['hania', 150, 575, 0.36], ['zosia', 330, 480, 0.42], ['ja', 540, 440, 0.5], ['bartek', 750, 480, 0.42], ['leon', 930, 575, 0.36]];
function sceneEnd(ctx, t) {
  const off = t > CUT.off;
  if (off) { lightsOut(ctx, t); return; }
  K.fillAll(ctx, '#232469');
  lamp(ctx, t, 1, { y: 95, s: 0.9, spread: 760, floor: 1900 });
  dust(ctx, t, 30);
  const x = t - CUT.end;
  CREW.forEach(([who, px, py, s], i) => {
    const k = outCubic(clamp((x - i * 0.07) / 0.75));
    const from = [[-300, 200], [-200, 1500], [540, -400], [1300, 1500], [1400, 200]][i];
    const wave = t > SAY.stado.from ? Math.abs(Math.sin((t - SAY.stado.from) * 6 + i * 0.7)) * 34 : Math.sin(t * 4 + i) * 8;
    moth(ctx, { x: lerp(from[0], px, k), y: lerp(from[1], py, k) - wave, s, who, t: t + i, flap: k < 1 ? 0.5 + 0.5 * Math.sin(t * 34 + i) : 0.3 + 0.3 * Math.sin(t * 9 + i * 1.3), eyes: (t + i * 0.37) % 2.1 < 0.1 ? 'shut' : t > SAY.stado.from ? 'happy' : 'open', mouth: t > SAY.stado.from ? 'grin' : 'smile' });
  });
  // Znak pisze się literami, które wyskakują po kolei
  const k = (980) / 408;
  const word = SAY.czytanko.from;
  const groups = LOGO_SHAPES.map(sh => { let m = Infinity; for (let i = 0; i < sh.length; i += 2) m = Math.min(m, sh[i]); return m; });
  const logo = (dx, dy, color) => {
    ctx.fillStyle = color;
    const wipe = outCubic(prog(t, word - 0.1, 0.5));
    ctx.save(); ctx.translate(dx, dy); ctx.beginPath(); ctx.rect(0, 560, 60 + 1000 * wipe, 420); ctx.clip();
    const bounce = 1 + 0.06 * pulse(t - word - 0.35, 0.4);
    ctx.translate(540, 800); ctx.scale(bounce, bounce); ctx.translate(-540, -800);
    ctx.fill(K.trace(LOGO_SHAPES, (a, b) => [50 + (a - 2) * k, 640 + (b + 98) * k])); ctx.restore();
  };
  if (groups.length) { for (let i = 6; i > 0; i--) logo(i * 2.2, i * 2.2, C.orange); logo(0, 0, C.paper); }
  const swap = SAY.stado.from - 0.1;
  caption(ctx, 'liga', [[2, 126, 860], [2, 126, 860]], { y: 1040, gap: 36, t, until: swap, ext: C.indigo });
  caption(ctx, 'stado', [[1, 126, 620], [2, 140, 860]], { y: 1020, gap: 40, t, fill: C.gold, ext: '#8a3a12' });
  const s = outBack(prog(t, SAY.liga.to - 0.15, 0.35)) * (1 + 0.04 * pulse((t * 2.1) % 1, 0.6));
  ctx.save(); ctx.translate(540, 1455); ctx.scale(s, s); K.box(ctx, -285, -56, 570, 112, 56, C.orange); K.label(ctx, 'czytanko.com', 0, 19, 60, C.paper, { weight: 700, align: 'center' }); ctx.restore();
}
function lightsOut(ctx, t) {
  K.fillAll(ctx, '#07071a');
  lamp(ctx, t, 0, { y: 95, s: 0.9 });
  const lie = SAY.klamie2.from;
  const bye = t > DURATION - 0.3;
  const open = prog(t, CUT.off + 0.3, 0.05);
  if (!open || bye) return;
  const talk = talkAt('jeszcze2', t);
  CREW.forEach(([, px, py, s], i) => {
    const me = i === 2;
    if (!me && t < CUT.off + 0.42 + i * 0.05) return;
    if ((t + i * 0.41) % 1.9 < 0.09) return;
    for (const q of [-1, 1]) {
      const toMe = [(540 - px) / 420, me ? 0 : -0.1];
      const look = t > lie ? [0, 0] : talk || t > SAY.jeszcze2.from ? (me ? [0, 0.2] : toMe) : [Math.sin(t * 2 + i), 0];
      const R = (me ? 52 : 46) * s * 1.5;
      const ex = px + q * 54 * s * 1.5;
      K.disc(ctx, ex, py + 60, R, '#fffdf6'); K.disc(ctx, ex + look[0] * R * 0.42, py + 60 + look[1] * R * 0.4, R * 0.5, '#07071a');
    }
  });
  if (t < lie - 0.05) bubble(ctx, t, 'jeszcze2', [2, 1], { x: 540, y: 905, w: 800, tail: [0, 0], size: 92, up: -1 });
  caption(ctx, 'klamie2', [[1, 250]], { y: 830, t, fill: C.gold, ext: C.red });
}

const SCENES = [[0, sceneIntro], [CUT.day, sceneDay], [CUT.eat, sceneEat], [CUT.more, sceneMore], [CUT.block, sceneBlock], [CUT.swarm, sceneSwarm], [CUT.page, scenePage], [CUT.race, sceneRace], [CUT.face, sceneFace], [CUT.rush, sceneRush], [CUT.end, sceneEnd]];
export function draw(ctx, sec) {
  const t = clamp(sec, 0, DURATION - 1e-4);
  const i = SCENES.findLastIndex(([from]) => t >= from);
  ctx.save();
  // Lekki dobieg kamery po każdym cięciu
  const z = 1 + 0.07 * (1 - outExpo(clamp((t - SCENES[i][0]) / 0.45))) * (i ? 1 : 0);
  ctx.translate(540, 960); ctx.scale(z, z); ctx.translate(-540, -960);
  SCENES[i][1](ctx, t);
  ctx.restore();
}
