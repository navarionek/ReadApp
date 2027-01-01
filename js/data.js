import { loadPrize, viewerId } from './admin.js';
import { loadStoredBadges, renderBadgesCard, syncMyBadges } from './badges.js';
import { renderStartWall } from './coverwall.js';
import { avatar, renderRankingViz } from './ranking.js';
import { applyFinishDefault, daysSince, formatMultiplier, myReadingNow, selectFinishing, updateFormUI } from './form.js';
import { bookPoints } from '../supabase/functions/_shared/logic.js';
import { ratingControl, renderBookRanking } from './ratings.js';
import { coverEl, openBookModal, openReadingModal, readingCoverOf } from './shelf.js';
import { renderSpecial } from './special.js';
import { state } from './state.js';
import { formatDay, renderStats, seriesColors } from './stats.js';
import { supabaseClient } from './supabase.js';
import { loadYearGoals, renderYearGoal } from './yeargoal.js';
import { currentYear, el, friendlyError, icon, refreshIcons } from './ui.js';

/* ----------------- Data loading ----------------- */

export function groupByReader(rows) {
  const readers = new Map();
  rows.forEach(r => {
    if (!readers.has(r.user_id)) {
      readers.set(r.user_id, {
        key: r.user_id,
        name: r.profiles?.display_name || '?',
        inMoneyPrize: !!r.profiles?.in_money_prize,
        avatarUrl: r.profiles?.avatar_url || null,
        color: r.profiles?.color || null,
        points: 0,
        books: [],
      });
    }
    const reader = readers.get(r.user_id);
    reader.points += bookPoints(r);
    reader.books.push(r);
  });
  return [...readers.values()];
}

// Komunikat zamiast danych: ładowanie, błąd (z przyciskiem ponów) albo pusto
export function renderStatus(text, withRetry = false) {
  const retry = () => {
    const btn = el('button', { type: 'button', class: 'btn btn-outline btn-sm', text: 'Spróbuj ponownie' });
    btn.addEventListener('click', loadReads);
    return btn;
  };

  const makeBox = () => {
    const box = el('div', { class: 'status-box' }, [el('span', { text })]);
    if (withRetry) box.appendChild(retry());
    return box;
  };
  document.getElementById('ranking-viz').replaceChildren(makeBox());
}

// Numer ostatniego żądania: wolniejsza, starsza odpowiedź nie nadpisze nowszych danych
let readsSeq = 0;

export function invalidateReads() {
  readsSeq++;
}

export async function loadReads() {
  const seq = ++readsSeq;
  const year = currentYear();
  document.querySelectorAll('.current-year').forEach(span => { span.textContent = year; });

  if (!state.hasData) renderStatus('Ładowanie…');
  loadPrize();

  // Rywalizacja resetuje się co roku: tylko wpisy od 1 stycznia (czas lokalny)
  const [readsResult, nowResult, queueResult] = await Promise.all([
    supabaseClient
      .from('reads')
      .select('id, user_id, title, pages, multiplier, unfinished, rating, created_at, started_at, author, published_year, cover_url, info_url, description, info_checked_at, multiplier_labels, profiles(display_name, in_money_prize, avatar_url, color)')
      .gte('created_at', new Date(year, 0, 1).toISOString())
      .order('created_at', { ascending: true })
      .order('id', { ascending: true }),
    supabaseClient
      .from('reading_now')
      .select('id, user_id, title, started_at, cover_url, author, published_year, page_count, current_page, info_url, description, info_checked_at, profiles(display_name, avatar_url, color)')
      .order('started_at', { ascending: true }),
    supabaseClient
      .from('reading_queue')
      .select('id, title, author')
      .eq('user_id', state.currentUser.id)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true }),
    loadStoredBadges(),  // wynik trafia do state.badges, błąd nie blokuje reszty
    loadYearGoals(),     // tak samo state.yearGoals
  ]);
  const { data: rows, error } = readsResult;
  if (seq !== readsSeq) return;

  if (error) {
    console.error('Error loading reads:', error);
    // Przy odświeżeniu w tle zostawiamy to, co już widać
    if (!state.hasData) renderStatus('Nie udało się wczytać wpisów. ' + friendlyError(error), true);
    return;
  }
  if (nowResult.error) console.error('Error loading reading_now:', nowResult.error);
  state.readingNow = nowResult.data || [];
  if (queueResult.error) console.error('Error loading reading queue:', queueResult.error);
  state.myQueue = queueResult.data || [];
  if (state.startingFromQueue && !state.myQueue.some(q => q.id === state.startingFromQueue.id)) state.startingFromQueue = null;
  // Formularz: odśwież listę zaczętych i domyślny wybór
  if (state.finishing && !myReadingNow().some(item => item.id === state.finishing.id)) selectFinishing(null);
  applyFinishDefault();
  updateFormUI();

  state.hasData = true;
  const readers = groupByReader(rows || []);
  readers.forEach(r => { r.goal = state.yearGoals?.get(r.key); });  // odznaki za cel roku
  renderYearGoal(readers);
  renderLeaderboard(readers);
  renderSpecial(readers);
  renderReadingNow();
  renderStats(readers, rows || []);
  renderBookRanking();
  renderStartWall();
  refreshIcons();
}

/* ----------------- Teraz czytam ----------------- */

export function readingNowLabel(item) {
  const days = daysSince(item.started_at);
  return `od ${formatDay(new Date(item.started_at))} · ${days} ${days === 1 ? 'dzień' : 'dni'}`;
}

// Pasek postępu; bez podanej strony zachęta, żeby ją wpisać (w oknie książki, js/bookmark.js)
function pageProgress(item) {
  const { current_page: page, page_count: total } = item;
  if (!page) return item.user_id === state.currentUser?.id ? [el('span', { class: 'reading-now-meta reading-now-ask', text: 'Na której stronie jesteś?' })] : [];
  return [
    el('span', { class: 'reading-now-meta', text: total ? `strona ${page} z ${total}` : `strona ${page}` }),
    ...(total ? [el('span', { class: 'reading-now-bar', 'aria-hidden': 'true' }, [el('i', { style: `width:${Math.min(100, (page / total) * 100).toFixed(1)}%` })])] : []),
  ];
}

export function renderReadingNow() {
  const mine = state.readingNow.filter(item => item.user_id === viewerId());
  const card = document.getElementById('reading-now-card');
  card.hidden = !mine.length;
  // Cała karta otwiera okno książki (okładka przelatuje do niego); tam są „Skończone” i edycja z usuwaniem
  document.getElementById('reading-now-list').replaceChildren(...mine.map(item => {
    const info = readingCoverOf(item);
    const open = el('button', { type: 'button', class: 'reading-now-item', 'aria-label': `${item.title}: szczegóły` }, [
      ...(info?.cover_url ? [coverEl({ title: item.title, cover_url: info.cover_url }, 'mini')] : []),
      el('div', { class: 'reading-now-info' }, [
        el('span', { class: 'reading-now-title', text: item.title }),
        el('span', { class: 'reading-now-meta', text: readingNowLabel(item) }),
        ...pageProgress(item),
      ]),
      el('span', { class: 'reading-now-chevron', 'aria-hidden': 'true' }, [icon('chevron-right')]),
    ]);
    open.addEventListener('click', () => openReadingModal(item, open.querySelector('.book-cover')));
    return open;
  }));
  refreshIcons();  // strzałki (wołane też samo, po dojściu okładki)
}

export async function handleDropReading(item) {
  if (!confirm(`Usunąć „${item.title}” z „Teraz czytam”? Książka nie trafi do rankingu.`)) return false;
  const { data, error } = await supabaseClient.from('reading_now').delete().eq('id', item.id).select('id');
  if (error || !data?.length) {
    alert('Nie udało się usunąć: ' + (error ? friendlyError(error) : 'brak uprawnień.'));
    return false;
  }
  await loadReads();
  return true;
}

export function renderLeaderboard(readers) {
  const ranked = [...readers].sort((a, b) => b.points - a.points);
  state.lastRanked = ranked.map(r => ({ key: r.key, name: r.name, points: r.points }));
  renderRankingViz(ranked, personBooks);
  renderBadgesCard(ranked);
  syncMyBadges(ranked);

  if (state.currentUser) {
    const rankIndex = ranked.findIndex(r => r.key === viewerId());
    const me = ranked[rankIndex];
    document.getElementById('stat-total-points').textContent = me ? String(me.points) : '0';
    document.getElementById('stat-rank').textContent = rankIndex !== -1 ? `#${rankIndex + 1}` : '–';
  }
}

export function actionButton(iconName, label, onClick) {
  const btn = el('button', { type: 'button', class: 'btn btn-outline btn-icon', 'aria-label': label, title: label }, [icon(iconName)]);
  btn.addEventListener('click', onClick);
  return btn;
}

// Książki jednej osoby, rozwijane z jej wiersza w rankingu: najpierw czytane teraz, potem
// przeczytane od najnowszej. Wiersz: mała okładka, tytuł, pod nim szary opis, wynik po prawej.
// Stuknięcie otwiera okno książki (jak na Półce): tam ocena i edycja.
function personBookRow(cover, title, meta, side, onOpen) {
  const row = el('button', { type: 'button', class: 'rb-book' }, [
    el('span', { class: 'rb-cover' }, [cover]),
    el('span', { class: 'rb-main' }, [
      el('span', { class: 'rb-title', text: title || '—' }),
      el('span', { class: 'rb-meta' }, meta),
    ]),
    el('span', { class: 'rb-side' }, side),
  ]);
  row.addEventListener('click', () => onOpen(row.querySelector('.book-cover')));
  return el('li', {}, [row]);
}

export function personBooks(reader) {
  const year = currentYear();

  const books = [...reader.books].reverse().map(book => {
    const when = new Date(book.created_at);
    const mult = Number(book.multiplier);
    const meta = [
      el('span', { text: `${formatDay(when)}${when.getFullYear() !== year ? ` ${when.getFullYear()}` : ''} · ${book.pages} str.` }),
      ...(mult !== 1 ? [el('span', { class: 'rb-mult', text: `×${formatMultiplier(mult).replace('.', ',')}` })] : []),
      ...(book.unfinished ? [el('span', { text: 'niedokończona' })] : []),
    ];
    const side = [
      ...[ratingControl(book, false)].filter(Boolean),
      el('span', { class: 'rb-score' }, [document.createTextNode(String(bookPoints(book))), el('small', { text: ' pkt' })]),
    ];
    return personBookRow(coverEl(book), book.title, meta, side, cover => openBookModal(book, cover));
  });

  const current = state.readingNow.filter(item => item.user_id === reader.key).map(item => {
    const info = readingCoverOf(item);
    return personBookRow(
      coverEl({ title: item.title, cover_url: info?.cover_url }),
      item.title,
      [el('span', { text: readingNowLabel(item) })],
      [el('span', { class: 'rb-now', text: 'czyta' })],
      cover => openReadingModal(item, cover),
    );
  });
  return [
    ...(current.length ? [el('ul', { class: 'rb-list' }, current)] : []),
    el('ul', { class: 'rb-list' }, books),
  ];
}
