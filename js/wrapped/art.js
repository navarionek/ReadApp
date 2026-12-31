import { COLORS as C, THEMES } from './kit.js';

/* ----------------- Wrapped: wycinanki (stałe rysunki SVG) ----------------- */
// Rysunki z kolorami są funkcjami, bo paleta zależy od osoby, której Wrapped jest otwarty

// Okładka: otwarta książka, z której wylatują historie
export const openBook = () => `
  <g class="art-rays" style="transform-origin:100px 112px">${Array.from({ length: 16 }, (_, i) => `<path d="M100 112L92 -60h16z" fill="${i % 2 ? THEMES.main.a : THEMES.main.b}" transform="rotate(${i * 22.5} 100 112)"/>`).join('')}</g>
  <circle cx="100" cy="112" r="47" fill="${THEMES.main.c}"/>
  <g class="art-fly" style="--x:-34px;--r:-30deg;--d:900ms"><path d="M100 82l5.6 12 13 1.6-9.6 9 2.5 13-11.500-6.400-11.500 6.400 2.500-13-9.600-9 13-1.600z" fill="${C.deep}"/></g>
  <g class="art-fly" style="--x:4px;--r:16deg;--d:1300ms"><path d="M104 84a17 17 0 1010 27 14 14 0 01-10-27z" fill="${C.ink}"/></g>
  <g class="art-fly" style="--x:40px;--r:24deg;--d:1700ms"><path d="M84 100q16-18 32 0-16 18-32 0z" fill="${C.soft}"/><circle cx="100" cy="100" r="6" fill="${C.ink}"/></g>
  <g class="art-book" style="transform-origin:100px 150px">
    <path d="M100 124C84 112 56 110 28 116v46c28-6 56-4 72 8 16-12 44-14 72-8v-46c-28-6-56-4-72 8z" fill="${C.ink}"/>
    <path d="M97 126C82 116 58 114 34 118v36c24-3 48-1 63 8z" fill="${C.paper}"/>
    <path d="M103 126c15-10 39-12 63-8v36c-24-3-48-1-63 8z" fill="${C.paper}"/>
    <path d="M44 126c16-1 30 1 42 6M44 135c16-1 30 1 42 6M44 144c12-1 22 0 30 3M156 126c-16-1-30 1-42 6M156 135c-16-1-30 1-42 6M156 144c-12-1-22 0-30 3" stroke="${C.ink}" stroke-width="2.600" stroke-linecap="round" fill="none" opacity=".85"/>
  </g>`;

// Rzeczy do porównań ze stosem kartek; 1 jednostka = 1 cm, stoją na dole swojego obrazka
export const things = () => [
  { cm: 10, w: 12, one: 'kubek', of: 'kubka', art: `<path d="M0 0h8.500v8.200a1.800 1.800 0 01-1.800 1.800H1.800A1.800 1.800 0 010 8.200z" fill="${C.mid}"/><path d="M8.500 2h1a2.300 2.300 0 010 5.200h-1" fill="none" stroke="${C.mid}" stroke-width="1.300"/><path d="M0 3h8.500v1.600H0z" fill="${C.paper}"/>` },
  { cm: 30, w: 8, one: 'butelka wina', of: 'butelki wina', art: `<path d="M2.600 0h2.800v9.500C7 11.500 8 12.500 8 15v13.500A1.500 1.500 0 016.500 30h-5A1.500 1.500 0 010 28.500V15c0-2.500 1-3.500 2.600-5.500z" fill="${C.deep}"/><path d="M0 17h8v7.500H0z" fill="${C.paper}"/><path d="M2.600 0h2.800v3.500H2.600z" fill="${C.mid}"/>` },
  { cm: 45, w: 30, one: 'siedzący kot', of: 'siedzącego kota', art: `<path d="M6 45c-5-9-2-21 3-27C7 14 6 8 7 0l6.500 5h5L25 0c1 8 0 13-2 17 5 6 8 18 5 28z" fill="${C.ink}"/><circle cx="12.600" cy="11" r="1.700" fill="${C.light}"/><circle cx="19.400" cy="11" r="1.700" fill="${C.light}"/><path d="M15 14.500h2L16 16z" fill="${C.soft}"/><path d="M27 43c5 1 5-7 1.500-11" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" fill="none"/>` },
  { cm: 85, w: 60, one: 'pralka', of: 'pralki', art: `<rect width="60" height="85" rx="3" fill="${C.paper}"/><rect x="5" y="5" width="50" height="10" rx="2" fill="${C.soft}"/><circle cx="48" cy="10" r="3" fill="${C.mid}"/><circle cx="30" cy="49" r="21" fill="${C.ink}"/><circle cx="30" cy="49" r="15.500" fill="${C.soft}"/><path d="M14.500 50q8-6 15.500 0t15.500 0a15.500 15.500 0 01-31 0z" fill="${C.deep}"/>` },
  { cm: 180, w: 62, one: 'lodówka', of: 'lodówki', art: `<rect width="62" height="180" rx="4" fill="${C.pale}"/><path d="M0 62h62" stroke="${C.ink}" stroke-width="2.500"/><path d="M8 36v18M8 72v30" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/><rect x="34" y="22" width="14" height="14" fill="${C.mid}"/>` },
];

// Pałac Kultury i Nauki, 237 m (1 jednostka = 1 m)
export const PALACE = `
  <path d="M48.500 0h3l1.500 42h-6z"/><rect x="43" y="40" width="14" height="12"/><rect x="38" y="50" width="24" height="16"/>
  <rect x="32" y="64" width="36" height="116"/><rect x="28" y="72" width="6" height="22"/><rect x="66" y="72" width="6" height="22"/>
  <rect x="18" y="156" width="64" height="40"/><rect x="0" y="188" width="100" height="49"/><rect x="0" y="180" width="8" height="12"/><rect x="92" y="180" width="8" height="12"/>`;
export const PALACE_WINDOWS = `<path d="M38 72v100M44 72v100M50 72v100M56 72v100M62 72v100M8 196v34M20 196v34M32 200v30M68 200v30M80 196v34M92 196v34" stroke-width="2.200" stroke-linecap="round" fill="none"/>`;

// Minki ocen: uśmiech, kreska, podkówka
export const FACES = {
  up: '<path d="M27 56q23 30 46 0z"/>',
  mid: '<path d="M30 64h40" stroke-width="7" stroke-linecap="round"/>',
  down: '<path d="M30 71q20-20 40 0" fill="none" stroke-width="7" stroke-linecap="round"/>',
};
export const faceArt = (kind, bg, ink = C.ink) => `<circle cx="50" cy="50" r="50" fill="${bg}"/><g class="art-blink" style="transform-origin:50px 38px" fill="${ink}"><circle cx="34" cy="38" r="6"/><circle cx="66" cy="38" r="6"/></g><g fill="${ink}" stroke="${ink}" stroke-width="0">${FACES[kind]}</g>`;

export const turtle = () => `<path d="M14 40a26 22 0 0152 0z" fill="${C.deep}"/><path d="M26 40l6-13h16l6 13M32 27l-6-5M48 27l6-5" stroke="${C.pale}" stroke-width="2.500" fill="none"/><path d="M66 40c2-9 6-13 11-12s6 10-1 12z" fill="${C.pale}"/><circle cx="77" cy="33" r="1.500" fill="${C.ink}"/><path d="M12 40h58v3H12zM20 43h9v6h-9zM52 43h9v6h-9z" fill="${C.pale}"/>`;

// Karty czytelnicze (viewBox 0 0 200 200)
const bricks = () => Array.from({ length: 5 }, (_, r) => Array.from({ length: 5 }, (_, c) => {
  const x = c * 46 - (r % 2 ? 23 : 0) - 8;
  return `<rect class="art-brick" style="--d:${900 + (r * 5 + c) * 45}ms" x="${x}" y="${172 - r * 27}" width="42" height="23" rx="2" fill="${[C.mid, C.light, C.paper][(r * 2 + c) % 3]}"/>`;
}).join('')).join('');

export const cardArt = id => ({
  brick: { bg: C.deep, art: `${bricks()}<circle cx="150" cy="34" r="18" fill="${C.soft}"/>` },
  express: { bg: C.light, art: `<path d="M0 158h200v42H0z" fill="${C.ink}"/><path class="art-dash" d="M-40 176h280" stroke="${C.light}" stroke-width="5" stroke-dasharray="22 18"/><g class="art-shake"><path d="M18 64h96c40 0 66 30 72 72v22H18z" fill="${C.mid}"/><path d="M118 78c22 2 38 16 46 36h-46z" fill="${C.soft}"/><path d="M30 80h24v32H30zM62 80h24v32H62z" fill="${C.paper}"/><path d="M18 126h166" stroke="${C.paper}" stroke-width="6"/><circle cx="48" cy="158" r="13" fill="${C.deep}"/><circle cx="88" cy="158" r="13" fill="${C.deep}"/><circle cx="150" cy="158" r="13" fill="${C.deep}"/></g><g class="art-wind" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"><path d="M10 26h46M84 40h60M30 50h24"/></g>` },
  metronome: { bg: C.pale, art: `<path d="M76 30h48l32 150H44z" fill="${C.deep}"/><path d="M84 46h32l16 86H68z" fill="${C.paper}"/><path d="M100 60v62M90 72h20M90 88h20M90 104h20" stroke="${C.ink}" stroke-width="3"/><g class="art-swing" style="transform-origin:100px 150px"><path d="M100 150V26" stroke="${C.mid}" stroke-width="6" stroke-linecap="round"/><path d="M86 56h28l-5 22H91z" fill="${C.mid}"/></g><circle cx="100" cy="150" r="9" fill="${C.light}"/><path d="M36 180h128v10H36z" fill="${C.ink}"/>` },
  compass: { bg: C.mid, art: `<circle cx="100" cy="100" r="78" fill="${C.ink}"/><circle cx="100" cy="100" r="66" fill="${C.paper}"/>${Array.from({ length: 24 }, (_, i) => `<path d="M100 38v${i % 6 ? 6 : 14}" stroke="${C.ink}" stroke-width="${i % 6 ? 2 : 5}" transform="rotate(${i * 15} 100 100)"/>`).join('')}<g class="art-needle" style="transform-origin:100px 100px"><path d="M100 46l13 54H87z" fill="${C.mid}"/><path d="M100 154l13-54H87z" fill="${C.deep}"/></g><circle cx="100" cy="100" r="7" fill="${C.light}"/>` },
  machine: { bg: C.soft, art: `<path d="M52 18h96v14H52zM52 168h96v14H52z" fill="${C.ink}"/><path d="M62 32h76c0 40-28 50-28 68s28 28 28 68H62c0-40 28-50 28-68S62 72 62 32z" fill="${C.paper}"/><path d="M72 58h56c-6 18-22 26-28 40-6-14-22-22-28-40z" fill="${C.mid}"/><path d="M68 162c4-20 20-26 32-34 12 8 28 14 32 34z" fill="${C.mid}"/><path class="art-sand" d="M100 98v34" stroke="${C.mid}" stroke-width="4" stroke-dasharray="5 4"/><g class="art-orbit" style="transform-origin:100px 100px"><circle cx="100" cy="6" r="8" fill="${C.deep}"/><circle cx="100" cy="194" r="6" fill="${C.light}"/><circle cx="6" cy="100" r="6" fill="${C.light}"/><circle cx="194" cy="100" r="8" fill="${C.deep}"/></g>` },
  barbell: { bg: C.soft, art: `<path d="M0 176h200v24H0z" fill="${C.ink}"/><g class="art-lift"><path d="M8 92h184" stroke="${C.ink}" stroke-width="9" stroke-linecap="round"/><rect x="26" y="44" width="17" height="96" rx="4" fill="${C.deep}"/><rect x="46" y="58" width="13" height="68" rx="4" fill="${C.light}"/><rect x="157" y="44" width="17" height="96" rx="4" fill="${C.deep}"/><rect x="141" y="58" width="13" height="68" rx="4" fill="${C.light}"/><path d="M70 74h60v36H70z" fill="${C.paper}"/><path d="M100 74v36" stroke="${C.ink}" stroke-width="3"/></g><path d="M80 176l8-44h24l8 44z" fill="${C.mid}"/>` },
  comet: { bg: C.ink, art: `${Array.from({ length: 14 }, (_, i) => `<circle cx="${(i * 67) % 196 + 2}" cy="${(i * 41) % 190 + 5}" r="${i % 3 ? 1.600 : 3}" fill="${C.paper}"/>`).join('')}<g class="art-comet"><path d="M134 66L6 128l110-26z" fill="${C.light}"/><path d="M126 60L30 60l92 20z" fill="${C.soft}"/><path d="M138 78L66 180l60-86z" fill="${C.mid}"/><circle cx="138" cy="66" r="27" fill="${C.paper}"/><circle cx="131" cy="60" r="6" fill="${C.soft}"/><circle cx="147" cy="72" r="4" fill="${C.soft}"/></g>` },
})[id];
