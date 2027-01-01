import { paletteOf } from '../js/wrapped/palette.js';
import * as K from './kit.js';
import { LOGO } from './znak.js';

/* ----------------- Reklama: sceny ----------------- */
// Czas liczymy w uderzeniach muzyki: 1 uderzenie = 14 klatek przy 30 kl./s (128,6 BPM), całość 56 uderzeń.
const { C, W, H, TAU, clamp, lerp, prog, spring, pulse, outExpo, outCubic, inCubic, inOut, outBack, text, layout, drawLine } = K;
export const BEAT = 14 / 30;
export const BEATS = 56;
const LATE = 4;  // podium i finał mają własny zegar, cofnięty o takt dołożony w wyścigu
const END = BEATS - LATE;
export const DURATION = BEATS * BEAT;
const T = Object.fromEntries(['orange', 'pink', 'indigo', 'amber', 'green', 'teal'].map(k => [k, paletteOf(C[k]).colors]));
const CONFETTI = [C.pink, C.indigo, C.gold, C.green, C.orange, C.paper];
const LOGO_SHAPES = K.flatten(LOGO, 5);

// Napis rozwijający się w górę z linii pisma; litery przy tym zmieniają szerokość
const rise = (b, from, cap, len = 0.5) => cap * outBack(prog(b, from, len), 1.6);
const shake = (b, hits, amp = 16) => hits.reduce(([x, y], h) => { const k = pulse(b - h, 0.45) * amp; return [x + Math.sin((b - h) * 60) * k, y + Math.cos((b - h) * 47) * k]; }, [0, 0]);

/* ----- 1. Przewijanie ----- */
const ROW = 236;
const POST = 620;
const CYCLE = ROW * 2 + POST;
const SWIPE = 0.42;  // kciuk rusza tuż przed uderzeniem, ekran staje na nim
const scrollAt = b => [0, 1, 2, 3].reduce((sum, k) => sum + CYCLE * outExpo(prog(b, k - SWIPE, 1)), 0);

const POSTS = [
  { bg: C.pink, art(ctx, b) {  // kot
    const cat = new Path2D('M6 45c-5-9-2-21 3-27C7 14 6 8 7 0l6.500 5h5L25 0c1 8 0 13-2 17 5 6 8 18 5 28z');
    ctx.translate(480, 0); ctx.scale(8.6, 8.6); ctx.translate(-16, 7); ctx.fillStyle = C.ink; ctx.fill(cat);
    K.disc(ctx, 12.6, 11, 1.8, C.gold); K.disc(ctx, 19.4, 11, 1.8, C.gold);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(27, 43); ctx.quadraticCurveTo(38, 42, 34 + Math.sin(b * 3) * 3, 24); ctx.stroke();
  } },
  { bg: C.indigo, art(ctx, b) { K.heart(ctx, 480, 245, 330 * (1 + 0.1 * pulse(b % 1, 0.6)), C.paper, -0.12); K.heart(ctx, 760, 130, 120, C.pink, 0.25); K.heart(ctx, 205, 340, 90, C.pink, -0.3); } },
  { bg: C.amber, art(ctx) {  // pizza
    ctx.translate(480, 30); ctx.rotate(0.14);
    K.poly(ctx, [[-235, 60], [235, 60], [0, 470]], C.gold); K.box(ctx, -262, 10, 524, 88, 44, '#a5480f');
    [[-90, 160, 46], [80, 150, 52], [0, 275, 44]].forEach(([x, y, r]) => K.disc(ctx, x, y, r, C.red));
  } },
  { bg: C.teal, art(ctx, b) {  // zachód słońca
    K.disc(ctx, 480, 290, 190, C.gold);
    [0, 1, 2].forEach(i => { ctx.fillStyle = [T.teal.soft, T.teal.deep, C.ink][i]; ctx.beginPath(); ctx.moveTo(-20, 560); for (let x = -20; x <= 980; x += 20) ctx.lineTo(x, 330 + i * 62 + Math.sin(x / 70 + i * 2 + b * 2) * 14); ctx.lineTo(980, 560); ctx.fill(); });
  } },
];

function feed(ctx, b) {
  K.fillAll(ctx, C.paper);
  const S = scrollAt(b) + 2 * CYCLE;
  const v = (scrollAt(b + 0.02) - scrollAt(b - 0.02)) / CYCLE;  // tempo przewijania ściska fale na literach
  const first = Math.floor((S - 300) / CYCLE);
  for (let c = first; c < first + 4; c++) {
    const top = c * CYCLE - S + 120;
    [0, 1].forEach(q => {
      const y = top + ROW * q + 214;
      if (y < -60 || y > H + 260) return;
      const L = layout('PRZEWIJASZ', { cap: 190, width: 980, mod: i => Math.sin(b * 3.2 + i * 0.75 + (c * 2 + q) * 1.1) * 42 * (1 - clamp(v * 6)) });
      drawLine(ctx, L, { x: 50, y, fill: C.ink });
    });
    const post = POSTS[((c % 4) + 4) % 4];
    const y = top + ROW * 2 + 34;
    if (y > H || y < -POST) continue;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(50, y, 980, 552, 52); ctx.clip();
    ctx.fillStyle = post.bg; ctx.fillRect(0, y, W, 560);
    ctx.save(); ctx.translate(60, y + 45); post.art(ctx, b); ctx.restore();
    ctx.restore();
  }
}

function swipeThumb(ctx, b) {
  // Każde machnięcie: z dołu w górę razem z ekranem, potem spokojny powrót
  const k = Math.floor(b + SWIPE);
  const x = b + SWIPE - k;
  const up = outExpo(clamp(x / 0.42));
  const back = inOut(clamp((x - 0.5) / 0.5));
  const go = up * (1 - back);
  K.thumb(ctx, { x: 770 - go * 60, y: lerp(1420, 850, go), s: 1.02, r: lerp(0.1, -0.24, go), bend: lerp(0.2, -0.24, go), face: 'bored', band: false, b });
}

function sceneFeed(ctx, b) {
  feed(ctx, b);
  swipeThumb(ctx, b);
}

/* ----- 2. Trening ----- */
function phone(ctx, x, y, r, b) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(r);
  K.box(ctx, -98, -185, 196, 370, 34, C.ink);
  ctx.beginPath(); ctx.roundRect(-84, -170, 168, 340, 22); ctx.clip();
  ctx.fillStyle = C.paper; ctx.fillRect(-90, -180, 180, 360);
  const s = (scrollAt(b % 1) / CYCLE) * 190 + Math.floor(b) * 190;
  for (let i = -1; i < 4; i++) { const yy = -170 + i * 190 - (s % 190); K.box(ctx, -70, yy + 12, 140, 120, 14, [C.pink, C.amber, C.green][(((i + Math.floor(s / 190)) % 3) + 3) % 3]); K.box(ctx, -70, yy + 144, 90, 14, 7, C.ink); K.heart(ctx, 52, yy + 152, 30, C.red); }
  ctx.restore();
}

function sceneTraining(ctx, b) {
  K.fillAll(ctx, C.indigo);
  K.rays(ctx, W / 2, 1330, '#585be0', b * 0.05);
  const ext = [12, 12, C.ink];
  text(ctx, 'TWÓJ KCIUK', { cap: 176, width: 940, y: 440, fill: C.paper, ext, mod: i => Math.sin(b * 3 + i) * 10 });
  text(ctx, 'TRENUJE', { cap: rise(b, 4.9, 236), width: 940, y: 736, fill: C.gold, ext });
  text(ctx, 'CAŁY DZIEŃ', { cap: rise(b, 5.9, 176), width: 940, y: 984, fill: C.paper, ext });
  // Kciuk wyciska sztangę z telefonów, w rytm
  const lift = b < 7.55 ? 0.5 - 0.5 * Math.cos((b - 0.5) * TAU) : lerp(0.5 - 0.5 * Math.cos(7.05 * TAU), 2.6, inCubic(prog(b, 7.55, 0.45)));
  const late = 0.5 - 0.5 * Math.cos((Math.min(b, 7.55) - 0.64) * TAU);
  const tip = 1330 - Math.min(lift, 1.15) * 130;
  const bar = tip - (lift > 1.15 ? (lift - 1.15) * 900 : 0);
  const sag = (lift - late) * 95;
  ctx.strokeStyle = C.ink; ctx.lineWidth = 26; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(95, bar + sag); ctx.quadraticCurveTo(540, bar - sag - 12, 985, bar + sag); ctx.stroke();
  const press = clamp(1 - lift);
  K.thumb(ctx, { x: 540, y: tip, s: 1.02, sx: 1 + press * 0.07, sy: 1 - press * 0.05, bend: Math.sin(b * Math.PI) * 0.05, face: b > 7.55 ? 'happy' : 'strain', b });
  [[185, -1], [895, 1]].forEach(([x, q]) => phone(ctx, x, bar + sag * 0.9 + 6, q * (0.05 + sag * 0.0016), b));
  // Pot
  for (let i = 0; i < 9; i++) {
    const t0 = 4 + (i % 4) + K.rnd(i) * 0.3;
    const x = b - t0;
    if (x < 0 || x > 1) continue;
    const q = i % 2 ? 1 : -1;
    const px = 540 + q * (170 + x * (150 + 120 * K.rnd(i + 9)));
    const py = 1440 - x * 330 + x * x * 420;
    ctx.fillStyle = '#c9d9ff'; ctx.beginPath(); ctx.ellipse(px, py, 15, 24, q * 0.6, 0, TAU); ctx.fill();
  }
}

/* ----- 3. Czas na zawody ----- */
// Trzy rzędy tego samego słowa; rosnący rząd zgniata pozostałe
function accordion(ctx, str, b, from, colors) {
  const x = b - from;
  const hot = [1, 0, 2, 1][Math.min(3, Math.floor(x * 4))];
  const prev = [2, 1, 0, 2][Math.min(3, Math.floor(x * 4))];
  const k = outExpo(clamp((x * 4) % 1));
  const weight = [0, 1, 2].map(i => lerp(prev === i ? 2.6 : 1, hot === i ? 2.6 : 1, k));
  const sum = weight[0] + weight[1] + weight[2];
  let y = 70;
  weight.forEach((w, i) => {
    const h = ((H - 140) * w) / sum;
    const cap = h - 44;
    y += h;
    const L = layout(str, { cap: Math.min(cap, 560), width: 1000 });
    ctx.save();
    ctx.translate(0, y - 22);
    ctx.scale(1, cap / L.cap);
    drawLine(ctx, L, { x: 40, fill: w > 1.8 ? colors[1] : colors[0] });
    ctx.restore();
  });
}

function sceneReady(ctx, b) {
  if (b < 9) { K.fillAll(ctx, C.pink); accordion(ctx, 'CZAS', b, 8, [C.ink, C.paper]); return; }
  if (b < 10) { K.fillAll(ctx, C.amber); accordion(ctx, 'NA', b, 9, [C.ink, C.paper]); return; }
  K.fillAll(ctx, C.ink);
  K.rays(ctx, W / 2, 1180, '#2e2620', b * 0.16);
  const [sx, sy] = shake(b, [10, 11], 22);
  ctx.save(); ctx.translate(sx, sy);
  const big = 1 + 0.05 * pulse(b - 11, 0.5);
  ctx.translate(540, 600); ctx.scale(big, big); ctx.translate(-540, -600);
  text(ctx, 'ZAWODY', { cap: rise(b, 9.95, 430, 0.45), width: 960, y: 790, fill: C.gold, ext: [22, 22, C.pink], mod: i => Math.sin(b * 6.28 + i * 1.1) * 22 });
  ctx.restore();
  const go = outExpo(prog(b, 10, 0.7));
  K.tape(ctx, 'STRONA ZA STRONĄ', lerp(1980, 1190, go), -0.13, b * 170, { h: 130, bg: C.indigo, fg: C.paper });
  const up = spring(b - 10.1, 1.1, 4);
  K.thumb(ctx, { x: 540, y: lerp(2100, 930, up) - 40 * pulse(b - 11, 0.5), s: 1.05, r: Math.sin(b * Math.PI) * 0.06, bend: Math.sin(b * Math.PI) * 0.1, face: 'focus', b });
  K.tape(ctx, 'KARTKA ZA KARTKĄ', lerp(2150, 1560, go), 0.1, -b * 170, { h: 130, bg: C.gold, fg: C.ink });
}

/* ----- 4. PRZEWIJASZ → PRZEWRACASZ ----- */
const WIDE = 960;
function scenePun(ctx, b) {
  K.fillAll(ctx, C.paper);
  const top = lerp(900, 660, inOut(prog(b, 15.6, 0.45)));
  const A = layout('PRZEWIJASZ', { cap: 200, width: WIDE });
  const B = layout('PRZEWRACASZ', { cap: 200, width: WIDE });
  const move = spring(b - 13.25, 1.3, 5);
  const wave = pulse(b - 15, 0.6) * 46;
  const items = [];
  const style = new Map();
  const add = (it, m = {}) => { items.push(it); style.set(it, m); };
  const mixed = (a, c) => ({ ...a, x: lerp(a.x, c.x, move), a: lerp(a.a, c.a, move), w: lerp(a.w, c.w, move) });
  const hop = i => -Math.abs(Math.sin(clamp((b - 15 - i * 0.045) / 0.5) * Math.PI)) * wave * 1.4;
  for (let i = 0; i < 5; i++) add(mixed(A.items[i], B.items[i]), { y: hop(i) });
  for (let i = 7; i < 10; i++) add(mixed(A.items[i], B.items[i + 1]), { y: hop(i + 1) });
  // I, J wylatują po pstryknięciu
  [5, 6].forEach((i, q) => {
    const x = Math.max(0, b - 13 - q * 0.06) * BEAT;
    if (x < 1.2) add(A.items[i], { x: (q ? 420 : -330) * x, y: -3100 * x + 700 * x * x, r: (q ? 9 : -8) * x });
  });
  // R, A, C spadają na swoje miejsce
  [5, 6, 7].forEach((i, q) => {
    const x = b - (13.65 + q * 0.5);
    if (x < 0) return;
    const land = clamp(x / 0.35);
    const squash = pulse(x - 0.35, 0.35) * 0.3;
    add(B.items[i], { y: lerp(-1300, 0, land * land) + squash * 90 + hop(i), sx: 1 + squash, sy: 1 - squash, r: (1 - land) * (q - 1) * 0.5, fill: C.orange, ext: C.ink });
  });
  const inn = b < 12.4 ? outBack(prog(b, 12, 0.4), 2.4) : 1;
  ctx.save(); ctx.translate(540, top - 100); ctx.scale(inn, inn); ctx.translate(-540, 100 - top);
  drawLine(ctx, { items, width: WIDE }, { x: 60, y: top, fill: C.ink, letter: it => style.get(it) });
  ctx.restore();

  // KARTKI: litery obracają się jak kartki
  if (b > 15.9) {
    text(ctx, 'KARTKI', {
      cap: rise(b, 15.95, 470), width: WIDE, y: 1200, fill: C.orange, ext: [20, 20, C.ink],
      letter: it => { const x = clamp((b - 17 - it.i * 0.1) / 0.55); return { sx: x > 0 && x < 1 ? Math.max(0.03, Math.abs(Math.cos(x * Math.PI))) : 1 }; },
    });
  }
  // Kciuk: pstryka litery, potem łapie róg kartki
  if (b < 15.6) {
    const flick = outExpo(prog(b, 12.88, 0.2)) * (1 - inOut(prog(b, 13.15, 0.5)));
    const inn2 = spring(b - 12.05, 1, 4.5);
    const out = inCubic(prog(b, 14.9, 0.6));
    K.thumb(ctx, { x: 610, y: lerp(2200, 1180, inn2) - flick * 200 + out * 1100, s: 0.98, r: lerp(0.06, -0.06, flick), bend: lerp(0.24, -0.16, flick), face: b > 13.2 ? 'happy' : 'focus', b });
  } else {
    const grab = outCubic(prog(b, 16.7, 0.8));
    K.thumb(ctx, { x: lerp(1300, 905, grab), y: lerp(2150, 1400, grab), s: 0.95, r: lerp(0.3, 0.02, grab), bend: -0.16, face: 'focus', b });
  }
}

/* ----- 5. Strona = punkt ----- */
const flipsDone = b => (b < 20 ? 0 : b < 22 ? (b - 20) * 2 : b < 24 ? 4 + (b - 22) * 4 : 12 + (Math.min(b, 25.75) - 24) * 9);
function coverArt(title, author, bg, shape, fg, w, h, kind) {
  return (ctx, map) => {
    if (kind === 'planet') { ctx.fillStyle = shape; ctx.fill(K.trace(K.circle(w * 0.56, h * 0.575, w * 0.36), map)); ctx.fillStyle = bg; ctx.fill(K.trace(K.circle(w * 0.66, h * 0.49, w * 0.11), map)); ctx.fillStyle = fg; ctx.fill(K.trace(K.circle(w * 0.2, h * 0.36, w * 0.045), map)); }
    const size = w * 0.8;
    const L = layout(title, { cap: w * 0.25, width: size });
    drawLine(ctx, L, { x: w * 0.12, y: h * 0.25, fill: fg, map });
    const M = layout(author, { cap: w * 0.056, width: w * 0.74 });
    drawLine(ctx, M, { x: w * 0.12, y: h * 0.94, fill: fg, map });
  };
}

function scenePoints(ctx, b) {
  K.fillAll(ctx, C.amber);
  K.rays(ctx, W / 2, 1180, '#f6b21f', b * 0.06);
  const [sx, sy] = shake(b, [26], 26);
  ctx.save(); ctx.translate(sx, sy);
  const ext = [16, 16, C.paper];
  if (b < 22) {
    text(ctx, 'STRONA', { cap: b < 20 ? 270 : 270 + 26 * pulse(b - 20, 0.5), width: 940, y: 560, ext });
    text(ctx, '= PUNKT', { cap: rise(b, 20.95, 250), width: 940, y: 860, ext });
  } else {
    const n = b >= 25.75 ? 340 : Math.round(340 * prog(b, 22, 3.75) ** 1.7);
    const jump = 1 + 0.1 * pulse(b - 26, 0.6) + 0.02 * pulse((b * 4) % 1, 0.9) * (b < 25.75 ? 1 : 0);
    ctx.save(); ctx.translate(540, 560); ctx.scale(jump, jump); ctx.translate(-540, -560);
    text(ctx, String(n), { cap: 330 * (b < 22.3 ? outBack(prog(b, 22, 0.3)) : 1), ...(n > 99 ? { width: 920 } : { wd: 128 }), y: 600, ext });
    ctx.restore();
    // STRON przekręca się na PUNKTÓW: ta sama liczba, nowe znaczenie
    const turn = prog(b, 25.8, 0.4);
    const word = turn < 0.5 ? 'STRON' : 'PUNKTÓW';
    const cap = 176 * Math.abs(Math.cos(turn * Math.PI)) * (b < 22.5 ? outBack(prog(b, 22.1, 0.4)) : 1);
    ctx.save(); ctx.translate(0, 770);
    text(ctx, word, { cap, width: turn < 0.5 ? 700 : 900, y: cap / 2, fill: turn < 0.5 ? C.ink : C.paper, ext: [12, 12, turn < 0.5 ? C.paper : C.ink] });
    ctx.restore();
  }
  // Książka
  const close = prog(b, 25.7, 0.3);
  if (b < 26) {
    const p = flipsDone(b);
    const now = Math.floor(p);
    const flips = [];
    const long = b < 22 ? 0.85 : b < 24 ? 2.1 : 3.4;  // ile kartek naraz jest w powietrzu
    for (let i = Math.max(0, now - 5); i <= now; i++) { const k = (p - i) / long; if (k > 0 && k < 1) flips.push(inOut(k)); }
    const beat = pulse((b * 2) % 1, 0.5) * 10;
    K.openBook(ctx, { flips, left: 0.15 + 0.7 * prog(b, 20, 6), cover: C.orange, cx: 540, cy: 1330 + beat, rx: -0.86, rz: -0.05, s: 1.06 * (1 - close * 0.25), f: 1900 });
    // Punkty wyskakują z książki
    for (let i = 0; i < now; i++) {
      const at = i < 4 ? 20 + i / 2 : i < 12 ? 22 + (i - 4) / 4 : 24 + (i - 12) / 9;
      const x = (b - at - 0.3) * BEAT;
      if (x < 0 || x > 0.75) continue;
      const q = K.rnd(i + 3) - 0.5;
      const k = x / 0.75;
      ctx.save(); ctx.translate(540 + q * 820 * outCubic(k), 1230 - 330 * outCubic(k)); ctx.rotate(q * 0.7);
      const s = Math.sin(Math.min(1, k * 1.15) * Math.PI) ** 0.5 || 0;
      ctx.scale(s, s); K.disc(ctx, 0, 0, 62, i % 2 ? C.ink : C.paper);
      text(ctx, '+1', { cap: 50, wd: 90, cx: 0, y: 25, fill: i % 2 ? C.gold : C.ink });
      ctx.restore();
    }
    const fl = p % 1;
    const down = inCubic(prog(b, 25.5, 0.4));
    K.thumb(ctx, { x: 890 - 130 * Math.sin(fl * Math.PI), y: 1490 - 70 * Math.sin(fl * Math.PI) + down * 800, s: 0.66, r: -0.42, bend: lerp(0.1, -0.3, fl), face: b > 24 ? 'strain' : 'focus', b });
  } else {
    const pop = spring(b - 26, 1.4, 5);
    const ry = -0.42 + 0.5 * Math.exp(-3 * (b - 26)) * Math.cos((b - 26) * 5) + Math.sin(b * 1.5) * 0.06;
    K.burst(ctx, (b - 26) * BEAT, 540, 1250, { n: 110, seed: 4, colors: [C.pink, C.indigo, C.paper, C.orange, C.ink], speed: 3300 });
    K.book3d(ctx, { cx: 530, cy: 1240, w: 440, h: 620, d: 84, s: 1.05 * lerp(1.35, 1, pop), ry, rx: 0.1, rz: -0.06, color: C.indigo, dark: T.indigo.deep, front: coverArt('SOLARIS', 'STANISŁAW LEM', C.indigo, C.gold, C.paper, 440, 620, 'planet') });
  }
  ctx.restore();
}

/* ----- 6. Wyścig ----- */
const PEOPLE = [
  { id: 'zosia', name: 'Zosia', color: C.pink, books: [416, 288, 352, 474] },
  { id: 'bartek', name: 'Bartek', color: C.indigo, books: [512, 304, 364] },
  { id: 'hania', name: 'Hania', color: C.green, books: [340, 264, 176] },
  { id: 'leon', name: 'Leon', color: C.teal, books: [298, 222] },
  { id: 'ty', name: 'Ty', color: C.orange, books: [340] },
];
// Kto, kiedy i za co dostaje punkty (strony jak w js/sample.js)
const READS = [
  { at: 30, id: 'ty', title: 'BIEGUNI', pages: 456, bg: C.gold, fg: C.ink },
  { at: 32, id: 'ty', title: 'DIUNA', pages: 784, bg: C.red, fg: C.paper },
  { at: 36, id: 'zosia', title: 'LALKA', pages: 890, bg: C.paper, fg: C.ink },
  { at: 42, id: 'ty', title: 'CHŁOPI', pages: 1032, bg: C.green, fg: C.paper },
];
const booksAt = (p, t) => [...p.books, ...READS.filter(r => r.id === p.id && t >= r.at).map(r => r.pages)];
const sum = list => list.reduce((a, c) => a + c, 0);
const rankAt = (id, t) => PEOPLE.map(p => [p.id, sum(booksAt(p, t))]).sort((a, c) => c[1] - a[1]).findIndex(([x]) => x === id);
// Miejsce w tabeli jako liczba płynna: każda zmiana to osobna sprężyna
function slotAt(id, b) {
  let s = rankAt(id, 0);
  READS.forEach(r => { const d = rankAt(id, r.at) - rankAt(id, r.at - 0.01); if (d) s += d * spring(b - r.at - 0.12, 1.05, 4.2); });
  return s;
}
const pointsAt = (p, b) => sum(p.books) + READS.filter(r => r.id === p.id).reduce((a, r) => a + r.pages * outCubic(prog(b, r.at, 0.7)), 0);

const ROW_H = 150;
const ROW_STEP = 170;
const ROWS_Y = 690;
function raceRow(ctx, p, b, top) {
  const mine = p.id === 'ty';
  const pts = pointsAt(p, b);
  const rank = rankAt(p.id, b - 0.25) + 1;
  K.box(ctx, 0, 0, 960, ROW_H, 38, p.color);
  text(ctx, String(rank), { cap: 62, wd: 110, cx: 58, y: 90, fill: C.ink });
  K.disc(ctx, 152, 60, 43, C.ink);
  K.disc(ctx, 152, 60, 38, mine ? C.gold : p.color);
  if (mine) { ctx.save(); ctx.beginPath(); ctx.arc(152, 60, 38, 0, TAU); ctx.clip(); K.thumb(ctx, { x: 152, y: 32, s: 0.2, b, face: rank === 1 ? 'happy' : 'focus' }); ctx.restore(); } else K.label(ctx, p.name[0], 152, 75, 42, C.ink, { font: 'Anybody', weight: 900, align: 'center' });
  K.label(ctx, p.name, 216, 76, 48, C.ink, { font: 'Anybody', weight: 900 });
  K.label(ctx, `${Math.round(pts)} pkt`, 926, 76, 48, C.ink, { font: 'Anybody', weight: 900, align: 'right' });
  // Pasek z kawałkami: jedna książka = jeden kawałek
  ctx.save();
  ctx.beginPath(); ctx.roundRect(28, 112, 904, 22, 11); ctx.clip();
  ctx.fillStyle = 'rgb(21 17 14 / 0.2)'; ctx.fillRect(28, 112, 904, 22);
  let x = 28;
  let left = pts;
  booksAt(p, b).forEach((n, i) => { const w = (Math.min(n, left) / top) * 904; left -= n; if (w > 0) { ctx.fillStyle = i % 2 ? 'rgb(21 17 14 / 0.6)' : C.ink; ctx.fillRect(x, 112, Math.max(0, w - 4), 22); } x += w; });
  ctx.restore();
}

function notification(ctx, b) {
  const k = spring(b - 36.35, 1.2, 5.5) - inCubic(prog(b, 38.75, 0.3));
  if (k <= 0) return;
  ctx.save(); ctx.translate(540, lerp(-260, 130, k)); ctx.rotate(Math.sin((b - 36.35) * 40) * 0.02 * pulse(b - 36.45, 0.8));
  K.box(ctx, -490, 12, 980, 214, 52, 'rgb(0 0 0 / 0.35)');
  K.box(ctx, -490, 0, 980, 214, 52, C.paper);
  K.box(ctx, -458, 42, 130, 130, 32, C.indigo);
  K.poly(ctx, [[-432, 78], [-400, 86], [-400, 142], [-432, 134]], '#fff'); K.poly(ctx, [[-354, 78], [-386, 86], [-386, 142], [-354, 134]], '#e0e7ff');
  K.label(ctx, 'Zosia cię wyprzedza!', -296, 92, 50, C.ink, { weight: 700 });
  K.label(ctx, `Do odrobienia: ${sum(booksAt(PEOPLE[0], 37)) - sum(booksAt(PEOPLE[4], 37)) + 1} pkt.`, -296, 156, 42, '#5b5048', { weight: 500 });
  ctx.restore();
}

function sceneRace(ctx, b) {
  const night = inOut(prog(b, 38.9, 0.4)) * (1 - inOut(prog(b, 41.9, 0.25)));
  K.fillAll(ctx, C.ink);
  K.rays(ctx, W / 2, 1150, '#2a221c', b * 0.05);
  const [sx, sy] = shake(b, [32.3, 36.3, 42.4], 16);
  ctx.save(); ctx.translate(sx, sy);

  /* Nagłówek */
  const ext = c => [13, 13, c];
  if (b < 33) {
    const out = inCubic(prog(b, 32.75, 0.25));
    text(ctx, 'KTO', { cap: 150 * (b < 28.3 ? outBack(prog(b, 27.68, 0.45)) : 1) * (1 - out), width: 560, left: 60, y: 372, fill: C.paper, ext: ext(C.pink) });
    text(ctx, 'PROWADZI?', { cap: rise(b, 27.98, 190) * (1 - out), width: 950, y: 612, fill: C.paper, ext: ext(C.pink), mod: i => Math.sin(b * 3.14 + i) * 12 });
  } else if (b < 36.25) {
    text(ctx, 'TY!', { cap: rise(b, 33, 330, 0.4) * (1 - inCubic(prog(b, 36, 0.2))), width: 700, y: 610, fill: C.orange, ext: ext(C.paper) });
  } else if (b < 39) {
    text(ctx, 'O NIE', { cap: rise(b, 36.9, 190, 0.4) * (1 - inCubic(prog(b, 38.8, 0.2))), width: 820, y: 612, fill: C.pink, ext: ext(C.paper), letter: it => ({ y: Math.sin(b * 40 + it.i) * 5 }) });
  } else if (b < 42.5) {
    const out = 1 - inCubic(prog(b, 42.1, 0.25));
    text(ctx, 'JESZCZE JEDEN', { cap: rise(b, 39, 130) * out, width: 950, y: 380, fill: C.paper, ext: ext(C.indigo) });
    text(ctx, 'ROZDZIAŁ', { cap: rise(b, 39.5, 196) * out, width: 950, y: 620, fill: C.gold, ext: ext(C.indigo) });
  } else text(ctx, 'TY!', { cap: rise(b, 42.5, 330, 0.4), width: 760, y: 610, fill: C.orange, ext: ext(C.paper) });

  /* Wiersze */
  const list = PEOPLE.map(p => ({ p, slot: slotAt(p.id, b) }));
  const moving = id => READS.reduce((m, r) => (r.id === id && b > r.at && b < r.at + 1.2 ? Math.sin(prog(b, r.at, 1.2) * Math.PI) : m), 0);
  const top = Math.max(1700, ...PEOPLE.map(p => pointsAt(p, b)));
  list.sort((a, c) => (moving(a.p.id) - moving(c.p.id)) || (a.p.id === 'ty') - (c.p.id === 'ty'));
  const fill = inCubic(prog(b, 43.5, 0.5));
  list.forEach(({ p, slot }) => {
    const order = rankAt(p.id, 0);
    const x = (1 - spring(b - 28 - order * 0.25, 1.1, 5)) * (order % 2 ? -1200 : 1200);
    const m = moving(p.id);
    const s = 1 + 0.07 * m;
    ctx.save();
    ctx.translate(540 + x, ROWS_Y + slot * ROW_STEP + ROW_H / 2);
    ctx.rotate(-0.018 * m);
    ctx.scale(s, s);
    if (night && p.id !== 'ty') ctx.globalAlpha = 1 - night * 0.72;
    if (p.id === 'ty') K.box(ctx, -494, -ROW_H / 2 - 14, 988, ROW_H + 28, 50, C.paper);
    ctx.translate(-480, -ROW_H / 2);
    raceRow(ctx, p, b, top);
    ctx.restore();
  });
  // Korona siedzi na pierwszym miejscu i przeskakuje z osoby na osobę
  const hops = READS.filter(r => rankAt(r.id, r.at) === 0 && rankAt(r.id, r.at - 0.01) !== 0);
  let hop = 0;
  hops.forEach(r => { const x = prog(b, r.at + 0.1, 0.6); if (x > 0 && x < 1) hop = Math.sin(x * Math.PI); });
  if (b > 29.7) K.crown(ctx, 975, ROWS_Y + 4 - hop * 170 - (1 - outBack(prog(b, 29.7, 0.4))) * 900, 0.62, 0.2 + hop * 1.2);

  /* Okładki wpadające do wiersza */
  READS.forEach(r => {
    const x = b - r.at + 0.75;
    if (x < 0 || x > 0.95) return;
    const fly = inOut(clamp(x / 0.8));
    const slot = slotAt(r.id, r.at);
    const from = r.id === 'ty' ? [540, 2150] : [1400, 1500];
    const px = lerp(from[0], 420, fly);
    const py = lerp(from[1], ROWS_Y + slot * ROW_STEP + 60, fly) - Math.sin(fly * Math.PI) * 120;
    const s = (r.pages > 1000 ? 1.5 : 1.1) * Math.sin(Math.min(1, x / 0.45) * Math.PI / 2) * (1 - inCubic(prog(x, 0.66, 0.16)));
    K.book3d(ctx, { cx: px, cy: py, w: 300, h: 420, d: r.pages / 9, s: Math.max(0.01, s), ry: -0.5 + fly * 0.9, rx: 0.15, rz: (1 - fly) * 0.5 - 0.1, color: r.bg, dark: C.ink,
      front: (c, map) => { drawLine(c, layout(r.title, { cap: 74, width: 232 }), { x: 36, y: 130, fill: r.fg, map }); c.fillStyle = r.fg; c.fill(K.trace(K.circle(150, 285, 70), map)); } });
  });
  // „+456” wyskakuje z wiersza
  READS.forEach(r => {
    const x = b - r.at;
    if (x < 0 || x > 1.15) return;
    const y = ROWS_Y + slotAt(r.id, b) * ROW_STEP - 30 - outCubic(clamp(x)) * 60;
    const s = outBack(prog(x, 0, 0.3)) * (1 - inCubic(prog(x, 0.9, 0.25)));
    ctx.save(); ctx.translate(560, y); ctx.rotate(-0.07); ctx.scale(s, s);
    text(ctx, `+${r.pages}`, { cap: r.pages > 1000 ? 150 : 110, wd: 110, cx: 0, y: 55, fill: C.gold, ext: [10, 10, C.ink] });
    ctx.restore();
  });
  if (night) {
    ctx.save(); ctx.globalAlpha = night;
    for (let i = 0; i < 26; i++) K.star(ctx, K.rnd(i) * W, 60 + K.rnd(i + 50) * 1500, 5 + 9 * K.rnd(i + 90) * (0.6 + 0.4 * Math.sin(b * 6 + i)), C.paper, i);
    ctx.restore();
    // Kciuk czyta po nocy
    const up = spring(b - 39.1, 1.1, 5) - inCubic(prog(b, 41.3, 0.4));
    const turns = (b - 39.4) * 1.6;
    K.openBook(ctx, { flips: turns > 0 ? [inOut(turns % 1)] : [], left: 0.55, cover: C.green, cx: 430, cy: lerp(2300, 1420, up), rx: -0.8, rz: 0.04, s: 0.8, f: 1900 });
    K.thumb(ctx, { x: 815 - 70 * Math.sin((turns % 1) * Math.PI), y: lerp(2300, 1370, up), s: 0.72, r: -0.28, bend: -0.1 - 0.12 * Math.sin((turns % 1) * Math.PI), face: 'focus', b });
  }
  K.burst(ctx, (b - 32.45) * BEAT, 540, 760, { n: 60, seed: 8, colors: CONFETTI, speed: 2100 });
  K.burst(ctx, (b - 42.45) * BEAT, 540, 760, { n: 120, seed: 11, colors: CONFETTI, speed: 3200 });
  ctx.restore();
  notification(ctx, b);
  // Zwycięski wiersz rozlewa się na cały ekran
  if (fill > 0) { const g = lerp(0, 1, fill); K.box(ctx, lerp(60, -100, g), lerp(ROWS_Y, -100, g), lerp(960, W + 200, g), lerp(ROW_H, H + 200, g), lerp(38, 0, g), C.orange); }
}

/* ----- 7. Podium ----- */
function scenePodium(ctx, b) {
  K.fillAll(ctx, C.orange);
  const open = outExpo(prog(b, 39.98, 0.6));
  ctx.save(); ctx.beginPath(); ctx.arc(540, 1100, open * 1500, 0, TAU); ctx.clip();
  K.fillAll(ctx, C.green);
  K.rays(ctx, 540, 1060, '#25bd86', b * 0.12);
  ctx.restore();
  const [sx, sy] = shake(b, [41], 20);
  ctx.save(); ctx.translate(sx, sy);
  const ext = [16, 16, C.ink];
  text(ctx, 'KCIUK', { cap: rise(b, 40, 210), width: 700, y: 440, fill: C.paper, ext });
  text(ctx, 'MISTRZÓW', { cap: rise(b, 40.5, 178), width: 940, y: 678, fill: C.gold, ext, mod: i => Math.sin(b * 6.28 + i * 0.9) * 16 });
  const up = [0.5, 0.15, 0.75].map(d => spring(b - 40 - d, 1.1, 4.5));
  const blocks = [[540, 1420, C.gold, '1', 380], [220, 1560, C.pink, '2', 300], [860, 1630, C.indigo, '3', 300]];
  const friends = [null, 'Z', 'B'];
  [1, 2, 0].forEach(i => {
    const [x, y, color, n, w] = blocks[i];
    const yy = lerp(H + 300, y, up[i]);
    const hop = Math.abs(Math.sin(b * Math.PI + i)) * 26;
    if (friends[i]) { K.disc(ctx, x, yy - 92 - hop, 84, C.paper); K.disc(ctx, x, yy - 92 - hop, 74, color); K.label(ctx, friends[i], x, yy - 64 - hop, 82, C.ink, { font: 'Anybody', weight: 900, align: 'center' }); }
    K.box(ctx, x - w / 2, yy, w, 800, 36, color);
    text(ctx, n, { cap: i ? 130 : 170, wd: 130, cx: x, y: yy + (i ? 190 : 230), fill: C.ink, ext: [9, 9, C.paper] });
  });
  const land = spring(b - 40.55, 1.2, 4.6);
  const dance = b > 41.5 ? Math.sin(b * Math.PI) * 0.07 : 0;
  const top = lerp(H + 300, 1420, up[0]);
  K.fist(ctx, { x: 540, y: lerp(top + 900, top, land), s: 0.6, r: dance, squash: pulse(b - 41, 0.5) + 0.35 * pulse(b % 1, 0.5), b });
  const fall = prog(b, 40.7, 0.34);
  const cy = lerp(-200, top - 585, inCubic(fall)) + (fall >= 1 ? pulse(b - 41, 0.5) * 60 : 0);
  if (fall > 0) K.crown(ctx, 546 + Math.sin(dance) * 590, cy, 0.78, dance + (1 - fall) * 1.5);
  [[41, 540, 850, 21, 150], [42, 180, 1000, 33, 80], [42.5, 900, 1000, 35, 80], [43, 540, 700, 37, 90]].forEach(([at, x, y, seed, n]) => K.burst(ctx, (b - at) * BEAT, x, y, { n, seed, colors: CONFETTI, speed: 2900 }));
  ctx.restore();
  // Gwiazda rozlewa się w następną scenę
  const go = inCubic(prog(b, 43.35, 0.65));
  if (go > 0) K.star(ctx, 540, 860, go * 3900, T.indigo.light, b * 0.9);
}

/* ----- 8. Finał: książka, nazwa, adres ----- */
function ring(ctx, b, half, cam) {
  const P = K.camera(cam);
  const R = 440;
  const hh = 46;
  const N = 72;
  const spin = -b * 0.22;
  for (let i = 0; i < N; i++) {
    const [a0, a1] = [(i / N) * TAU, ((i + 1.15) / N) * TAU];
    const behind = Math.cos((a0 + a1) / 2) > 0;
    if (behind !== (half === 'back')) continue;
    const at = (a, y) => P(Math.sin(a) * R, y, Math.cos(a) * R);
    K.poly(ctx, [at(a0, -hh), at(a1, -hh), at(a1, hh), at(a0, hh)], behind ? '#2b231d' : C.ink);
  }
  if (half === 'back') return;
  const str = 'STRONA ZA STRONĄ';
  const L = layout(str, { cap: 50, wd: 104 });
  const len = TAU * R;
  const step = len / 3;
  for (let q = 0; q < 3; q++) {
    L.items.forEach(it => {
      if (it.c === ' ') return;
      const a = ((q * step + it.x + it.a / 2) / len) * TAU + spin;
      if (Math.cos(a + Math.PI) > -0.12) return;
      drawLine(ctx, { items: [it], width: 0 }, { y: 25, fill: C.gold, map: (x, y) => { const t = ((q * step + x) / len) * TAU + spin; return P(Math.sin(t) * R * 1.004, y, -Math.cos(t) * R * 1.004); } });
    });
    const a = ((q * step + (L.width + step) / 2) / len) * TAU + spin;
    if (Math.cos(a + Math.PI) < -0.12) { const [x, y] = P(Math.sin(a) * R, 0, -Math.cos(a) * R); ctx.save(); ctx.translate(x, y); ctx.scale(Math.abs(Math.cos(a)), 1); K.star(ctx, 0, 0, 30, C.gold); ctx.restore(); }
  }
}

function endCard(ctx, b) {
  K.fillAll(ctx, T.indigo.light);
  K.rays(ctx, 540, 660, '#b9b9ff', b * 0.05);
  const drop = spring(b - 44, 0.9, 3.8);
  const ry = lerp(-7.2, 0, outCubic(prog(b, 44, 2.2))) + Math.sin((b - 44) * 0.8) * 0.3 - 0.12;
  const cam = { cx: 540, cy: lerp(-700, 625, drop) + Math.sin(b * Math.PI / 2) * 8, rx: 0.07, rz: -0.05, s: 0.94 };
  const [w, h] = [500, 720];
  const wrap = { ...cam, cy: cam.cy - 92, rx: 0.2, rz: -0.12, s: Math.max(0.001, spring(b - 45, 1, 5)) };
  if (b > 45) ring(ctx, b, 'back', wrap);
  const logo = (c, map) => {
    c.fillStyle = T.indigo.deep; c.fill(K.trace(K.circle(w * 0.62, h * 0.82, w * 0.58), map));
    const k = (w * 0.8) / 408;
    c.fillStyle = C.paper; c.fill(K.trace(LOGO_SHAPES, (x, y) => map(w * 0.125 + (x - 2) * k, h * 0.135 + (y + 98) * k)));
    drawLine(c, layout('CZYTAM', { cap: 92, width: w * 0.76 }), { x: w * 0.13, y: h * 0.78, fill: C.paper, map });
    drawLine(c, layout('2027', { cap: 92, width: w * 0.76 }), { x: w * 0.13, y: h * 0.94, fill: C.paper, map });
  };
  K.book3d(ctx, { ...cam, ry, w, h, d: 96, color: C.indigo, dark: T.indigo.deep, front: logo,
    back: (c, map) => { c.fillStyle = T.indigo.deep; c.fill(K.trace(K.circle(w * 0.4, h * 0.5, w * 0.4), map)); },
    spine: map => drawLine(ctx, layout('CZYTANKO', { cap: 44, width: 420 }), { map: (x, y) => map(48 - y - 20, 150 + x), fill: C.paper }) });
  if (b > 45) ring(ctx, b, 'front', wrap);

  const ext = [11, 11, C.indigo];
  text(ctx, 'LIGA CZYTANIA', { cap: rise(b, 45.5, 122), width: 860, y: 1196, ext });
  text(ctx, 'DLA ZNAJOMYCH', { cap: rise(b, 46, 122), width: 860, y: 1356, ext });
  const s = outBack(prog(b, 46.5, 0.5)) * (1 + 0.04 * pulse(b - Math.floor(b), 0.5) * (b > 47.5 ? 1 : 0));
  ctx.save(); ctx.translate(540, 1456); ctx.scale(s, s);
  K.box(ctx, -270, -52, 540, 104, 52, C.ink);
  K.label(ctx, 'czytanko.com', 0, 18, 56, C.paper, { weight: 700, align: 'center' });
  ctx.restore();
}

function sceneEnd(ctx, b) {
  // Ostatnie machnięcie przewija samą reklamę: pod spodem jest pierwsza klatka filmu
  const x = b - END;
  const moved = CYCLE * outExpo(prog(x, -SWIPE, 1)) * (H / (CYCLE * outExpo(SWIPE)));
  if (x > -SWIPE) {
    ctx.save(); ctx.translate(0, Math.max(0, H - moved)); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    feed(ctx, x); ctx.restore();
    ctx.save(); ctx.translate(0, -moved); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    endCard(ctx, b); ctx.restore();
  } else endCard(ctx, b);
  if (b > 49) {
    const up = spring(b - 49.1, 1, 5);
    const k = prog(x, -SWIPE, 0.42);
    const go = outExpo(k);
    const gone = inCubic(prog(b, 51.45, 0.16));
    const pop = outBack(prog(b, 49.5, 0.35)) * (1 - gone);
    if (pop > 0.01) {
      ctx.save(); ctx.translate(390, 1612); ctx.scale(pop, pop); ctx.rotate(-0.03);
      K.poly(ctx, [[230, -20], [355, 30], [230, 50]], C.paper); K.box(ctx, -330, -66, 600, 132, 60, C.paper);
      K.label(ctx, 'Dobra, możesz przewinąć.', -30, 16, 45, C.ink, { weight: 700, align: 'center' });
      ctx.restore();
    }
    K.thumb(ctx, { x: lerp(895, 770, inOut(prog(b, 51, 0.55))) - go * 60, y: lerp(lerp(2150, 1555, up), 850, go) - (go ? 0 : 0), s: lerp(0.72, 1.02, inOut(prog(b, 51, 0.6))), r: lerp(-0.1, -0.24, go), bend: lerp(0.16, -0.24, go), face: b > 51.6 ? 'bored' : 'plain', band: b < 51.6, b });
  }
}

/* ----- Montaż ----- */
// Najszybsze machnięcia potrzebują więcej próbek rozmycia, bo inaczej widać osobne duchy zamiast smugi
export const blurFactor = sec => { const b = sec / BEAT; const x = (b + SWIPE) % 1; return (b < 4 || b > BEATS - SWIPE - 0.05) && (x < 0.4 || x > 0.95) ? 4 : 1; };

let sheet = null;  // kadr sceny z kalamburem, który przewraca się jak kartka
export function draw(ctx, sec) {
  const b = clamp(sec / BEAT, 0, BEATS - 1e-6);
  ctx.save();
  if (b < 4) {
    // Ostatnie przewinięcie: następnym „postem” jest już trening
    const e = H * outExpo(prog(b, 4 - SWIPE, 0.9));
    if (e) { ctx.save(); ctx.translate(0, H - e); sceneTraining(ctx, b); ctx.restore(); ctx.save(); ctx.translate(0, -e); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip(); feed(ctx, 3.55); ctx.restore(); swipeThumb(ctx, b); } else sceneFeed(ctx, b);
  } else if (b < 8) {
    const e = H * (1 - outExpo(prog(b, 4 - SWIPE, 0.9)));
    ctx.translate(0, e); sceneTraining(ctx, b);
  } else if (b < 12) sceneReady(ctx, b);
  else if (b < 17.85) scenePun(ctx, b);
  else if (b < 19.7) {
    scenePoints(ctx, b);
    sheet ??= Object.assign(document.createElement('canvas'), { width: W, height: H });
    const c = sheet.getContext('2d');
    scenePun(c, b);
    // Do pionu kartka się rozpędza, dalej jest już poza kadrem i znika tylko jej cień
    const x = b - 17.85;
    K.turnPage(ctx, sheet, x < 1.25 ? 0.5 * (1 - Math.cos((x / 1.25) * Math.PI / 2)) : 0.5 + 0.5 * prog(x, 1.25, 0.58), C.paper);
  } else if (b < 27.6) scenePoints(ctx, b);
  else if (b < 28.1) {
    scenePoints(ctx, b);
    ctx.beginPath(); ctx.arc(540, 1150, outCubic(prog(b, 27.6, 0.5)) * 1500, 0, TAU); ctx.clip();
    sceneRace(ctx, b);
  } else if (b < 44) sceneRace(ctx, b);
  else if (b < 48) scenePodium(ctx, b - LATE);
  else sceneEnd(ctx, b - LATE);
  ctx.restore();
}
