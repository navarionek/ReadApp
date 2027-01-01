/* ----------------- Wrapped: paleta z koloru osoby ----------------- */
// Każdy ma w Czytanku swój kolor, więc jego Wrapped składa się tylko z odcieni tego koloru oraz
// czerni i papieru. Odcienie liczymy w OKLCH: tam ta sama jasność L wygląda równie jasno w każdej
// barwie, więc napisy są czytelne niezależnie od tego, co ktoś wybierze.
const INK = '#15110e';
const PAPER = '#fff6e4';

// Kolor bywa zmienną CSS (var(--series-3)); do liczenia potrzebna jest gotowa wartość
export function resolveColor(color) {
  const m = /^var\((--[\w-]+)\)$/.exec(color || '');
  const hex = m ? getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim() : color;
  return /^#[\da-f]{6}$/i.test(hex || '') ? hex : '#2a78d6';
}

const linear = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(x => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
function toLch(hex) {
  const [r, g, b] = linear(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, C: Math.hypot(A, B), H: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}
function toHex(L, C, H) {
  // Za mocne nasycenie zmniejszamy, aż kolor zmieści się na ekranie
  for (let c = C; ; c = Math.max(0, c - 0.004)) {
    const a = c * Math.cos((H * Math.PI) / 180);
    const b = c * Math.sin((H * Math.PI) / 180);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (c === 0 || rgb.every(x => x > -0.002 && x < 1.002)) {
      return `#${rgb.map(x => Math.min(1, Math.max(0, x))).map(x => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)).map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('')}`;
    }
  }
}
const luminance = hex => { const [r, g, b] = linear(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (x, y) => { const [a, b] = [luminance(x), luminance(y)].sort((p, q) => q - p); return (a + 0.05) / (b + 0.05); };
// Czytelny napis na dowolnym kolorze
export const inkOn = bg => (contrast(bg, INK) >= contrast(bg, PAPER) ? INK : PAPER);

// Drugi kolor apki: z naprzeciwka kręgu barw (pomarańcz do niebieskiego itd.), zawsze na tyle jasny, że pisze się
// na nim czernią. Żółcie są jaśniejsze, bo ciemne wychodzą brudne; do szarości bez odcienia pasuje złoty.
export function popOf(color, turn = 180) {
  const base = toLch(resolveColor(color));
  if (base.C < 0.025 && turn === 180) return '#ffc93c';
  const H = (base.H + turn) % 360;
  const yellow = Math.max(0, 1 - Math.abs(H - 95) / 50);
  return toHex(0.72 + 0.17 * yellow, 0.17, H);
}

// Tło kart w ciemnym motywie: bardzo ciemny, przygaszony odcień koloru osoby. Szary zostaje szary.
export function duskOf(color) {
  const { C, H } = toLch(resolveColor(color));
  return toHex(0.265, Math.min(C, 0.04), H);
}

export function paletteOf(color) {
  const base = toLch(resolveColor(color));
  // Szary, czarny i biały zostają szarościami; blade kolory w ciemnych odcieniach trochę nasycamy
  const strong = base.C < 0.025 ? base.C : Math.max(base.C, 0.12);
  // Ciemny żółty wychodzi zgniłozielony, więc przyciemniany żółty skręca w stronę bursztynu
  const hue = L => (base.H > 70 && base.H < 125 ? base.H - (base.H - 55) * Math.min(1, Math.max(0, (0.9 - L) / 0.4)) : base.H);
  const tone = (L, k = 1) => toHex(L, strong * k, hue(L));
  // Tło w dokładnym kolorze osoby; prawie czarny lekko rozjaśniamy, żeby czarne elementy nie znikały
  const L = Math.min(0.95, Math.max(0.32, base.L));
  const main = L === base.L ? resolveColor(color).toLowerCase() : toHex(L, base.C, base.H);
  const c = {
    ink: INK, paper: PAPER, main,
    glow: L < 0.5 ? tone(0.56) : main,  // kolor osoby na czarnym tle
    dark: tone(0.27, 0.6), deep: tone(0.4), mid: tone(Math.min(0.68, Math.max(0.56, base.L))), soft: tone(0.76, 0.85), light: tone(0.86, 0.8), pale: tone(0.93, 0.4),
  };
  // Motyw strony: bg = tło, fg = tekst, a/b/c = wycinanki
  const fg = inkOn(main);
  const onMain = fg === INK
    ? { a: L > 0.78 ? tone(L - 0.24) : tone(Math.min(0.92, L + 0.22), 0.75), b: L > 0.78 ? tone(L - 0.12) : PAPER, c: L > 0.78 ? c.deep : tone(L - 0.27) }
    : { a: tone(L > 0.45 ? L - 0.22 : L + 0.2), b: INK, c: c.light };
  const themes = {
    main: { bg: main, fg, ...onMain },
    deep: { bg: c.deep, fg: PAPER, a: c.light, b: c.soft, c: c.mid },
    light: { bg: c.light, fg: INK, a: tone(0.57), b: c.deep, c: PAPER },
    pale: { bg: c.pale, fg: INK, a: c.mid, b: c.deep, c: c.light },
    ink: { bg: INK, fg: PAPER, a: c.light, b: c.mid, c: c.soft },
    paper: { bg: PAPER, fg: INK, a: c.mid, b: c.deep, c: c.light },
  };
  return {
    colors: c, themes,
    // Okładki zastępcze książek: [tło, wycinanka, napis]
    covers: [[c.mid, c.light, INK], [c.deep, c.soft, PAPER], [c.light, c.mid, INK], [c.dark, c.mid, PAPER], [c.pale, c.deep, INK], [c.soft, c.deep, INK]],
    stack: [c.light, c.mid, PAPER, c.soft, c.pale],
  };
}

// Paleta aktualnie otwartego Wrapped (odtwarzacz jest zawsze jeden)
export const COLORS = {};
export const THEMES = {};
export const COVER_PAIRS = [];
export const STACK = [];
export function usePalette(color) {
  const p = paletteOf(color);
  Object.assign(COLORS, p.colors);
  Object.assign(THEMES, p.themes);
  COVER_PAIRS.splice(0, Infinity, ...p.covers);
  STACK.splice(0, Infinity, ...p.stack);
}
