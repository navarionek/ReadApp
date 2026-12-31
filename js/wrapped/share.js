import { showToast } from '../ui.js';
import { cardArt } from './art.js';
import { CARDS, plural } from './data.js';
import { COLORS as C, coverLook, MONTHS, num, short, THEMES, title } from './kit.js';

/* ----------------- Wrapped: obrazek do udostępnienia (1080 × 1920) ----------------- */
const W = 1080;
const H = 1920;

// Okładkę pobieramy z CORS, bo inaczej przeglądarka nie pozwoli zapisać płótna do pliku.
// Google Books na to nie pozwala: wtedy w obrazku ląduje plakatowa okładka zastępcza.
async function loadCover(book) {
  if (!book.cover_url) return null;
  try {
    const res = await fetch(book.cover_url, { mode: 'cors', cache: 'no-cache', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout?.(6000) });
    if (!res.ok) return null;
    return await createImageBitmap(await res.blob());
  } catch {
    return null;
  }
}

function svgImage(viewBox, markup, size) {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${size}" height="${size}">${markup}</svg>`)}`;
  return img.decode().then(() => img);
}

function round(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// Napis dopasowany do szerokości: na płótnie nie ma osi szerokości fontu, więc litery rozciągamy skalą
function fitted(g, text, x, y, width, size, { maxStretch = 1.5 } = {}) {
  g.save();
  g.font = `900 ${size}px "Anybody"`;
  const k = Math.min(maxStretch, width / g.measureText(text).width);
  g.translate(x, y);
  g.scale(k, 1);
  g.fillText(text, 0, 0);
  g.restore();
}

function wrapText(g, text, width, lines) {
  const out = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width <= width || !line) line = next;
    else { out.push(line); line = word; }
  }
  out.push(line);
  if (out.length > lines) { out.length = lines; out[lines - 1] = `${out[lines - 1].replace(/[\s,.:;–-]+$/, '')}…`; }
  return out;
}

export async function drawPoster(d) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  const card = cardArt(d.card);
  const shown = d.books.slice(-10);
  const [art, ...covers] = await Promise.all([svgImage('0 0 200 200', card.art, 600), ...shown.map(loadCover)]);

  g.fillStyle = C.main;
  g.fillRect(0, 0, W, H);
  // Promienie jak na okładce
  g.save();
  g.translate(W / 2, 760);
  for (let i = 0; i < 20; i++) {
    g.rotate((Math.PI * 2) / 20);
    g.fillStyle = i % 2 ? THEMES.main.a : THEMES.main.b;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(-90, -1600);
    g.lineTo(90, -1600);
    g.fill();
  }
  g.restore();

  g.fillStyle = C.ink;
  round(g, 60, 120, W - 120, H - 300, 44);
  g.fill();

  g.textBaseline = 'alphabetic';
  g.fillStyle = C.light;
  fitted(g, d.name, 120, 330, 560, 190);
  g.fillStyle = C.paper;
  fitted(g, String(d.year), 720, 330, 240, 100);
  g.font = '600 34px "Instrument Sans"';
  g.fillText('Czytanko', 722, 232);

  // Okładki: dwa rzędy po pięć
  const cw = 156;
  const ch = 234;
  const gap = (W - 240 - 5 * cw) / 4;
  shown.forEach((book, i) => {
    const x = 120 + (i % 5) * (cw + gap);
    const y = 390 + Math.floor(i / 5) * (ch + 22);
    g.save();
    round(g, x, y, cw, ch, 8);
    g.clip();
    const img = covers[i];
    if (img) {
      const k = Math.max(cw / img.width, ch / img.height);
      g.drawImage(img, x + (cw - img.width * k) / 2, y + (ch - img.height * k) / 2, img.width * k, img.height * k);
    } else {
      const look = coverLook(book);
      g.fillStyle = look.bg === C.ink ? C.deep : look.bg;  // czarna okładka znikłaby na czarnym plakacie
      g.fillRect(x, y, cw, ch);
      g.fillStyle = look.shape;
      g.beginPath();
      g.arc(x + cw / 2, y + ch * 0.78, cw * 0.4, 0, 7);
      g.fill();
      g.fillStyle = look.ink;
      // Pismo na tyle małe, żeby najdłuższe słowo zmieściło się w okładce
      g.font = '800 23px "Anybody"';
      const widest = Math.max(...title(book).split(' ').map(word => g.measureText(word).width));
      g.font = `800 ${Math.min(23, (23 * (cw - 22)) / widest)}px "Anybody"`;
      wrapText(g, title(book), cw - 24, 4).forEach((line, l) => g.fillText(line, x + 12, y + 34 + l * 25));
    }
    g.restore();
  });
  let y = 390 + Math.ceil(shown.length / 5) * (ch + 22) + 40;

  const stats = [
    [num(d.books.length), plural(d.books.length, 'książka', 'książki', 'książek'), C.soft], [num(d.pages), 'stron', C.pale],
    [`#${d.me.place}`, 'miejsce w ekipie', C.light], [num(d.points), 'punktów', C.paper],
  ];
  stats.forEach(([value, label, color], i) => {
    const x = 120 + (i % 2) * 430;
    const top = y + Math.floor(i / 2) * 200;
    g.fillStyle = color;
    fitted(g, value, x, top + 100, 390, 130, { maxStretch: 1.15 });
    g.fillStyle = C.paper;
    g.font = '600 34px "Instrument Sans"';
    g.fillText(label, x + 2, top + 146);
  });
  y += 410;

  const side = Math.min(300, H - 230 - y);
  g.save();
  round(g, 120, y, side, side, 20);
  g.clip();
  g.fillStyle = card.bg;
  g.fillRect(120, y, side, side);
  g.drawImage(art, 120, y, side, side);
  g.restore();
  const hero = d.ratings.ups[0] || d.topBook;
  const tx = 120 + side + 40;
  let ty = y + 34;
  [['Karta czytelnicza', CARDS[d.card].name], [d.ratings.ups[0] ? 'Hit roku' : 'Najwięcej punktów', short(title(hero), 52)], ['Najlepszy miesiąc', MONTHS[d.bestMonth.m]]].forEach(([label, value]) => {
    g.fillStyle = C.soft;
    g.font = '600 28px "Instrument Sans"';
    g.fillText(label, tx, ty);
    g.fillStyle = C.paper;
    g.font = '800 38px "Anybody"';
    wrapText(g, value, W - 120 - tx, 2).forEach(line => { ty += 42; g.fillText(line, tx, ty); });
    ty += 50;
  });

  g.fillStyle = THEMES.main.fg;
  fitted(g, 'CZYTANKO WRAPPED', 60, H - 70, W - 120, 100, { maxStretch: 1.4 });
  return new Promise((done, fail) => { canvas.toBlob(blob => (blob ? done(blob) : fail(new Error('Pusty obrazek'))), 'image/png'); });
}

export async function sharePoster(d, button) {
  const label = button.textContent;
  button.disabled = true;
  button.textContent = 'Rysuję…';
  try {
    const file = new File([await drawPoster(d)], `czytanko-wrapped-${d.year}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] }) && window.matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ files: [file], title: `Czytanko Wrapped ${d.year}` });
    } else {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      showToast('Obrazek zapisany w pobranych.');
    }
  } catch (err) {
    if (err?.name !== 'AbortError') {  // AbortError = ktoś zamknął okno udostępniania
      console.error('Wrapped, obrazek:', err);
      showToast('Nie udało się zrobić obrazka. Spróbuj ponownie.');
    }
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}
