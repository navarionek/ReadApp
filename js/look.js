import { fitAll } from './cover.js';
import { contrast, inkOn, oppositeOf, paletteOf } from './wrapped/palette.js';

/* ----------------- Wygląd apki w kolorze osoby (look.css) ----------------- */
// Ta sama paleta co we Wrapped i ustawieniach: każdy motyw (main, deep, light, pale) to tło, napis i trzy
// wycinanki. Całej apce dajemy je jako zmienne na <html> (--main-bg, --deep-a…), a pojedynczym elementom
// w kolorze innej osoby (wiersz rankingu, podium) jako --bg --fg --a --b --c.
const PAPER = '#fffdf8';  // karty w jasnym i ciemnym motywie (look.css: --bg-card)
const NIGHT = '#241d18';
const GOLD = '#ffc93c';
const cache = new Map();

function palette(color) {
  if (!cache.has(color)) cache.set(color, paletteOf(color));
  return cache.get(color);
}

// Pierwszy odcień, którym da się pisać na danym tle
const readable = (shades, bg, min = 4.5) => shades.find(c => contrast(c, bg) >= min) || shades[shades.length - 1];

export function paintLook(color) {
  const { themes, colors } = palette(color);
  const vars = {};
  for (const name of ['main', 'deep', 'light', 'pale']) {
    for (const [key, value] of Object.entries(themes[name])) vars[`--${name}-${key}`] = value;
  }
  vars['--main-inv'] = inkOn(themes.main.fg);
  // Złota pieczęć z miejscem zginęłaby na żółtym kaflu: wtedy jest czarna
  const golden = [1, 3, 5].every(i => Math.abs(parseInt(themes.main.bg.slice(i, i + 2), 16) - parseInt(GOLD.slice(i, i + 2), 16)) < 75);
  vars['--seal-bg'] = golden ? '#15110e' : GOLD;
  vars['--seal-fg'] = golden ? GOLD : '#15110e';
  // Pasek nagrody na Starcie: kolor naprzeciwko koloru osoby
  const prize = oppositeOf(color) || vars['--seal-bg'];
  vars['--prize-bg'] = prize;
  vars['--prize-fg'] = inkOn(prize);
  vars['--soft'] = colors.soft;
  vars['--glow'] = readable([colors.main, colors.glow, colors.soft], '#15110e', 4);
  vars['--accent-day'] = readable([colors.main, colors.mid, colors.deep, colors.dark], PAPER);
  vars['--accent-night'] = readable([colors.main, colors.soft, colors.light], NIGHT);
  for (const [key, value] of Object.entries(vars)) document.documentElement.style.setProperty(key, value);
  try {
    localStorage.setItem('look', JSON.stringify(vars));  // index.html ustawia je przed pierwszą klatką
  } catch { /* bez pamięci kolory dojdą po wczytaniu profilu */ }
}

// Element w kolorze konkretnej osoby
export function tint(node, color, theme = 'main') {
  for (const [key, value] of Object.entries(palette(color).themes[theme])) node.style.setProperty(`--${key}`, value);
  return node;
}

/* ----- Napisy na całą szerokość ----- */
// .fit w index.html: litery rozciągają się do szerokości kafla. Liczymy od nowa, gdy zmieni się tekst, szerokość
// okna albo ekran (ukryty nie ma wymiarów).
let queued = false;

export function refit() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    if (!document.documentElement.classList.contains('eink')) fitAll(document.getElementById('app-screens'));
  });
}

export function initLook() {
  const watch = new MutationObserver(refit);
  document.querySelectorAll('#app-screens .fit').forEach(node => watch.observe(node, { childList: true, characterData: true, subtree: true }));
  new ResizeObserver(refit).observe(document.getElementById('app-screens'));
  document.fonts?.load('900 40px Anybody', 'Ażół2').then(refit, () => {});
}
