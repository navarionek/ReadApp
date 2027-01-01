import { Curl } from './curl.js';
import {
  burst, clamp, drop, ease, el, GOLD, H, INK, lerp, Line, measure, mix, PAPER, pop, rays, ring, rng, seg, show, sparks, spring, svg, TAU, W, wave,
} from './kit.js';
import { Cat, group, paw, Thumb } from './kot.js';
import { BASE, ME, PAGE, PEOPLE, pointsAt, SKY, World } from './swiat.js';

/* ----------------- Reklama Czytanka: scenariusz ----------------- */
// 26 s, 120 uderzeń na minutę (0,5 s na uderzenie), koniec przechodzi w początek.
//  0    feed: kot, cudze wakacje, znowu kot… i hamowanie
//  3    PRZEWIJASZ EKRAN → PRZEWRACASZ KARTKĘ; kciuk przewraca cały kadr
//  6    strona = punkt, kartki lecą, książka ląduje na wieży
//  9,5  znajomi też czytają, spadają „Chłopi”, powiadomienie z apki
// 14,25 noc: jeszcze jeden rozdział
// 18    rano wracasz na pierwsze miejsce
// 21    logo i zgoda na dalsze przewijanie → kot
export const DURATION = 26;
export const CURLS = [
  { name: 'slowo', at: 5.5, dur: 0.72, back: ME.colors.light },
  { name: 'wieze', at: 14.25, dur: 0.66, back: ME.colors.pale },
  { name: 'noc', at: 18, dur: 0.66, back: '#3a3165' },
  { name: 'rano', at: 21, dur: 0.66, back: ME.colors.pale },
];
const C = ME.colors;
const PINK = '#e87ba4';
const GREEN = '#1baf7a';
const BLUE = '#2a78d6';
const RED = '#e34948';
const LILAC = '#cfccff';

await Promise.all(['900 100px Anybody', '600 40px "Instrument Sans"', '700 40px "Instrument Sans"'].map(f => document.fonts.load(f, 'AŻółęĘ2')));
measure('AĄBCĆDEĘFGHIJKLŁMNŃOÓPQRSŚTUVWXYZŹŻ0123456789 =+.,:?!%•');

const root = document.getElementById('film');
const layer = (cls = '') => el(`full ${cls}`, '', root);
const num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, Math.abs(n) >= 10000 ? ' ' : '');

/* ================= 1. Feed ================= */
const feed = layer();
const SPARE = 220;  // feed wystaje poza kadr, żeby rozmycie przy krawędzi miało z czego brać kolor
feed.style.top = `${-SPARE}px`;
feed.style.height = `${H + 2 * SPARE}px`;
const KICK = [0.75, 1.5];        // pojedyncze machnięcia kciuka
const RUN = [2.2, 3];            // potem już bez patrzenia
const LAST = 9;                  // kafelek, na którym feed staje
const feedAt = t => {
  const one = KICK.reduce((s, k) => s + ease.expo(seg(t, k, k + 0.42)), 0);
  return one + (LAST - 2) * seg(t, ...RUN) ** 2.1;
};
function tile(bg, ray, cx = 540, cy = 1400) {
  const node = el('full', '', feed);
  node.style.background = bg;
  return { node, spin: rays(node, ray, cx, cy, 14) };
}

const kotBg = '#f08ab0';
function catTile() {
  const t = tile(kotBg, '#f6a5c3');
  t.word = new Line(t.node, 'KOT', { y: 800, cap: 440, w: 950, side: INK, depth: 26 });
  const art = svg('', t.node);
  t.cat = new Cat(art, { inner: kotBg });
  t.paw = paw(art, INK, kotBg);
  // now = czas względem chwili, w której kafelek jest na ekranie (film się zapętla, więc bywa ujemny)
  t.draw = (now, land) => {
    t.spin(now * 9);
    const hit = ring(now - land, 3.4, 6);
    t.word.draw(i => ({ b: 22 * Math.sin(now * 5 - i * 1.3), sy: 1 + hit * 0.16, y: Math.sin(now * 5 - i) * 4 }));
    const reach = ease.back(seg(now, 0.34, 0.66));
    const blink = Math.max(0, 1 - Math.abs(now - 0.16) / 0.07);
    t.cat.pose({
      x: 470, y: 1390 + hit * 26, s: 1.06, r: Math.sin(now * 3) * 2 + reach * 4, look: [0.75, 0.25 - reach * 0.5],
      lid: Math.max(0.04, blink), slit: 34 + 30 * seg(now, 0.2, 0.5), ears: reach, mouth: reach * 0.7,
    });
    t.paw(lerp(150, 590, reach), lerp(2150, 1510, reach), lerp(-10, 24, reach));
  };
  return t;
}
const cat1 = catTile();

const trip = tile('#8cc4ff', '#a5d2ff', 760, 1000);
trip.a = new Line(trip.node, 'CUDZE', { y: 620, cap: 270, w: 950, side: INK, depth: 20 });
trip.b = new Line(trip.node, 'WAKACJE', { y: 930, cap: 250, w: 950, side: INK, depth: 20 });
const tripArt = svg(`
  <circle class="sun" r="230" fill="${GOLD}"/>
  <path d="M0 1330H1080V1920H0z" fill="${BLUE}"/>
  <path class="w1" d="M-200 1400q50-34 100 0t100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0" fill="none" stroke="#8cc4ff" stroke-width="16" stroke-linecap="round"/>
  <path class="w2" d="M-200 1500q50-34 100 0t100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0" fill="none" stroke="#fff6e4" stroke-width="16" stroke-linecap="round"/>
  <path d="M0 1620Q300 1560 560 1610T1080 1590V1920H0z" fill="#ffe0a0"/>
  ${[-1, 1].map(s => `<g class="foot" data-s="${s}"><path d="M-84 420V40C-104-50-110-130-84-190C-60-236 62-240 86-184C112-120 100-40 84 40V420z" fill="#d98a5b"/>${[[-70, -226, 44], [-14, -262, 34], [34, -258, 31], [74, -236, 28], [106, -204, 25]].map(([x, y, r]) => `<circle cx="${x * s * -1}" cy="${y}" r="${r}" fill="#d98a5b"/><path d="M${x * s * -1 - r * 0.5} ${y - r * 0.2}a${r * 0.5} ${r * 0.55} 0 01${r} 0z" fill="#ffd0b0"/>`).join('')}</g>`).join('')}`, trip.node);
const tq = s => tripArt.querySelector(s);
trip.draw = now => {
  trip.spin(now * 6);
  const hit = ring(now, 3.4, 6);
  trip.a.draw(i => ({ b: 18 * Math.sin(now * 5 - i), sy: 1 + hit * 0.2 }));
  trip.b.draw(i => ({ b: 18 * Math.cos(now * 5 - i), sy: 1 + hit * 0.2 }));
  tq('.sun').setAttribute('transform', `translate(800 ${1330 - 150 * spring(now + 0.12, 2, 0.5)})`);
  tq('.w1').setAttribute('transform', `translate(${(now * 120) % 200} 0)`);
  tq('.w2').setAttribute('transform', `translate(${-(now * 90) % 200} 0)`);
  tripArt.querySelectorAll('.foot').forEach(f => { const s = Number(f.dataset.s); f.setAttribute('transform', `translate(${400 + s * 150} ${1640 + hit * 40}) rotate(${s * (3 + 7 * Math.sin(now * 9 + s))})`); });
};

const again = tile('#2fc48d', '#4fd3a2');
again.a = new Line(again.node, 'ZNOWU', { y: 560, cap: 210, w: 950, side: INK, depth: 18 });
again.b = new Line(again.node, 'KOT', { y: 900, cap: 290, w: 950, side: INK, depth: 22 });
again.cat = new Cat(svg('', again.node), { inner: '#2fc48d' });
again.draw = now => {
  again.spin(-now * 9);
  const hit = ring(now, 3.4, 6);
  again.a.draw(i => ({ b: 18 * Math.sin(now * 5 - i), sy: 1 + hit * 0.2 }));
  again.b.draw(i => ({ b: 20 * Math.cos(now * 5 - i), sy: 1 + hit * 0.2 }));
  const k = seg(now, 0.1, 0.36);
  again.cat.pose({ x: 540, y: 1440 + hit * 26 + ring(now - 0.36, 4, 8) * 18, s: 1.08, r: Math.sin(now * 3) * 3, look: [0, -0.5], lid: 0.1, slit: 50, shades: { y: -1100 * (1 - k * k), r: (1 - k) * -70 } });
};

// Te śmigają tylko w smudze, więc wystarczy jeden mocny kształt
const quick = [
  ['CZYJŚ', 'OBIAD', RED, '#ee6a62', `<circle cx="540" cy="1400" r="390" fill="${PAPER}"/><circle cx="540" cy="1400" r="290" fill="#eadcc0"/><path d="M360 1330C380 1180 560 1230 640 1200S800 1340 730 1460 620 1600 500 1560 340 1480 360 1330z" fill="#fff"/><circle cx="550" cy="1380" r="92" fill="${GOLD}"/>`],
  ['REKLAMA', 'BUTÓW', GOLD, '#ffd766', `<path d="M170 1560V1300C330 1380 400 1260 440 1180L560 1290C660 1420 900 1400 930 1560z" fill="${RED}"/><path d="M150 1560H945V1640H150z" fill="${PAPER}"/>`],
  ['KOTY', 'DWA', '#9a8cf0', '#afa3f6', `<circle cx="300" cy="1420" r="230" fill="${INK}"/><circle cx="780" cy="1420" r="230" fill="${INK}"/><circle cx="220" cy="1390" r="52" fill="${GOLD}"/><circle cx="380" cy="1390" r="52" fill="${GOLD}"/><circle cx="700" cy="1390" r="52" fill="${GOLD}"/><circle cx="860" cy="1390" r="52" fill="${GOLD}"/>`],
  ['KTOŚ', 'BIEGA', '#eb6834', '#f2875b', `<path d="M0 1600H1080V1920H0z" fill="${INK}"/><circle cx="600" cy="1060" r="90" fill="${PAPER}"/><path d="M560 1180L470 1400L600 1540M500 1400L330 1540M560 1210L420 1300M560 1210L700 1320" stroke="${PAPER}" stroke-width="70" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`],
  ['ZACHÓD', 'SŁOŃCA', '#f4a6c0', '#f8bccf', `<circle cx="540" cy="1400" r="330" fill="${RED}"/><path d="M0 1440H1080V1920H0z" fill="${BLUE}"/>`],
  ['KTOŚ', 'TAŃCZY', BLUE, '#4b8ee0', `<circle cx="540" cy="1080" r="100" fill="${GOLD}"/><path d="M540 1210V1470L400 1720M540 1470L700 1700M540 1260L320 1130M540 1260L780 1380" stroke="${GOLD}" stroke-width="74" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`],
].map(([a, b, bg, ray, art]) => {
  const t = tile(bg, ray);
  t.a = new Line(t.node, a, { y: 580, cap: 230, w: 950, side: INK, depth: 20 });
  t.b = new Line(t.node, b, { y: 870, cap: 230, w: 950, side: INK, depth: 20 });
  svg(art, t.node);
  t.draw = () => { t.a.draw(); t.b.draw(); };
  return t;
});
const TILES = [cat1, trip, again, ...quick];

/* ================= 2. Słowo ================= */
const word = layer();
const wordSpin = rays(word, '#2b2420', 540, 960);
const violet = el('full', '', word);
violet.style.background = C.main;
const violetSpin = rays(violet, '#7361e0', 540, 960);
const WORD = 'PRZEWIJRACASZ.';  // I, J wypadają, R, A, C wskakują
const verb = new Line(word, WORD, { y: 850, cap: 262, w: 975, side: '#6b5a48', depth: 16 });
[5, 6, 7, 8, 9].forEach(i => { verb.spans[i].style.color = i < 7 ? '#ff6b5e' : GOLD; });  // podmieniane litery mają własny kolor
const screenWord = new Line(word, 'EKRAN.', { y: 1175, cap: 262, w: 975, side: '#6b5a48', depth: 16 });
const pageWord = new Line(word, 'KARTKĘ.', { y: 1175, cap: 262, w: 975, side: INK, depth: 16 });
const strip = (parent, text, bg, fg) => { const n = el('strip', '', parent); n.style.background = bg; n.style.color = fg; n.textContent = text; return n; };
const stripA = strip(word, 'Ten sam kciuk,', GOLD, INK);
const stripB = strip(word, 'lepszy ruch.', INK, PAPER);
const place = (node, x, y, r, s, o = 1) => { show(node, o > 0.01 && s > 0.01); node.style.opacity = o; node.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) translate(-50%,-50%) rotate(${r.toFixed(3)}deg) scale(${s.toFixed(4)})`; };

function drawWord(t) {
  wordSpin(t * 5);
  const SWAP = 4;
  // Feed staje w miejscu: litery dalej lecą i odbijają
  const crash = ring(t - 3, 3.1, 4.6);
  const quiet = i => ({ sy: 1 - crash * 0.34, sx: 1 + crash * 0.05, y: crash * -50, b: 9 * Math.sin(t * 4 - i * 0.9) });
  const shiver = seg(t, 3.55, 4) ** 2;
  verb.draw(mix(quiet, i => {
    if (i === 5 || i === 6) {  // I, J: domino w prawo i w dół
      const x = t - SWAP - (i - 5) * 0.07;
      if (x <= 0) return { b: shiver * 24, r: Math.sin(t * 70 + i) * shiver * 3 };
      const lean = ease.in2(clamp(x / 0.2)) * 78;
      const fall = Math.max(0, x - 0.16);
      return { p: 1 - ease.out(clamp(x / 0.14)), free: true, r: lean + fall * 260, x: x * 300 + (i - 5) * 30, y: fall * fall * 7200 - Math.sin(clamp(x / 0.2) * Math.PI) * 60, o: fall > 0.6 ? 0 : 1 };
    }
    if (i >= 7 && i <= 9) {
      const at = SWAP + 0.06 + (i - 7) * 0.085;
      const x = t - at;
      const k = seg(x, 0, 0.13);
      const hit = ring(x - 0.13, 4.2, 7);
      return { p: ease.out(seg(x, 0, 0.13)), free: true, o: x > 0 ? 1 : 0, y: -900 * (1 - k * k), sy: 1 - hit * 0.45, sx: 1 + hit * 0.14, b: 30 * hit };
    }
    return { y: -Math.abs(ring(t - SWAP - 0.2 - i * 0.01, 3, 6)) * 40 };
  }));
  const bye = i => { const x = t - SWAP - 0.02 * i; return x <= 0 ? {} : { r: x * (i % 2 ? 300 : -260), y: -520 * x + 5200 * x * x, x: (i - 2) * 240 * x }; };
  screenWord.draw(mix(quiet, bye), { o: t < SWAP + 0.7 ? 1 : 0 });
  pageWord.draw(mix(drop(t, SWAP + 0.24, 0.03, 1100), i => ({ b: 14 * Math.sin(t * 5 - i) })), { o: t > SWAP + 0.2 ? 1 : 0 });
  // Fiolet wybucha z podmienionych liter
  const grow = ease.inOut(seg(t, SWAP + 0.14, SWAP + 0.5));
  show(violet, grow > 0);
  violet.style.clipPath = `circle(${(grow * 1500).toFixed(1)}px at 560px 760px)`;
  violetSpin(t * 9);
  const side = grow > 0.3 ? INK : '#6b5a48';
  if (verb.side !== side) { verb.side = side; verb.paint(PAPER, side); }
  const a = spring(t - 4.62, 3, 0.45);
  const b = spring(t - 5, 3, 0.45);
  place(stripA, 380, 1400, -4 + (1 - a) * 20, a);
  place(stripB, 520, 1516, 2 + (1 - b) * -20, b);
}

/* ================= 3. i 4. Świat 3D ================= */
const skyGold = layer();
skyGold.style.background = GOLD;
const goldSpin = rays(skyGold, '#ffd766', 540, 1240);
const skyLilac = layer();
skyLilac.style.background = LILAC;
const lilacSpin = rays(skyLilac, '#dedbff', 540, 1000, 18);
const flash = el('full', '', skyLilac);
flash.style.background = '#ffb59a';
const behind = layer();
const pageLine = new Line(behind, 'STRONA', { y: 480, cap: 190, w: 950, color: INK, side: PAPER, depth: 14 });
const pointLine = new Line(behind, '= PUNKT', { y: 720, cap: 190, w: 950, color: INK, side: PAPER, depth: 14 });
const counters = Object.fromEntries([1, 2, 3].map(n => [n, new Line(behind, '8'.repeat(n), { y: 790, cap: 470, w: [0, 330, 660, 960][n], color: C.main, side: INK, depth: 24 })]));
const stageCanvas = document.createElement('canvas');
stageCanvas.width = W;
stageCanvas.height = H;
stageCanvas.className = 'full';
root.append(stageCanvas);
const world = new World(stageCanvas);

const over = layer();
const friends = new Line(over, 'ZNAJOMI', { y: 395, cap: 135, w: 950, color: INK, side: PAPER, depth: 14 });
const friendsToo = new Line(over, 'TEŻ CZYTAJĄ', { y: 570, cap: 125, w: 950, color: INK, side: PAPER, depth: 14 });
const who = new Line(over, 'I KTO TERAZ', { y: 350, cap: 105, w: 950, color: INK, side: PAPER, depth: 14 });
const leads = new Line(over, 'PROWADZI?', { y: 510, cap: 128, w: 950, color: INK, side: PAPER, depth: 14 });
const scores = PEOPLE.map(p => ({ p, line: new Line(over, '8888', { cap: 74, w: 400, fixed: 92, color: INK, side: PAPER, depth: 6 }) }));
const crownArt = svg('', over);
const crown = group(crownArt, '<path d="M-78 0L-94-88L-45-48L0-107L45-48L94-88L78 0z" fill="#15110e" transform="translate(7 7)" stroke="#15110e" stroke-width="12" stroke-linejoin="round"/><path d="M-78 0L-94-88L-45-48L0-107L45-48L94-88L78 0z" fill="#ffc93c" stroke="#ffc93c" stroke-width="12" stroke-linejoin="round"/><circle cy="-27" r="11" fill="#6250d6"/><circle cx="-45" cy="-22" r="8" fill="#e34948"/><circle cx="45" cy="-22" r="8" fill="#e34948"/>');
const seal = el('seal', '<span>+340</span>', over);

// Treść jak w prawdziwym powiadomieniu (supabase/functions/notify-new-read)
const final = name => pointsAt(PEOPLE.find(p => p.name === name), 14);
const note = el('note', `<div class="note-icon"><img src="../icon-192x192.png" alt=""></div><div><p class="note-app">Czytanko <span>teraz</span></p><p class="note-title">Bartek cię wyprzedza!</p><p class="note-body">Po książce „Chłopi” Bartek ma ${num(final('BARTEK'))} pkt, ty ${num(final('TY'))} pkt. Do odrobienia: ${num(final('BARTEK') - final('TY') + 1)} pkt.</p></div>`, over);

// Postęp czytania: najpierw jedna kartka, potem coraz szybciej, aż do 340 stron
const FLIP = [];
{
  let at = 6.32;
  let gap = 0.42;
  while (at < 8.28) { FLIP.push({ at, dur: Math.max(0.2, gap * 1.25) }); gap = Math.max(0.045, gap * 0.78); at += gap; }
}
const pagesRead = t => { const k = seg(t, 6.5, 8.5); return 1 + 339 * (k ** 2.6); };

const camBook = { pos: [0, SKY + 20, 15.5], target: [0, SKY + 2.6, -1.1], fov: 34 };
const camTower = { pos: [0, 11.2, 48.5], target: [0, 6.6, 0], fov: 24 };
const mixCam = (a, b, k) => ({ pos: a.pos.map((v, i) => lerp(v, b.pos[i], k)), target: a.target.map((v, i) => lerp(v, b.target[i], k)), fov: lerp(a.fov, b.fov, k) });

function drawWorld(t, g) {
  const morning = t >= 16;
  /* --- kamera --- */
  const dive = ease.inOut(seg(t, 8.98, 9.52));
  const near = { ...camBook, pos: [Math.sin(t * 0.9) * 1.2, camBook.pos[1] - ease.out(seg(t, 6, 8.5)) * 1.6, camBook.pos[2]] };
  let cam = dive < 1 ? mixCam(near, camTower, dive) : mixCam(camTower, { pos: [1.3, 10.9, 47], target: [0.15, 6.6, 0], fov: 24 }, seg(t, 9.5, 14.3));
  if (morning) {
    const k = ease.inOut(seg(t, 18.9, 20.9));
    cam = mixCam({ pos: [-2.4, 10.3, 50.5], target: [0, 6.95, 0], fov: 24 }, { pos: [2, 12.4, 49.5], target: [0.1, 7.1, 0], fov: 24 }, k);
  }
  const quake = (at, size, k = 7) => { const x = t - at; return x <= 0 ? 0 : size * Math.exp(-k * x); };
  const shake = quake(9.5, 0.14) + quake(12, 0.62, 5) + quake(18.75, 0.3) + quake(10.5, 0.05);
  cam.pos = [cam.pos[0] + Math.sin(t * 83) * shake, cam.pos[1] + Math.cos(t * 97) * shake, cam.pos[2]];
  cam.target = [cam.target[0] + Math.sin(t * 83) * shake * 0.8, cam.target[1] + Math.cos(t * 97) * shake, 0 + cam.target[2]];
  world.view(cam.pos, cam.target, cam.fov);

  /* --- tła --- */
  const slide = ease.inOut(seg(t, 9.02, 9.46));
  const inBook = !morning && slide < 1;
  show(skyGold, inBook);
  show(skyLilac, morning || slide > 0);
  if (inBook) { goldSpin(t * 10); skyGold.style.transform = `translateY(${(-slide * H).toFixed(1)}px)`; }
  skyLilac.style.transform = morning ? 'none' : `translateY(${((1 - slide) * H).toFixed(1)}px)`;
  lilacSpin(t * 6);
  flash.style.opacity = t > 12 && t < 12.5 ? 0.75 * Math.exp(-(t - 12) * 9) : 0;

  /* --- otwarta książka --- */
  const shut = ease.in2(seg(t, 8.5, 8.74));
  const openOn = !morning && t < 8.74;
  world.open.visible = openOn;
  world.table.visible = !morning && t < 9.2;
  world.floor.visible = morning || t > 8.95;
  world.towers.forEach(tw => { tw.g.visible = morning || t > 8.95; });
  world.sun.position.set(-7, (openOn || world.table.visible ? SKY : 6) + 17, 13);
  world.sun.target.position.set(0, openOn || world.table.visible ? SKY : 6, 0);
  const enter = spring(t - 5.72, 1.9, 0.5);
  if (openOn) {
    const flips = [];
    FLIP.forEach((f, i) => { const k = (t - f.at) / f.dur; if (k > 0 && k < 1) flips[i % 16] = ease.sine(k); });
    world.poseOpen({ x: -1.25 * shut, flips, read: pagesRead(t) / 340, shut, y: (1 - enter) * -3 + ring(t - 8.74, 5, 9) * 0.3, rx: (1 - enter) * -0.5, ry: lerp(0.16, -0.07, ease.sine(seg(t, 6, 8.5))), s: lerp(0.86, 1, enter) });
  }
  world.poseTowers(t);
  world.towers.forEach(tw => { tw.base.visible = true; });
  if (!morning && t >= 8.74 && t < 9.5) {
    const hop = ease.out(seg(t, 8.84, 9.06)) * 1.5 - ring(t - 8.74, 5, 9) * 0.25;
    world.poseFlight(seg(t, 9.02, 9.5), hop);
    // Dopóki kamera patrzy na stół, widać tylko tę jedną książkę, bez wież daleko w dole
    const alone = t < 9.02;
    world.towers.forEach(tw => {
      const mine = tw.person.name === 'TY';
      tw.g.visible = mine || !alone;
      if (mine && alone) tw.books.forEach(b => { b.visible = b.userData.title === 'Solaris'; });
      tw.base.visible = !(mine && alone);
    });
  }
  world.render();

  /* --- strona = punkt --- */
  const textOn = !morning && t < 9.4;
  show(behind, textOn);
  if (textOn) {
    const up = -slide * 1500;
    const swap = ease.inOut(seg(t, 7.1, 7.42));
    pageLine.draw(mix(drop(t, 5.86, 0.02, 800), i => ({ b: 16 * Math.sin(t * 5 - i), y: -swap * 1000 })), { y: 480 + up, o: t < 7.5 ? 1 : 0 });
    pointLine.draw(mix(drop(t, 6.5, 0.02, 1100), i => ({ b: 16 * Math.cos(t * 5 - i), y: -swap * 1250 })), { y: 720 + up, o: t < 7.5 ? 1 : 0 });
    const n = Math.floor(pagesRead(Math.floor(t * 30 + 0.01) / 30) + 0.0001);  // cyfra zmienia się tylko na granicy klatek
    const digits = String(n);
    Object.entries(counters).forEach(([len, line]) => {
      const on = t > 7.18 && Number(len) === digits.length;
      if (on) { line.text = [...digits]; line.spans.forEach((s, i) => { if (s.textContent !== digits[i]) s.textContent = digits[i]; }); }
      const inn = spring(t - 7.2, 2.6, 0.45);
      const beat = ring(t - 8.5, 3.4, 5);
      line.draw(i => ({ sy: inn * (1 + beat * 0.16), b: 12 * Math.sin(t * 7 - i) }), { y: 800 + up, s: 1 + beat * 0.06, o: on ? 1 : 0 });
    });
  }

  /* --- napisy nad wieżami --- */
  const boom = t - 12;
  const blown = i => (boom <= 0 || morning ? {} : { y: -2600 * boom - 900 * boom * boom, r: boom * (i % 2 ? 420 : -380), x: (i - 4) * 420 * boom });
  const headOn = !morning && t > 9.5 && t < 12.6;
  friends.draw(mix(drop(t, 9.72, 0.025, 900), blown, i => ({ b: 14 * Math.sin(t * 5 - i) })), { o: headOn ? 1 : 0 });
  friendsToo.draw(mix(drop(t, 9.95, 0.02, 900), blown, i => ({ b: 14 * Math.cos(t * 5 - i) })), { o: headOn ? 1 : 0 });
  const hush = ring(t - 18.75, 3, 5);
  who.draw(mix(pop(t, 19.25, 0.025), i => ({ b: 16 * Math.sin(t * 6 - i) })), { o: morning && t > 19.2 ? 1 : 0 });
  leads.draw(mix(pop(t, 19.5, 0.03), i => ({ b: 22 * Math.sin(t * 6 - i * 0.8) })), { o: morning && t > 19.45 ? 1 : 0 });

  /* --- punkty i korona --- */
  const tops = {};
  const scoresIn = morning ? 1 : spring(t - 9.55, 2.6, 0.5);
  scores.forEach(({ p, line }, i) => {
    const tower = world.towers[i];
    const [x, y] = world.project(p.x, tower.top, 1.1);
    tops[p.name] = [x, y - 46];
    const text = num(pointsAt(p, t));
    if (line.spans.length !== text.length) { line.spans.forEach((s, k) => { s.style.visibility = k < text.length ? '' : 'hidden'; }); }
    line.text = [...text];
    line.spans.forEach((s, k) => { const c = text[k] ?? ''; s.style.visibility = c ? '' : 'hidden'; if (c && s.textContent !== c) s.textContent = c; });
    const lastAt = Math.max(0, ...p.books.map(b => b[2] ?? 0).filter(a => a <= t));
    const bump = lastAt ? ring(t - lastAt, 2.6, 5) : 0;
    line.draw(() => ({}), { x, y: y - 46, s: scoresIn * (1 + bump * 0.3), o: (morning || t > 9.5) && scoresIn > 0.01 ? 1 : 0 });
  });
  const jump = morning ? [18.98, 'BARTEK', 'TY'] : [12.28, 'TY', 'BARTEK'];
  const k = seg(t, jump[0], jump[0] + 0.42);
  const [fx, fy] = tops[jump[1]];
  const [tx, ty] = tops[jump[2]];
  const kx = ease.sine(k);
  const land = ring(t - jump[0] - 0.42, 3.4, 6);
  const born = morning ? 1 : spring(t - 9.75, 2.6, 0.5);
  crown.style.display = (morning || t > 9.75) ? '' : 'none';
  crown.setAttribute('transform', `translate(${lerp(fx, tx, kx).toFixed(2)} ${(lerp(fy, ty, kx) - 92 - Math.sin(k * Math.PI) * 330).toFixed(2)}) rotate(${(kx * (morning ? -360 : 360) + Math.sin(t * 4) * 3).toFixed(2)}) scale(${(born * (1 + land * 0.18)).toFixed(4)} ${(born * (1 - land * 0.3)).toFixed(4)})`);

  /* --- pieczęć i powiadomienie --- */
  const st = t - 8.74;
  const sealOn = !morning && st > 0 && t < 9.4;
  place(seal, 800, 1140 - slide * 1700, -12 + (1 - spring(st, 3.4, 0.45)) * 60, st > 0 ? lerp(2.4, 1, clamp(spring(st, 3.4, 0.5), 0, 1.3)) : 0, sealOn ? clamp(st * 14) : 0);
  const nk = spring(t - 12.5, 2.2, 0.66);
  const noteOn = !morning && t > 12.48;
  place(note, 540, lerp(-320, 378, nk), (1 - nk) * 7 + Math.sin(t * 46) * 1.6 * Math.exp(-(t - 12.62) * 7) * (t > 12.62 ? 1 : 0), 1, noteOn ? 1 : 0);

  /* --- konfetti --- */
  const papers = [PAPER, GOLD, C.light, C.main, INK];
  if (!morning) {
    sparks(g, t, { at: 7.2, x: 540, y: 600, r0: 260, r1: 620, color: PAPER, n: 22, width: 14 });
    sparks(g, t, { at: 8.74, x: 540, y: 1260, r0: 380, r1: 760, color: INK, n: 26, width: 14 });
    burst(g, t, { at: 8.5, x: 540, y: 760, n: 70, power: 2300, colors: [PAPER, C.main, INK, C.light], size: 30, life: 1, seed: 4 });
    const [sx, sy] = world.project(0, BASE + (890 + 420 + 352) * PAGE, 1.2);
    dust(g, t, 9.5, sx, sy, 150, 5);
    const [bx, by] = world.project(PEOPLE[2].x, BASE + 1072 * PAGE, 1.2);
    dust(g, t, 12, bx, by, 150, 9, 1.7);
    burst(g, t, { at: 12, x: bx, y: by, n: 60, power: 2100, colors: ['#eb6834', PAPER, GOLD, INK], size: 28, life: 1.3, seed: 8 });
  } else {
    const [bx, by] = world.project(0, BASE + 2002 * PAGE, 1.2);
    dust(g, t, 18.75, bx, by, 160, 5, 1.4);
    sparks(g, t, { at: 19.4, x: tops.TY[0], y: tops.TY[1] - 130, r0: 120, r1: 420, color: GOLD, n: 20, width: 14 });
    burst(g, t, { at: 19.4, x: 540, y: 860, n: 54, power: 2700, colors: papers, size: 30, life: 1.5, seed: 11, gravity: 1500 });
    for (const side of [0, 1]) burst(g, t, { at: 19.55 + side * 0.18, x: side ? 1100 : -20, y: 1500, n: 44, power: 3300, spread: 0.8, dir: side ? -2 : -1.14, colors: papers, size: 30, life: 1.5, seed: 20 + side, gravity: 1500 });
  }
  return hush;
}
// Obłoczki kurzu na boki od lądującej książki
function dust(g, t, at, x, y, half, seed, size = 1) {
  const age = (t - at) / 0.42;
  if (age <= 0 || age >= 1) return;
  const r = rng(seed);
  g.fillStyle = PAPER;
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1;
    const far = ease.out(age) * (20 + r() * 90) * size;
    g.beginPath();
    g.arc(x + side * (half * 0.9 + far), y - r() * 46 * size - age * 40, (9 + r() * 17) * size * (1 - age), 0, TAU);
    g.fill();
  }
}

/* ================= 5. Noc ================= */
const night = layer();
night.style.background = '#120e22';
const nightSpin = rays(night, '#1b1533', 540, 1180);
const glow = el('full', '', night);
const CLOCK = [[14.75, '23:10', ['„Jeszcze jeden', 'rozdział”.']], [15.75, '00:45', ['„No dobra,', 'jeszcze jeden”.']], [16.75, '02:13', ['„Ostatni.', 'Serio”.']]];
const nightArt = svg('<defs><linearGradient id="lit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6e4"/><stop offset="1" stop-color="#ffd98a"/></linearGradient><linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffcf5e" stop-opacity="0"/><stop offset="1" stop-color="#ffcf5e" stop-opacity=".62"/></linearGradient></defs>', night);
const clock = new Line(night, '23:10', { y: 530, cap: 235, w: 900, color: GOLD, side: '#5a4311', depth: 18 });
const quotes = CLOCK.map(([, , lines]) => { const q = el('quote', lines.map(l => `<span>${l}</span>`).join('<br>'), night); return q; });
const reader = new Cat(nightArt, { fur: '#33295c', inner: '#7a5a93', line: '#8f83c4' });
const shine = group(nightArt, '<path d="M112 1400L20 1060H1060L968 1400z" fill="url(#beam)"/>');
const turning = group(nightArt, '<path fill="url(#lit)"/>');
const cover = group(nightArt, `
  <path d="M540 1400L112 1366V1985L540 2040z" fill="${C.main}"/><path d="M540 1400L968 1366V1985L540 2040z" fill="${C.main}"/>
  <path d="M522 1398L558 1398V2040H522z" fill="${C.deep}"/><path d="M540 1400L112 1366V1380L540 1416L968 1380V1366z" fill="#fff6e4" fill-opacity=".55"/>
  <circle cx="770" cy="1800" r="150" fill="${GOLD}"/>`);
const hobbit = new Line(night, 'HOBBIT', { x: 764, y: 1585, cap: 112, w: 330, side: C.deep, depth: 8 });
const nightArt2 = svg('', night);
const grips = [-1, 1].map(s => group(nightArt2, `<g transform="scale(${s} 1)"><rect x="-70" y="-58" width="210" height="116" rx="58" fill="#33295c"/><path d="M-32-20v40M8-24v48" stroke="#8f83c4" stroke-width="8" stroke-linecap="round"/></g>`));
const stars = group(nightArt, Array.from({ length: 26 }, (_, i) => { const r = rng(i + 40); return `<circle cx="${(r() * 1080).toFixed(0)}" cy="${(r() * 1250).toFixed(0)}" r="${(3 + r() * 5).toFixed(1)}" fill="#8f83c4"/>`; }).join(''));
nightArt.prepend(stars);

function drawNight(t) {
  nightSpin(t * 4);
  const idx = t < CLOCK[1][0] ? 0 : t < CLOCK[2][0] ? 1 : 2;
  const [at, text] = CLOCK[idx];
  const r = rng(Math.floor(t * 30) + 5);
  const shown = [...text].map((c, i) => (c !== ':' && t > at - 0.1 && t < at + 0.08 + i * 0.05 && idx ? String(Math.floor(r() * 10)) : c));
  clock.spans.forEach((s, i) => { s.textContent = shown[i]; });
  clock.text = [...text];
  const beat = ring(t - at, 3, 6);
  clock.draw(() => ({ sy: 1 + beat * 0.22 }), { s: 1 + beat * 0.03 });
  quotes.forEach((q, i) => {
    const from = CLOCK[i][0];
    const to = i < 2 ? CLOCK[i + 1][0] - 0.08 : 99;
    const k = spring(t - from, 2.8, 0.5);
    place(q, 540, 715 + (1 - k) * 90, (1 - k) * (i % 2 ? 5 : -5), lerp(0.7, 1, clamp(k, 0, 1.2)), t < to ? clamp((t - from) * 12) : 0);
  });
  // Oczy jadą po wierszach; z każdą godziną powieki niżej, a o 2:13 już tylko siłą woli
  const speed = [1.6, 1.9, 1.1][idx];
  const line = (t * speed) % 1;
  const lookX = line < 0.82 ? lerp(-0.8, 0.8, line / 0.82) : lerp(0.8, -0.8, (line - 0.82) / 0.18);
  let lid = [0.14, 0.33, 0.5][idx];
  const nod = idx === 2 ? seg(t, 17.1, 17.5) * (1 - seg(t, 17.56, 17.64)) : 0;  // zasypia i się zrywa
  lid = lerp(lid, 0.93, nod);
  if (t > 17.58) lid = 0.02;
  [15.3, 16.35].forEach(b => { lid = Math.max(lid, 1 - Math.abs(t - b) / 0.07); });
  const wake = ring(t - 17.6, 4, 6);
  reader.pose({ x: 540, y: 1246 + Math.sin(t * 2) * 5 + nod * 70 - wake * 46, s: 0.94, r: Math.sin(t * 1.3) * 1.5 + nod * 5, look: t > 17.58 ? [0, 0.2] : [lookX, 0.85], lid: clamp(lid, 0, 1), slit: t > 17.58 ? 30 : 56, specs: 1, bags: idx ? idx * 0.5 : 0, ears: wake });
  glow.style.background = `radial-gradient(closest-side at 540px 1330px, rgba(255,201,60,${(0.42 + 0.04 * Math.sin(t * 11)).toFixed(3)}), transparent 100%)`;
  shine.style.opacity = 0.9 + 0.1 * Math.sin(t * 13);
  // Kartka przeskakuje nad okładką
  const beatTurn = [0.5, 0.42, 1][idx];
  const k = idx === 2 && t > 17 ? 2 : ((t - 14.5) % beatTurn) / 0.3;
  turning.style.display = k > 0 && k < 1 ? '' : 'none';
  const a = Math.PI * ease.sine(clamp(k));
  const ex = 540 + Math.cos(a) * 410;
  const ey = 1385 - Math.sin(a) * 210;
  turning.firstChild.setAttribute('d', `M540 1420Q${(540 + Math.cos(a) * 180).toFixed(1)} ${(1385 - Math.sin(a) * 60 - 46).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}V1500H540z`);
  hobbit.draw(() => ({}), { r: -4 });
  grips.forEach((g, i) => g.setAttribute('transform', `translate(${i ? 962 : 118} ${1690 + Math.sin(t * 3 + i) * 5 + nod * 24}) rotate(${i ? 6 : -6})`));
  cover.setAttribute('transform', `translate(0 ${(nod * 24).toFixed(2)})`);
}

/* ================= 6. Logo ================= */
const end = layer();
end.style.background = C.main;
const endSpin = rays(end, '#7361e0', 540, 1400);
const mark = new Line(end, 'CZYTANKO', { y: 560, cap: 215, w: 975, side: INK, depth: 22 });
const SHAPE = [32, -12, 0, -22, 40, -16, -12, 48];  // logo apki: każda litera innej szerokości (look.css, .wordmark)
const claim = el('claim', '<span>Prywatna liga czytania</span><br><span>dla znajomych</span>', end);
const site = el('site', 'czytanko.com', end);
const endArt = svg('', end);
const queen = new Cat(endArt, { inner: PINK });
const bubble = el('bubble', '<span>No dobra,</span><br><span>możesz przewijać.</span>', end);
const END_FLICK = 25.42;
function drawEnd(t) {
  endSpin(t * 8);
  mark.draw(mix(pop(t, 21.42, 0.05), (i, n) => {
    const w = (t - 22.1) * 7 - i * 0.55;
    const hump = w > 0 && w < Math.PI ? Math.sin(w) : 0;
    const w2 = (t - 23.05) * 7 - i * 0.55;
    const hump2 = w2 > 0 && w2 < Math.PI ? Math.sin(w2) : 0;
    return { b: SHAPE[i] * 0.8 + 50 * (hump + hump2) + 6 * Math.sin(t * 3 - i), y: -36 * (hump + hump2), sy: 1 + 0.14 * (hump + hump2) };
  }));
  const a = spring(t - 22, 2.6, 0.5);
  place(claim, 540, 700 + (1 - a) * 70, 0, lerp(0.8, 1, clamp(a, 0, 1.2)), clamp((t - 22) * 10));
  const b = spring(t - 22.5, 2.8, 0.42);
  place(site, 540, 890, -2 + (1 - b) * 14, Math.max(0, b) * (1 + 0.05 * Math.max(0, Math.sin((t - 23) * TAU)) * seg(t, 23, 23.2)), t > 22.5 ? 1 : 0);
  const up = spring(t - 21.75, 1.7, 0.55);
  const talk = seg(t, 24, 24.1);
  const chat = t > 24 && t < 25 ? Math.abs(Math.sin((t - 24) * 15)) * 0.8 : 0;
  const blink = [22.7, 23.7, 25.15].reduce((m, x) => Math.max(m, 1 - Math.abs(t - x) / 0.08), 0);
  const flee = seg(t, END_FLICK - 0.35, END_FLICK);
  queen.pose({ x: 540, y: lerp(2500, 1590, up), s: 0.98, r: Math.sin(t * 2.4) * 2.4, look: talk ? [0.15 + flee * 0.7, 0.1 + flee * 0.3] : [0, -0.75], lid: Math.max(0.08, blink), slit: 48, mouth: chat, crown: { y: -18 + Math.abs(Math.sin(t * TAU)) * -14, r: Math.sin(t * 2.4 + 0.5) * 3 } });
  const c = spring(t - 24, 2.8, 0.45);
  place(bubble, 540, 1090, (1 - c) * -12 - 1.5, Math.max(0, c), t > 24 ? 1 : 0);
}

/* ================= Wierzch: konfetti, kartka, kciuk ================= */
const fx = document.createElement('canvas');
fx.width = W;
fx.height = H;
fx.className = 'full';
root.append(fx);
const g = fx.getContext('2d');
const curlCanvas = document.createElement('canvas');
curlCanvas.width = W;
curlCanvas.height = H;
curlCanvas.className = 'full';
root.append(curlCanvas);
const curl = new Curl(curlCanvas);
const thumb = new Thumb(svg('', layer()));
const blur = document.getElementById('vb');

// Machnięcie w górę: kciuk dotyka, ciągnie, odrywa się i wraca łukiem
function flick(t, at, back = 0.3) {
  const pull = ease.out(seg(t, at - 0.04, at + 0.16));
  const home = ease.sine(seg(t, at + 0.17, at + 0.17 + back));
  return { x: lerp(880, 800, pull * (1 - home)) + Math.sin(home * Math.PI) * 130, y: lerp(1560, 1010, pull * (1 - home)), press: seg(t, at - 0.12, at - 0.04) * (1 - seg(t, at + 0.14, at + 0.2)) };
}
const REST = { x: 880, y: 1560, press: 0 };
function thumbAt(t) {
  const idle = { ...REST, y: REST.y + Math.sin(t * 6) * 8 };
  if (t < 2.05) { const at = KICK.find(k => t < k + 0.5) ?? 99; return at < 99 ? flick(t, at) : idle; }
  if (t < 3) { const at = [2.2, 2.42, 2.6, 2.75, 2.88].findLast(k => t >= k - 0.08) ?? 2.2; return flick(t, at, 0.06); }
  const c = CURLS.find(q => t > q.at - 0.55 && t < q.at + q.dur);
  if (c) {  // przewrócenie kartki: od prawego brzegu w lewo
    const come = ease.out(seg(t, c.at - 0.55, c.at - 0.2));
    const go = ease.inOut(seg(t, c.at - 0.05, c.at + c.dur * 0.92));
    const from = c.at === 5.5 ? { x: 900, y: 1640 } : { x: 1500, y: 2000 };
    const x = lerp(lerp(from.x, 985, come), -420, go);
    return { x, y: lerp(from.y, 1330, come) - Math.sin(go * Math.PI) * 170, press: seg(t, c.at - 0.16, c.at - 0.05) };
  }
  if (t < 5.5) { const r = ease.out(seg(t, 3, 3.3)); return { x: lerp(820, 900, r), y: lerp(1100, 1640, r) + ring(t - 3, 3, 5) * 50 + Math.sin(t * 5) * 8 - Math.abs(ring(t - 4.62, 2.2, 4)) * 120 * (t > 4.62 ? 1 : 0), press: 0 }; }
  if (t > 24.7) {
    const k = ease.out(seg(t, 24.7, 25.1));
    const f = flick(t, END_FLICK, 0.32);
    return { ...f, x: f.x + (1 - k) * 600, y: f.y + (1 - k) * 700 + Math.sin((t - DURATION) * 6) * 8 * seg(t, 25.75, 25.95) };
  }
  return { ...REST, o: 0 };
}

/* ================= Klatka ================= */
export function seek(time, { bare = false } = {}) {
  const t = ((time % DURATION) + DURATION) % DURATION;
  // bare = scena sprzed przewrócenia kartki, bez kciuka i zwijania (z tego powstają tekstury)
  const cut = i => (bare ? CURLS[i].at + 1e-4 : CURLS[i].at);
  g.clearRect(0, 0, W, H);

  const leaving = t >= END_FLICK ? ease.expo(seg(t, END_FLICK, END_FLICK + 0.45)) : 0;
  const S = t < 3 ? feedAt(t) : t >= END_FLICK ? leaving - 1 : 99;
  show(feed, S < LAST && S > -1.12);
  TILES.forEach((tl, i) => {
    const y = i - S;
    const on = Math.abs(y) < 1.12;
    show(tl.node, on);
    if (!on) return;
    tl.node.style.transform = `translateY(${(y * H + SPARE).toFixed(2)}px)`;
    if (tl === cat1) tl.draw(t > 13 ? t - DURATION : t, END_FLICK + 0.12 - DURATION); else if (tl === trip) tl.draw(t - KICK[0] - 0.14); else if (tl === again) tl.draw(t - KICK[1] - 0.14); else tl.draw(t);
  });
  const at = x => (x < 3 ? feedAt(x) : ease.expo(seg(x, END_FLICK, END_FLICK + 0.45)));
  const speed = t < 3 || t >= END_FLICK ? Math.abs(at(t) - at(t - 0.004)) / 0.004 : 0;  // kafelków na sekundę
  const smear = clamp((speed - 0.6) * 2.6, 0, 60);
  blur.setAttribute('stdDeviation', `0 ${smear.toFixed(1)}`);
  feed.style.filter = smear > 0.5 ? 'url(#smear)' : '';
  end.style.filter = smear > 0.5 && t > 20 ? 'url(#smear)' : '';

  const wordOn = (t > 2.6 && S > LAST - 1 && t <= cut(0) && t < 6) || (t >= 3 && t <= cut(0) && t < 6);
  show(word, wordOn);
  if (wordOn) { const d = t < 3 ? LAST - S : ring(t - 3, 3.1, 5.5) * -0.045; word.style.transform = `translateY(${(d * H).toFixed(2)}px)`; drawWord(t); }

  const worldOn = (t > cut(0) && t <= cut(1)) || (t > cut(2) && t <= cut(3));
  show(stageCanvas, worldOn);
  show(over, worldOn);
  if (worldOn) drawWorld(t, g); else [skyGold, skyLilac, behind].forEach(n => show(n, false));

  const nightOn = t > cut(1) && t <= cut(2);
  show(night, nightOn);
  if (nightOn) drawNight(t);

  const endOn = t > cut(3) && leaving < 1;
  show(end, endOn);
  if (endOn) { end.style.transform = `translateY(${(-leaving * H).toFixed(2)}px)`; drawEnd(t); }

  const turn = bare ? null : CURLS.find(c => t > c.at && t < c.at + c.dur);
  show(curlCanvas, !!turn);
  if (turn) curl.draw(turn.name, ease.inOut(seg(t, turn.at - 0.05, turn.at + turn.dur)) * 0.97 + 0.03 * seg(t, turn.at, turn.at + turn.dur), turn.back);
  const th = thumbAt(t);
  thumb.put(bare ? { ...th, o: 0 } : th);
}

await Promise.all([...CURLS.map(c => curl.load(c.name, `kartka-${c.name}.jpg`)), ...[...document.images].map(i => i.decode().catch(() => {}))]);
window.film = { seek, DURATION, CURLS };
