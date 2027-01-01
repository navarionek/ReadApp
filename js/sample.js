import { personBooks } from './data.js';
import { initLook, paintLook } from './look.js';
import { initNavIndicator } from './navbar.js';
import { renderRankingViz } from './ranking.js';
import { renderBookRanking } from './ratings.js';
import { showScreen } from './shell.js';
import { state } from './state.js';
import { supabaseClient } from './supabase.js';
import { bookPoints } from '../supabase/functions/_shared/logic.js';
import { currentYear, el, icon, refreshIcons } from './ui.js';

/* ----------------- Podgląd rankingu na zmyślonych danych (?podglad=ranking) ----------------- */
// Pełny rok u sześciu wymyślonych osób. Bez logowania i bez bazy: nic nie wczytuje i nic nie zapisuje.
const BOOKS = [
  ['Diuna', 'Frank Herbert', 784, 1965], ['Lalka', 'Bolesław Prus', 890, 1890], ['Solaris', 'Stanisław Lem', 340, 1961],
  ['Hobbit', 'J.R.R. Tolkien', 304, 1937], ['Rok 1984', 'George Orwell', 352, 1949], ['Mistrz i Małgorzata', 'Michaił Bułhakow', 544, 1967],
  ['Chłopi', 'Władysław Reymont', 1032, 1904], ['Bieguni', 'Olga Tokarczuk', 456, 2007], ['Cyberiada', 'Stanisław Lem', 420, 1965],
  ['Folwark zwierzęcy', 'George Orwell', 136, 1945], ['Ferdydurke', 'Witold Gombrowicz', 264, 1937], ['Zbrodnia i kara', 'Fiodor Dostojewski', 608, 1866],
  ['Krótka historia czasu', 'Stephen Hawking', 256, 1988], ['Mały Książę', 'Antoine de Saint-Exupéry', 112, 1943], ['Dżuma', 'Albert Camus', 288, 1947],
  ['Księgi Jakubowe', 'Olga Tokarczuk', 912, 2014], ['Zabić drozda', 'Harper Lee', 424, 1960], ['Duma i uprzedzenie', 'Jane Austen', 416, 1813],
];
// Osoba, kolor, ile książek w roku, od której zaczyna na liście
const PEOPLE = [
  ['Zosia', '#ec4899', 17, 0], [null, null, 15, 5], ['Bartek', '#eda100', 12, 9],
  ['Hania', '#1baf7a', 9, 3], ['Leon', '#e34948', 6, 13], ['Iga', '#0d8fa8', 3, 7],
];
const ME = 'sample-1';

function sampleReader([name, color, count, offset], who) {
  const year = currentYear();
  const books = Array.from({ length: count }, (_, i) => {
    const [title, author, pages, published] = BOOKS[(offset + i * 5) % BOOKS.length];
    const bonus = (i + who) % 4 === 1;
    return {
      id: `sample-${who}-${i}`, user_id: `sample-${who}`, title, author, pages, published_year: published,
      multiplier: bonus ? 1.2 : 1, multiplier_labels: bonus ? ['Angielski'] : [], unfinished: i % 9 === 7,
      rating: [1, 0, 1, null, 1, -1][(i + who) % 6], started_at: null, cover_url: null,
      created_at: new Date(year, 0, 8 + Math.round((i * 345) / count), 18).toISOString(),
    };
  });
  return { key: `sample-${who}`, name, color, avatarUrl: null, inMoneyPrize: true, books, points: books.reduce((sum, b) => sum + bookPoints(b), 0) };
}

export async function showSampleRanking() {
  const leave = screen => window.location.assign(`${window.location.pathname}#${screen}`);
  document.documentElement.classList.remove('intro-pending');
  initNavIndicator();
  initLook();

  // Ty: własne imię i kolor, jeśli to urządzenie jest zalogowane
  const { data } = await supabaseClient.auth.getSession().catch(() => ({ data: null }));
  let mine = null;
  try { mine = localStorage.getItem('myColor'); } catch { /* bez pamięci: kolor domyślny */ }
  const readers = PEOPLE.map(sampleReader);
  const me = readers[1];
  me.name = data?.session?.user.user_metadata?.full_name || 'Maks';
  me.color = mine || '#6366f1';
  state.currentUser = { id: ME };
  state.statsRows = readers.flatMap(r => r.books);
  let pop = null;
  try { pop = JSON.parse(localStorage.getItem('look') || '{}')['--pop']; } catch { /* dobierze się sam */ }
  paintLook(me.color, false, pop);

  document.querySelectorAll('.current-year').forEach(span => { span.textContent = currentYear(); });
  const exit = el('button', { type: 'button', class: 'btn btn-outline btn-sm', text: 'Zamknij' });
  exit.addEventListener('click', () => leave('ranking'));
  const screens = document.getElementById('app-screens');
  screens.before(el('div', { class: 'view-as-banner', role: 'status' }, [icon('eye'), el('span', { text: 'Podgląd, dane są zmyślone' }), exit]));
  const nav = document.getElementById('app-nav');
  nav.hidden = screens.hidden = false;

  renderRankingViz(readers.sort((a, b) => b.points - a.points), personBooks);
  renderBookRanking();
  // Książki nie istnieją w bazie, więc okno książki się nie otwiera
  document.getElementById('ranking-viz').addEventListener('click', e => { if (e.target.closest('.rb-book')) e.stopPropagation(); }, true);
  // Ranking w menu puszcza wejście od nowa, reszta zakładek wraca do prawdziwej apki
  nav.addEventListener('click', e => {
    const item = e.target.closest('.nav-item');
    if (!item) return;
    e.preventDefault();
    if (item.dataset.screen === 'ranking') showScreen('ranking');
    else leave(item.dataset.screen);
  });
  showScreen('ranking');
  refreshIcons();
}
