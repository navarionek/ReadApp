import * as THREE from 'three';
import { clamp, ease, GOLD, H, INK, lerp, PAPER, ring, rng, seg, spring, TAU, W } from './kit.js';
import { inkOn, paletteOf } from '../js/wrapped/palette.js';

/* ----------------- Reklama: książki w 3D ----------------- */
// Jeden świat na trzy sceny: otwarta książka wysoko nad ziemią, niżej wieże z książek trzech osób.
// 1 jednostka = 100 px kadru na planie wież; grubość książki = jej liczba stron.
const PAGE = 0.0036;
const PITCH = 3.52;
const LEN = 2.95;
const DEEP = 2.15;
const BASE = 0.95;
const SKY = 24;  // wysokość, na której leży otwarta książka

export const ME = paletteOf('#6250d6');
const PINK = paletteOf('#ec4899');
const ORANGE = paletteOf('#eb6834');

// Tytuły i liczby stron z przykładowych danych apki (js/sample.js). at = chwila lądowania, brak = leży od początku
export const PEOPLE = [
  { name: 'ZOSIA', x: -PITCH, pal: PINK, books: [['Bieguni', 456], ['Ferdydurke', 264], ['Zabić drozda', 424, 10.5], ['Mały Książę', 112, 11]] },
  { name: 'TY', x: 0, pal: ME, books: [['Lalka', 890], ['Cyberiada', 420], ['Rok 1984', 352], ['Solaris', 340, 9.5], ['Hobbit', 304, 18.75]] },
  { name: 'BARTEK', x: PITCH, pal: ORANGE, books: [['Diuna', 784], ['Dżuma', 288], ['Chłopi', 1032, 12]] },
];
export const pointsAt = (person, t) => person.books.reduce((sum, [, pages, at]) => sum + (at === undefined ? pages : pages * ease.out(seg(t, at, at + 0.45))), 0);

/* ----- Rysowane tekstury ----- */
function paint(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const STRETCH = ['expanded', 'semi-expanded', 'normal', 'semi-condensed', 'condensed', 'extra-condensed', 'ultra-condensed'];
function fitText(g, text, x, y, maxW, cap, color) {
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  let width = 0;
  for (const s of STRETCH) {
    g.fontStretch = s;
    g.font = `900 ${cap / 0.7}px Anybody`;
    g.fontStretch = s;
    width = g.measureText(text).width;
    if (width <= maxW) break;
  }
  const k = Math.min(1, maxW / width);
  g.save();
  g.translate(x, y);
  g.scale(k, Math.max(k, 0.8));
  g.fillText(text, 0, 0);
  g.restore();
}
const COVER_SHAPES = [
  (g, w, h) => { g.arc(w * 0.62, h * 0.7, w * 0.44, 0, TAU); },
  (g, w, h) => { g.moveTo(0, h); g.lineTo(w * 0.38, h * 0.45); g.lineTo(w * 0.58, h * 0.7); g.lineTo(w * 0.74, h * 0.52); g.lineTo(w, h * 0.9); g.lineTo(w, h); },
  (g, w, h) => { g.moveTo(w * 0.2, h); g.lineTo(w * 0.2, h * 0.68); g.arc(w * 0.5, h * 0.68, w * 0.3, Math.PI, 0); g.lineTo(w * 0.8, h); },
];
export function coverArt(g, w, h, title, [bg, shape, ink], kind) {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = shape;
  g.beginPath();
  COVER_SHAPES[kind % 3](g, w, h);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,.16)';
  g.fillRect(w * 0.055, 0, w * 0.02, h);
  const words = title.toUpperCase().split(' ');
  const cap = Math.min(h * 0.2, (h * 0.42) / words.length);
  words.forEach((word, i) => fitText(g, word, w * 0.53, h * 0.09 + cap * (i + 1) + i * cap * 0.28, w * 0.82, cap, ink));
}

const lambert = (o = {}) => new THREE.MeshLambertMaterial(o);

// Zamknięta książka: leży grzbietem do kamery
function closedBook(title, pages, colors, kind) {
  const th = pages * PAGE;
  const g = new THREE.Group();
  const [bg, shape] = colors;
  const ink = inkOn(bg);
  const board = 0.07;
  // Płótno okładki jest obrócone: góra okładki patrzy w lewo (-x), jej prawa strona do tyłu (-z)
  const cover = paint(850, 620, (c, w, h) => { c.translate(0, h); c.rotate(-Math.PI / 2); coverArt(c, h, w, title, colors, kind); });
  const plain = lambert({ color: bg });
  const top = new THREE.Mesh(new THREE.BoxGeometry(LEN, board, DEEP), [plain, plain, lambert({ map: cover }), plain, plain, plain]);
  top.position.y = th - board / 2;
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(LEN, board, DEEP), plain);
  bottom.position.y = board / 2;
  const edge = lambert({ map: paint(8, 128, (c, w, h) => { for (let i = 0; i < h; i += 4) { c.fillStyle = i % 8 ? '#fff3da' : '#e2cfa8'; c.fillRect(0, i, w, 4); } }) });
  const block = new THREE.Mesh(new THREE.BoxGeometry(LEN - 0.16, th - board * 2, DEEP - 0.16), edge);
  block.position.set(0, th / 2, 0);
  const px = 300;
  const spineTex = paint(Math.round(LEN * px), Math.max(40, Math.round(th * px)), (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.fillStyle = shape;
    c.fillRect(w * 0.045, 0, w * 0.022, h);
    c.fillRect(w * 0.933, 0, w * 0.022, h);
    if (h > 200) { c.fillRect(w * 0.085, 0, w * 0.01, h); c.fillRect(w * 0.905, 0, w * 0.01, h); }
    // Grube książki mają miejsce na liczbę stron
    const two = h > 290;
    const cap = two ? Math.min(h * 0.4, 150) : h * 0.54;
    fitText(c, title.toUpperCase(), w / 2, two ? h * 0.52 + cap * 0.28 : h / 2 + cap / 2, w * 0.76, cap, ink);
    if (two) fitText(c, `${pages} STR.`, w / 2, h * 0.52 + cap * 0.28 + 78, w * 0.5, 44, ink);
  });
  const bulge = new THREE.PlaneGeometry(LEN, th, 1, 14);
  const pos = bulge.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, 0.13 * Math.sqrt(Math.max(0, 1 - ((pos.getY(i) / (th / 2)) * 0.97) ** 2)));
  bulge.computeVertexNormals();
  const spine = new THREE.Mesh(bulge, lambert({ map: spineTex, side: THREE.DoubleSide }));
  spine.position.set(0, th / 2, DEEP / 2 - 0.02);
  g.add(top, bottom, block, spine);
  g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  g.userData = { th, title };
  return g;
}
/* ----- Otwarta książka ----- */
const PW = 3.55;
const PH = 5.1;
const SEG = 28;
function pageTexture(kind, n, back) {
  const r = rng(n + 3);
  return paint(568, 816, (g, w, h) => {
    g.fillStyle = back ? '#fbeed4' : '#fff6e4';
    g.fillRect(0, 0, w, h);
    g.fillStyle = INK;
    const line = (y, from, to) => { g.beginPath(); g.roundRect(w * from, y, w * (to - from), 11, 5); g.fill(); };
    let y = h * 0.1;
    if (kind === 1) {  // rozdział
      fitText(g, 'ROZDZIAŁ', w / 2, h * 0.17, w * 0.5, 34, INK);
      fitText(g, String(n + 2), w / 2, h * 0.31, w * 0.4, 86, ME.colors.main);
      y = h * 0.38;
    } else if (kind === 2) {  // rycina
      g.fillStyle = ME.colors.light;
      g.fillRect(w * 0.12, h * 0.1, w * 0.76, h * 0.32);
      g.fillStyle = ME.colors.main;
      g.beginPath(); g.arc(w * 0.62, h * 0.24, w * 0.12, 0, TAU); g.fill();
      g.fillStyle = INK;
      g.beginPath(); g.moveTo(w * 0.12, h * 0.42); g.lineTo(w * 0.34, h * 0.25); g.lineTo(w * 0.52, h * 0.38); g.lineTo(w * 0.66, h * 0.31); g.lineTo(w * 0.88, h * 0.42); g.fill();
      y = h * 0.48;
    }
    g.fillStyle = 'rgba(21,17,14,.78)';
    let left = 3 + Math.floor(r() * 4);
    while (y < h * 0.86) {
      const last = --left === 0;
      line(y, left === 2 && r() > 0.5 ? 0.17 : 0.12, last ? 0.35 + r() * 0.35 : 0.88);
      y += h * 0.0345;
      if (last) { left = 3 + Math.floor(r() * 5); y += h * 0.012; }
    }
    line(h * 0.925, 0.47, 0.53);
  });
}

// Kartka w locie: kąt przy grzbiecie prowadzi, wolny brzeg zostaje z tyłu
function bend(geo, p, lag, lift, x0 = 0) {
  const pos = geo.attributes.position;
  const th = Math.PI * p;
  let x = x0;
  let y = lift;
  const step = PW / SEG;
  for (let i = 0; i <= SEG; i++) {
    const k = i / SEG;
    if (i) { const a = th - lag * Math.sin(th) * (k ** 0.8) + (1 - k) ** 4 * 0.5 * Math.cos(th) * (1 - Math.abs(Math.cos(th)) * 0.2); x += Math.cos(a) * step; y += Math.sin(a) * step; }
    for (const row of [0, 1]) pos.setXYZ(row * (SEG + 1) + i, x, Math.max(y, 0.02), (row ? 0.5 : -0.5) * PH);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}
const sheetGeo = () => new THREE.PlaneGeometry(PW, PH, SEG, 1);

export class World {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(W, H, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(24, W / H, 1, 200);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#d8c9f2', 2.0));
    this.sun = new THREE.DirectionalLight('#fff7e6', 2.0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -9, right: 9, top: 13, bottom: -9, near: 1, far: 70 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 5;
    this.scene.add(this.sun, this.sun.target);
    this.buildOpen();
    this.buildTowers();
  }

  buildOpen() {
    const g = this.open = new THREE.Group();
    const tex = [pageTexture(0, 0), pageTexture(1, 1), pageTexture(0, 2, true), pageTexture(2, 3), pageTexture(0, 4)];
    this.pageTex = tex;
    const plain = lambert({ color: ME.colors.main });
    this.rightHalf = new THREE.Group();
    this.leftHalf = new THREE.Group();
    const board = side => { const m = new THREE.Mesh(new THREE.BoxGeometry(PW + 0.16, 0.08, PH + 0.28), plain); m.position.set((side * (PW + 0.16)) / 2, -0.04, 0); return m; };
    const mat = (map, extra = {}) => lambert({ map, side: THREE.DoubleSide, ...extra });
    this.rightPage = new THREE.Mesh(sheetGeo(), mat(tex[0]));
    this.leftPage = new THREE.Mesh(sheetGeo(), mat(tex[4]));
    flipU(this.leftPage.geometry);
    const side = lambert({ color: '#eadab8' });
    this.rightBlock = new THREE.Mesh(new THREE.BoxGeometry(PW - 0.06, 1, PH - 0.02), side);
    this.leftBlock = new THREE.Mesh(new THREE.BoxGeometry(PW - 0.06, 1, PH - 0.02), side);
    this.rightHalf.add(board(1), this.rightBlock, this.rightPage);
    this.leftHalf.add(board(-1), this.leftBlock, this.leftPage);
    g.add(this.rightHalf, this.leftHalf);
    this.sheets = Array.from({ length: 16 }, (_, i) => {
      const geo = sheetGeo();
      const front = new THREE.Mesh(geo, lambert({ map: tex[i % 4], side: THREE.FrontSide }));
      const backGeo = geo.clone();
      flipU(backGeo);
      const back = new THREE.Mesh(backGeo, lambert({ map: tex[(i + 2) % 5], side: THREE.BackSide }));
      const s = new THREE.Group();
      s.add(front, back);
      s.userData = { geo, backGeo };
      g.add(s);
      return s;
    });
    g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    this.table = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.3, color: '#4a2a00' }));
    this.table.rotation.x = -Math.PI / 2;
    this.table.position.y = SKY - 0.1;
    this.table.receiveShadow = true;
    this.scene.add(g, this.table);
  }

  buildTowers() {
    this.towers = PEOPLE.map(person => {
      const g = new THREE.Group();
      g.position.x = person.x;
      const mine = person.name === 'TY';
      const face = paint(930, 300, (c, w, h) => { c.fillStyle = mine ? GOLD : INK; c.fillRect(0, 0, w, h); fitText(c, person.name, w / 2, h / 2 + 62, w * 0.78, 124, mine ? INK : PAPER); });
      const ink = lambert({ color: mine ? '#eda100' : '#2a221c' });
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.1, BASE, 2.5), [ink, ink, ink, ink, lambert({ map: face }), ink]);
      base.position.y = BASE / 2;
      base.castShadow = base.receiveShadow = true;
      g.add(base);
      const sets = [[0, 2], [1, 0], [2, 1], [3, 2], [5, 0]];
      const books = person.books.map(([title, pages, at], i) => {
        const [pair, kind] = title === 'Solaris' ? [-1, 0] : sets[i % sets.length];
        const colors = pair < 0 ? [person.pal.colors.main, GOLD, PAPER] : person.pal.covers[pair];
        const m = closedBook(title, pages, title === 'Chłopi' ? [person.pal.colors.deep, GOLD, PAPER] : colors, kind);
        m.userData.at = at;
        const r = rng(i * 31 + person.name.length * 7);
        m.userData.yaw = (r() - 0.5) * 0.16;
        m.userData.dx = (r() - 0.5) * 0.14;
        g.add(m);
        return m;
      });
      this.scene.add(g);
      return { g, base, books, person };
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), new THREE.ShadowMaterial({ opacity: 0.34, color: '#1c1050' }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.floor = floor;
  }

  view(pos, target, fov) {
    this.camera.position.set(...pos);
    this.camera.fov = fov;
    this.camera.lookAt(...target);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H];
  }

  // Otwarta książka; flips: lista postępów kartek w locie, read: ile już przeczytane, shut: zamykanie
  poseOpen({ flips, read, shut, x = 0, y = 0, rx = 0, ry = 0, s = 1 }) {
    const g = this.open;
    g.position.set(x, SKY + y, 0);
    g.rotation.set(rx, ry, 0);
    g.scale.setScalar(s);
    const total = 0.95;
    const hr = lerp(total, 0.05, read);
    const hl = total - hr + 0.05;
    for (const [block, page, h, sign] of [[this.rightBlock, this.rightPage, hr, 1], [this.leftBlock, this.leftPage, hl, -1]]) {
      block.scale.y = h * 0.86;
      block.position.set((sign * PW) / 2, (h * 0.86) / 2, 0);
      const pos = page.geometry.attributes.position;
      for (let i = 0; i <= SEG; i++) {
        const k = i / SEG;
        const yy = h * (1 - 0.9 * Math.exp(-k * 9)) * (1 - 0.1 * k) + 0.02;
        for (const row of [0, 1]) pos.setXYZ(row * (SEG + 1) + i, sign * k * PW, yy, (row ? 0.5 : -0.5) * PH);
      }
      pos.needsUpdate = true;
      page.geometry.computeVertexNormals();
    }
    this.leftHalf.rotation.z = -Math.PI * shut;
    this.leftHalf.position.y = shut * 1.02;
    this.sheets.forEach((sheet, i) => {
      const p = flips[i];
      sheet.visible = p !== undefined && p > 0 && p < 1;
      if (!sheet.visible) return;
      const lift = lerp(hr, hl, p) * 0.35;
      for (const geo of [sheet.userData.geo, sheet.userData.backGeo]) bend(geo, p, 1.05, lift);
    });
  }

  poseTowers(t) {
    const shock = (x, at, size) => { const d = t - at - Math.abs(x) * 0.018; return d <= 0 ? 0 : size * Math.exp(-5 * d) * Math.abs(Math.sin(d * 13)); };
    this.towers.forEach(tower => {
      const { person, books, base } = tower;
      // Ogromna książka podrzuca sąsiadów
      const hop = person.name === 'BARTEK' ? 0 : shock(person.x - PITCH, 12, 0.75);
      const late = person.name === 'TY' ? 0 : shock(person.x, 18.75, 0.3);
      tower.g.position.y = hop + late;
      let y = BASE;
      // Ugięcie wieży po lądowaniu
      let squash = 0;
      books.forEach(b => { const at = b.userData.at; if (at !== undefined) squash += ring(t - at, 4.2, 8) * (b.userData.th > 3 ? 0.13 : 0.07); });
      base.scale.y = 1 - squash * 0.6;
      y *= base.scale.y;
      books.forEach((b, i) => {
        const { at, th, yaw, dx } = b.userData;
        const time = at === undefined ? 99 : t - at;
        const big = th > 3;
        const fall = big ? 0.5 : 0.34;
        b.visible = time > -fall && !(b.userData.title === 'Solaris' && time < 0);  // Solaris spada osobno (poseDrop)
        if (!b.visible) return;
        const sway = (ring(time - 0.02, 2.4, 4) * 0.05 + (tower.g.position.y > 0 ? Math.sin(t * 30 + i * 2) * 0.03 * tower.g.position.y : 0)) * (1 + i * 0.3);
        const k = clamp(1 + time / fall);
        const sq = 1 - squash;
        b.scale.set(1, sq, 1);
        b.position.set(dx + sway, time < 0 ? y + (big ? 15 : 12) * (1 - k * k) : y, 0);
        b.rotation.set(0, yaw + (time < 0 ? (1 - k) * (big ? 0.5 : 1.6) : ring(time, 3, 6) * 0.06), time < 0 ? (1 - k) * (i % 2 ? 0.35 : -0.35) : ring(time, 3.5, 7) * 0.05);
        if (time >= 0) y += th * sq;
      });
      tower.top = y + tower.g.position.y;
    });
  }

  // Solaris: z otwartej książki prosto na wieżę „TY”. k = lot 0..1, hop = podskok przed spadnięciem
  poseFlight(k, hop) {
    const book = this.towers[1].books[3];
    const to = BASE + (890 + 420 + 352) * PAGE;
    const e = ease.sine(k);
    book.visible = true;
    book.scale.set(lerp(1.82, 1, e), lerp(0.86, 1, e), lerp(1.74, 1, e));
    book.position.set(lerp(0.6, book.userData.dx, e), lerp(SKY + hop, to, k ** 1.7), 0);
    book.rotation.set(0, lerp(-Math.PI / 2, TAU + book.userData.yaw, e), Math.sin(k * Math.PI) * 0.35);
  }

  render() { this.renderer.render(this.scene, this.camera); }
}

function flipU(geo) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
}
export { BASE, GOLD, LEN, PAGE, PITCH, SKY, spring };
