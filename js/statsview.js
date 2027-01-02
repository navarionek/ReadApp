import { closedYears, yearReads } from './archive.js';
import { isHidden } from './coreteam.js';
import { groupByReader } from './data.js';
import { showRaceCard } from './flight.js';
import { renderInsights } from './insights.js';
import { refit, tint } from './look.js';
import { coverEl } from './shelf.js';
import { currentScreen } from './shell.js';
import { state } from './state.js';
import { drawRace, drawTimeline, playRace, seriesColors, setRaceProgress } from './stats.js';
import { currentYear, DAY_MS, el, friendlyError, refreshIcons } from './ui.js';

/* ----------------- Ekran Statystyki (na razie tylko admin) ----------------- */
// Jeden rok naraz. Na początku roku, zanim ktoś coś skończy, otwiera się ostatni zamknięty rok, bo inaczej
// nie byłoby czego oglądać. Wszystko na ekranie rysuje się z state.statsView.
const pastRows = new Map();  // rok → wpisy; czyszczone przy każdym odświeżeniu danych
let pickedYear = null;       // rok wybrany przyciskiem; null = domyślny
let seq = 0;

const node = id => document.getElementById(id);

// Świeże dane z bazy (js/data.js)
export function setStatsData(readers, rows) {
  state.statsReaders = readers;
  state.statsRows = rows;
  pastRows.clear();
  if (state.isAdmin && currentScreen() === 'statystyki') drawStats(state.racePending);
}

// Wejście na ekran: wyścig rusza od stycznia
export function enterStats() {
  if (state.hasData) drawStats(true);
  else state.racePending = true;
}

export function resetStats() {
  seq++;
  pickedYear = null;
  pastRows.clear();
  state.statsView = null;
}

async function drawStats(replay) {
  const mine = ++seq;
  state.racePending = false;
  try {
    const closed = await closedYears();
    const year = pickedYear ?? (state.statsRows.length || !closed.length ? currentYear() : closed[0]);
    const isPast = year !== currentYear();
    if (isPast && !pastRows.has(year)) pastRows.set(year, await yearReads(year));
    if (mine !== seq || currentScreen() !== 'statystyki') return;

    const rows = (isPast ? pastRows.get(year) : state.statsRows).filter(r => r.user_id && !isHidden(r.user_id));
    const t0 = new Date(year, 0, 1).getTime();
    state.statsView = {
      year, isPast, rows, t0,
      readers: groupByReader(rows),
      reading: isPast ? [] : state.readingNow.filter(r => !isHidden(r.user_id)),
      t1: isPast ? new Date(year + 1, 0, 1).getTime() - 1 : Math.max(Date.now(), t0 + DAY_MS),
    };
    renderYears([currentYear(), ...closed], year);
    status(rows.length ? '' : `W ${year} nikt jeszcze nie skończył książki.`);
    if (rows.length) renderView(replay);
  } catch (err) {
    console.error('Stats:', err);
    if (mine === seq) status('Nie udało się wczytać statystyk. ' + friendlyError(err));
  }
}

function status(text) {
  node('stats-status').textContent = text;
  node('stats-status').hidden = !text;
  node('stats-body').hidden = !!text;
}

function renderYears(years, shown) {
  node('stats-years').hidden = years.length < 2;
  node('stats-years').replaceChildren(...years.map(year => {
    const button = el('button', { type: 'button', 'aria-pressed': String(year === shown), text: String(year) });
    button.addEventListener('click', () => {
      pickedYear = year;
      drawStats(true);
    });
    return button;
  }));
}

function renderView(replay) {
  const { rows, readers } = state.statsView;
  const colors = seriesColors(readers);
  renderTiles(rows);
  renderBooks(readers, colors);
  renderInsights(readers, rows, colors);
  drawTimeline();
  showRaceCard(replay);
  if (replay) playRace();
  else if (state.raceFrame === null) {
    // W tle (np. po powrocie do apki) tylko przerysuj; animacja startuje przy wejściu na ekran
    drawRace();
    setRaceProgress(state.raceProgress);
  }
  refreshIcons();
  refit();
}

/* ----- Liczby roku ----- */
function renderTiles(rows) {
  const pages = rows.reduce((sum, r) => sum + r.pages, 0);
  const longest = rows.reduce((best, r) => (r.pages > best.pages ? r : best));
  node('tile-pages').textContent = pages.toLocaleString('pl-PL');
  node('tile-books').textContent = String(rows.length);
  node('tile-avg').textContent = String(Math.round(pages / rows.length));
  node('tile-longest').replaceChildren(
    coverEl(longest),
    el('span', { class: 'st-longest-text' }, [
      el('span', { class: 'st-label', text: 'Najdłuższa książka' }),
      el('strong', { text: longest.title || 'bez tytułu' }),
      el('span', { text: `${longest.pages} stron` }),
    ]),
  );
}

/* ----- Książki na osobę: rząd okładek zamiast słupka ----- */
function renderBooks(readers, colors) {
  const max = Math.max(...readers.map(r => r.books.length));
  const sorted = [...readers].sort((a, b) => b.books.length - a.books.length || a.name.localeCompare(b.name, 'pl'));
  node('books-chart').replaceChildren(...sorted.map(r => {
    const covers = el('div', { class: 'st-covers' }, r.books.map(book => {
      const cover = coverEl(book);
      cover.dataset.tip = book.title || 'bez tytułu';
      return cover;
    }));
    covers.style.setProperty('--max', max);
    return tint(el('div', { class: 'st-person' }, [
      el('span', { class: 'st-name', text: r.name.split(' ')[0] }),
      el('span', { class: 'st-number', text: String(r.books.length) }),
      covers,
    ]), colors.get(r.key));
  }));
}

/* ----- Dymek z tytułem ----- */
// Paski i książki mają data-tip. Na telefonie stuknięcie, na komputerze najechanie.
const tip = el('div', { class: 'st-tip', role: 'status', hidden: '' });

function showTip(target) {
  tip.textContent = target.dataset.tip;
  tip.hidden = false;
  const box = target.getBoundingClientRect();
  const left = box.left + box.width / 2 - tip.offsetWidth / 2;
  tip.style.left = `${Math.max(8, Math.min(left, document.documentElement.clientWidth - tip.offsetWidth - 8))}px`;
  tip.style.top = `${box.top > tip.offsetHeight + 16 ? box.top - tip.offsetHeight - 8 : box.bottom + 8}px`;
}

const hideTip = () => { tip.hidden = true; };

export function initStatsTips() {
  const screen = document.querySelector('.screen[data-screen="statystyki"]');
  screen.append(tip);
  const onTip = e => {
    const target = e.target.closest?.('[data-tip]');
    if (target) showTip(target);
    else hideTip();
  };
  screen.addEventListener('pointerover', onTip);
  screen.addEventListener('click', onTip);
  screen.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hideTip(); });
  window.addEventListener('scroll', hideTip, { passive: true });
  window.addEventListener('hashchange', hideTip);
}
