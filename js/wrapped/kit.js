import { avatar } from '../ranking.js';

/* ----------------- Wrapped: klocki, z których składają się strony ----------------- */
// Płaskie kolory plakatowe: bg = tło, fg = tekst, a/b/c = wycinanki
export const COLORS = {
  tomato: '#ff4a1c', cobalt: '#2b3cff', lemon: '#ffd91a', pink: '#ff9bd2', forest: '#0a5c3c',
  mint: '#a9f0c4', ink: '#15110e', lilac: '#bfa8ff', paper: '#fff6e4', sky: '#8fd3ff',
};
const C = COLORS;
export const THEMES = {
  tomato: { bg: C.tomato, fg: C.ink, a: C.lemon, b: C.paper, c: C.cobalt },
  cobalt: { bg: C.cobalt, fg: C.paper, a: C.lemon, b: C.pink, c: C.mint },
  lemon: { bg: C.lemon, fg: C.ink, a: C.tomato, b: C.cobalt, c: C.paper },
  pink: { bg: C.pink, fg: C.ink, a: C.tomato, b: C.cobalt, c: C.paper },
  forest: { bg: C.forest, fg: C.paper, a: C.lemon, b: C.mint, c: C.pink },
  mint: { bg: C.mint, fg: C.ink, a: C.forest, b: C.tomato, c: C.paper },
  ink: { bg: C.ink, fg: C.paper, a: C.lemon, b: C.tomato, c: C.pink },
  lilac: { bg: C.lilac, fg: C.ink, a: C.cobalt, b: C.lemon, c: C.tomato },
  paper: { bg: C.paper, fg: C.ink, a: C.tomato, b: C.cobalt, c: C.lemon },
};
export const SPINES = [C.tomato, C.cobalt, C.lemon, C.pink, C.forest, C.mint, C.lilac, C.sky, C.paper];

/* ----- Budowanie elementów ----- */
// Dzieci: elementy, teksty albo tablice (tekst zawsze jako węzeł tekstowy, nigdy HTML)
export function h(tag, cls, ...children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.append(...children.flat(3).filter(c => c !== null && c !== undefined && c !== false).map(c => (c instanceof Node ? c : String(c))));
  return node;
}
export const style = (node, props) => {
  Object.entries(props).forEach(([k, v]) => (k.startsWith('--') ? node.style.setProperty(k, v) : (node.style[k] = v)));
  return node;
};
export const delay = (node, ms) => style(node, { '--d': `${Math.round(ms)}ms` });
export const b = text => h('strong', '', text);

// Stały rysunek SVG z kodu (nigdy z danych użytkownika)
export function svg(viewBox, markup, cls = '', fill = false) {
  const box = document.createElement('div');
  box.innerHTML = `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="${cls}"${fill ? ' preserveAspectRatio="xMidYMid slice"' : ''}>${markup}</svg>`;
  return box.firstChild;
}

// Zdanie wjeżdżające od dołu
export const say = (ms, ...children) => delay(h('p', 'wr-say rise', ...children), ms);
export const small = (ms, ...children) => delay(h('p', 'wr-small rise', ...children), ms);

// Linia dopasowana szerokością liter do szerokości kadru (max = największy rozmiar pisma w % szerokości)
export function fit(text, { max = 24, at = 0, cls = '', tag = 'div', still = false } = {}) {
  const line = h('span', 'fit-in', text);
  const node = h(tag, `fit ${still ? '' : 'stretch'} ${cls}`, line);
  node.dataset.max = String(max);
  node.dataset.text = text;
  return delay(node, at);
}

// Im węższe litery, tym odrobinę cieńsze, bo inaczej zlewają się w plamę
const setWidth = (node, pct) => {
  node.style.setProperty('--wdth', `${pct}%`);
  node.style.setProperty('--wght', String(Math.round(740 + 160 * Math.min(1, (pct - 50) / 45))));
};

// Dla każdej linii: najszersza odmiana fontu, która się mieści; gdy i najwęższa nie wchodzi, mniejsze pismo
export function fitLines(root, size) {
  root.classList.add('measuring');
  root.querySelectorAll('.fit').forEach(node => {
    const line = node.firstChild;
    const pad = getComputedStyle(node);
    const target = node.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
    if (target <= 0) return;
    // Licznik pokazuje na starcie 0, a miejsce trzeba zostawić na wynik końcowy
    const now = line.textContent;
    line.textContent = node.dataset.text;
    let font = Number(node.dataset.max) * size.u;
    const set = px => { node.style.fontSize = `${px}px`; };
    const widthAt = pct => { setWidth(node, pct); return line.offsetWidth; };
    set(font);
    const narrow = widthAt(50);
    if (narrow > target) {
      font *= target / narrow;
      set(font * 0.995);
    } else if (widthAt(150) > target) {
      let lo = 50;
      let hi = 150;
      for (let i = 0; i < 7; i++) {
        const mid = (lo + hi) / 2;
        if (widthAt(mid) <= target) lo = mid; else hi = mid;
      }
      setWidth(node, lo);
    }
    line.textContent = now;
  });
  root.classList.remove('measuring');
}

/* ----- Liczby i słowa ----- */
export const num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, Math.abs(n) >= 10000 ? '\u00a0' : '');
export const dec = (n, digits = 1) => (Number.isInteger(Number(n.toFixed(digits))) ? String(Math.round(n)) : n.toFixed(digits).replace('.', ','));
export const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
export const MONTHS_OF = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
export const dayLabel = (d, year) => {
  const date = new Date(year, 0, 1 + d);
  return `${date.getDate()} ${MONTHS_OF[date.getMonth()]}`;
};
export const title = book => book.title || 'bez tytułu';
// Długi tytuł skrócony na granicy słowa
export const short = (text, max = 42) => {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.6)).replace(/[\s,.:;–-]+$/, '')}…`;
};

/* ----- Losowość zależna od tekstu: ta sama książka zawsze wygląda tak samo ----- */
export function seeded(text) {
  let a = 2166136261;
  for (let i = 0; i < text.length; i++) a = Math.imul(a ^ text.charCodeAt(i), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ----- Okładka ----- */
// Bez zdjęcia: mała plakatowa okładka z tytułem (kolor i wycinanka zależą od tytułu)
export const COVER_PAIRS = [
  [C.tomato, C.lemon, C.ink], [C.cobalt, C.pink, C.paper], [C.forest, C.lemon, C.paper], [C.lemon, C.cobalt, C.ink],
  [C.pink, C.tomato, C.ink], [C.ink, C.tomato, C.paper], [C.mint, C.forest, C.ink], [C.lilac, C.cobalt, C.ink],
];
export function coverLook(book) {
  const rnd = seeded(title(book));
  const [bg, shape, ink] = COVER_PAIRS[Math.floor(rnd() * COVER_PAIRS.length)];
  return { bg, shape, ink, kind: Math.floor(rnd() * 4) };
}
const SHAPES = [
  '<circle cx="60" cy="108" r="46"/>',
  '<path d="M-5 155L45 70l22 34 18-26 40 77z"/>',
  '<path d="M20 150V90a40 40 0 0180 0v60z"/>',
  '<path d="M0 90q30-26 60 0t60 0v60H0z"/>',
];

export function cover(book, cls = '') {
  const box = h('div', `wr-cover ${cls}`);
  const placeholder = () => {
    const look = coverLook(book);
    style(box, { background: look.bg, color: look.ink });
    box.replaceChildren(svg('0 0 120 150', `<g fill="${look.shape}">${SHAPES[look.kind]}</g>`, 'wr-cover-art'), h('span', 'wr-cover-title', short(title(book), 48)));
  };
  if (!book.cover_url) placeholder();
  else {
    const img = document.createElement('img');
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.draggable = false;
    img.src = book.cover_url;
    img.addEventListener('error', placeholder);
    box.append(img);
  }
  return box;
}

/* ----- Osoba ----- */
export function face(reader, cls = '') {
  return h('span', `wr-face ${cls}`, avatar(reader, new Map([[reader.key, reader.color]]), 'rank-avatar-lg'));
}

/* ----- Płótno w rozmiarze podanym w % szerokości strony ----- */
export function canvas(ctx, wide, high, cls = '') {
  const node = h('canvas', cls);
  const { u } = ctx.size;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  node.width = Math.round(wide * u * dpr);
  node.height = Math.round(high * u * dpr);
  style(node, { width: `${wide * u}px`, height: `${high * u}px` });
  const g = node.getContext('2d');
  g.scale(u * dpr, u * dpr);  // rysujemy w tych samych jednostkach co CSS: 1 = 1% szerokości
  return { node, g, w: wide, h: high };
}

export const ease = {
  out: x => 1 - (1 - x) ** 3,
  inOut: x => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2),
  linear: x => x,
  back: x => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2,
  expo: x => (x === 1 ? 1 : 1 - 2 ** (-10 * x)),
};

export const countTo = (ctx, node, to, { at = 300, dur = 1600, format = num } = {}) => ctx.tween({
  at, dur, ease: ease.expo, on: k => { node.textContent = format(to * k); },
});
