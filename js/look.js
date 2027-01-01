import { fitAll } from './cover.js';
import { contrast, duskOf, inkOn, paletteOf, popOf } from './wrapped/palette.js';

/* ----------------- Wygląd apki w kolorze osoby (look.css) ----------------- */
// Ta sama paleta co we Wrapped i ustawieniach: każdy motyw (main, deep, light, pale) to tło, napis i trzy
// wycinanki. Całej apce dajemy je jako zmienne na <html> (--main-bg, --deep-a…), a pojedynczym elementom
// w kolorze innej osoby (wiersz rankingu, podium) jako --bg --fg --a --b --c.
const PAPER = '#fffdf8';  // karty w jasnym i ciemnym motywie (look.css: --bg-card)
const NIGHT = '#241d18';
const cache = new Map();

// Zalogowana osoba (albo oglądana): jej kolor kontrastowy bywa własny i siedzi na <html>
let own = null;
try { own = localStorage.getItem('myColor')?.toLowerCase(); } catch { /* dojdzie z profilem */ }

function popVars(pop) {
  const ink = inkOn(pop);
  return { '--pop': pop, '--pop-ink': ink, '--pop-inv': inkOn(ink) };  // napis na nim i odwrotność napisu
}

function palette(color) {
  if (!cache.has(color)) cache.set(color, paletteOf(color));
  return cache.get(color);
}

// Pierwszy odcień, którym da się pisać na danym tle
const readable = (shades, bg, min = 4.5) => shades.find(c => contrast(c, bg) >= min) || shades[shades.length - 1];

export function paintLook(color, remember = true, pop = null) {
  own = color.toLowerCase();
  const { themes, colors } = palette(color);
  const vars = {};
  for (const name of ['main', 'deep', 'light', 'pale']) {
    for (const [key, value] of Object.entries(themes[name])) vars[`--${name}-${key}`] = value;
  }
  vars['--main-inv'] = inkOn(themes.main.fg);
  Object.assign(vars, popVars(pop || popOf(color)));
  vars['--dusk'] = duskOf(color);
  vars['--soft'] = colors.soft;
  vars['--glow'] = readable([colors.main, colors.glow, colors.soft], '#15110e', 4);
  vars['--accent-day'] = readable([colors.main, colors.mid, colors.deep, colors.dark], PAPER);
  vars['--accent-night'] = readable([colors.main, colors.soft, colors.light], NIGHT);
  for (const [key, value] of Object.entries(vars)) document.documentElement.style.setProperty(key, value);
  if (!remember) return;
  try {
    localStorage.setItem('look', JSON.stringify(vars));  // index.html ustawia je przed pierwszą klatką
  } catch { /* bez pamięci kolory dojdą po wczytaniu profilu */ }
}

// Element w kolorze konkretnej osoby
export function tint(node, color, theme = 'main') {
  for (const [key, value] of Object.entries(palette(color).themes[theme])) node.style.setProperty(`--${key}`, value);
  // Moje elementy biorą kolor kontrastowy z <html>, inne osoby mają dobrany automatycznie
  for (const [key, value] of Object.entries(popVars(popOf(color)))) {
    if (color.toLowerCase() === own) node.style.removeProperty(key);
    else node.style.setProperty(key, value);
  }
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
