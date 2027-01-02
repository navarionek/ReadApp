import { viewerId } from './admin.js';
import { BADGES, earnedBadges } from './badges.js';
import { finishedBooks, groupByReader, READ_FIELDS } from './data.js';
import { refit } from './look.js';
import { rankingParts } from './ranking.js';
import { bookRankItems } from './ratings.js';
import { currentScreen } from './shell.js';
import { supabaseClient } from './supabase.js';
import { currentYear, el, friendlyError, refreshIcons } from './ui.js';
import { wrappedCard, wrappedPicker } from './wrapped.js';

/* ----------------- Archiwum: zamknięte lata ----------------- */
// Wejście z ekranu Ranking. Dla każdego skończonego roku: Wrapped,
// ranking z podium i książki oglądającej osoby według ocen.
let firstYear = null;  // rok najstarszego wpisu w Czytanku; null = jeszcze nie wiadomo
let shownYear = null;  // wybrany rok; null = ostatni skończony
let seq = 0;
const openRows = new Map();  // rok -> rozwinięte wiersze rankingu

const years = () => (firstYear === null ? [] : Array.from({ length: Math.max(0, currentYear() - firstYear) }, (_, i) => currentYear() - 1 - i));

async function findFirstYear() {
  if (firstYear !== null) return;
  const { data, error } = await supabaseClient.from('reads').select('created_at').order('created_at', { ascending: true }).limit(1);
  if (error) throw error;
  if (data.length) firstYear = new Date(data[0].created_at).getFullYear();
}

// Dla ekranu Statystyki (js/statsview.js)
export async function closedYears() {
  await findFirstYear();
  return years();
}

const yearQuery = year => supabaseClient.from('reads').select(READ_FIELDS)
  .gte('created_at', new Date(year, 0, 1).toISOString())
  .lt('created_at', new Date(year + 1, 0, 1).toISOString())
  .order('created_at', { ascending: true })
  .order('id', { ascending: true });

export async function yearReads(year) {
  const { data, error } = await yearQuery(year);
  if (error) throw error;
  return data;
}

// Po każdym wczytaniu wpisów: link na ekranie Ranking i otwarte archiwum (np. po zmianie oceny starej książki)
export async function refreshArchive() {
  try {
    await findFirstYear();
  } catch (err) {
    console.error('Archive:', err);
    return;
  }
  document.getElementById('archive-link').hidden = !years().length;
  if (currentScreen() === 'archiwum') renderArchive();
}

export function resetArchive() {
  firstYear = null;
  shownYear = null;
  seq++;
  openRows.clear();
  document.getElementById('archive-link').hidden = true;
  document.getElementById('archive').replaceChildren();
}

function yearPicker(list, year) {
  return el('div', { class: 'archive-years', role: 'group', 'aria-label': 'Rok' }, list.map(y => {
    const btn = el('button', { type: 'button', 'aria-pressed': String(y === year), text: String(y) });
    btn.addEventListener('click', () => {
      shownYear = y;
      renderArchive();
    });
    return btn;
  }));
}

function card(name, title, children) {
  return el('div', { class: 'card' }, [
    el('div', { class: 'card-header' }, [el('i', { 'data-lucide': name, class: 'card-icon' }), el('h2', { text: title })]),
    ...children,
  ]);
}

export async function renderArchive() {
  const root = document.getElementById('archive');
  const mine = ++seq;
  const status = text => root.replaceChildren(el('div', { class: 'status-box', text }));
  if (!root.children.length) status('Otwieram archiwum…');
  try {
    await findFirstYear();
    if (mine !== seq) return;
    const list = years();
    if (!list.length) {
      status('Archiwum jest jeszcze puste. Pierwszy rok trafi tu po sylwestrze.');
      return;
    }
    const year = list.includes(shownYear) ? shownYear : list[0];
    root.querySelectorAll('.archive-years button').forEach(b => b.setAttribute('aria-pressed', String(b.textContent === String(year))));

    const [reads, stored] = await Promise.all([
      yearQuery(year),
      supabaseClient.from('user_badges').select('user_id, badge_id').eq('year', year),
    ]);
    if (mine !== seq) return;
    if (reads.error) throw reads.error;
    if (stored.error) console.error('Archive badges:', stored.error);  // zostaną te wyliczone z wpisów

    const rows = reads.data.filter(r => r.user_id);
    const ranked = groupByReader(rows).sort((a, b) => b.points - a.points);
    ranked.forEach(r => { r.inMoneyPrize = false; });  // znamy tylko dzisiejszą listę grających
    // Zapisane odznaki tamtego roku i te z wpisów; „hamster” liczy się z książek czytanych dziś, więc tylko zapisany
    const badgesOf = (reader, rank, all) => {
      const ids = new Set((stored.data || []).filter(b => b.user_id === reader.key).map(b => b.badge_id));
      earnedBadges(reader, rank, all).forEach(b => { if (b.id !== 'hamster') ids.add(b.id); });
      return BADGES.filter(b => ids.has(b.id));
    };
    if (!openRows.has(year)) openRows.set(year, new Set());
    const own = rows.filter(r => r.user_id === viewerId());

    root.replaceChildren(
      ...(list.length > 1 ? [yearPicker(list, year)] : []),
      ...(own.length || (rows.length && wrappedPicker()) ? [wrappedCard(year)] : []),
      el('div', { class: 'card card-bare' }, [
        el('div', { class: 'card-header' }, [
          el('i', { 'data-lucide': 'award', class: 'card-icon' }),
          el('h2', { class: 'fit', 'data-max': '0.19', 'data-max-vh': '0.16' }, [el('span', { text: `Ranking ${year}` })]),
        ]),
        el('div', { class: 'ranking-viz' }, ranked.length
          ? rankingParts(ranked, reader => [finishedBooks(reader, year)], { opened: openRows.get(year), badgesOf })
          : [el('div', { class: 'status-box', text: `W ${year} nikt nic nie dodał.` })]),
      ]),
      ...(own.length ? [card('thumbs-up', `Najfajniejsze książki ${year}`, [el('ol', { class: 'book-rank-list' }, bookRankItems(own))])] : []),
    );
    refreshIcons();
    refit();
  } catch (err) {
    console.error('Archive:', err);
    if (mine === seq) status('Nie udało się otworzyć archiwum. ' + friendlyError(err));
  }
}
