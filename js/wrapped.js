import { viewerId } from './admin.js';
import { goTo } from './shell.js';
import { state } from './state.js';
import { supabaseClient } from './supabase.js';
import { el, friendlyError, icon, showToast } from './ui.js';

/* ----------------- Czytanko Wrapped: wejście (karta na Starcie i ekran z okładkami) ----------------- */
// Karta od razu otwiera Wrapped tej osoby. Ekran z okładkami ma tylko admin, bo tylko on ma z czego wybierać
// (w podglądzie jako ktoś inny działa jak u tej osoby).
// Samo „Stories” (js/wrapped/, wrapped.css, fonty) wczytuje się dopiero po stuknięciu.
export const wrappedPicker = () => state.isAdmin && !state.viewAs;

// Wrapped dotyczy trwającego roku tylko w grudniu; od stycznia pokazuje ten, który się skończył
export function wrappedYear(now = new Date()) {
  return now.getMonth() === 11 ? now.getFullYear() : now.getFullYear() - 1;
}

// Karta na Starcie jest od 1 grudnia do 14 stycznia. W archiwum (js/archive.js) Wrapped skończonego roku jest zawsze
const LAST_DAY = 14;
function wrappedOnStart(now = new Date()) {
  return now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= LAST_DAY);
}

// Kartę widzi tylko ten, kto ma książkę w tym roku, bo inaczej nie ma czego podsumować. Wołane po każdym
// wczytaniu wpisów (też po wejściu w podgląd innej osoby).
export async function syncWrappedEntry() {
  const link = document.getElementById('wrapped-link');
  const key = state.currentUser && viewerId();
  if (!key || !wrappedOnStart()) {
    link.hidden = true;
    return;
  }
  const year = wrappedYear();
  const { data, error } = await supabaseClient.from('reads').select('id').eq('user_id', key)
    .gte('created_at', new Date(year, 0, 1).toISOString())
    .lt('created_at', new Date(year + 1, 0, 1).toISOString())
    .limit(1);
  if (error) console.error('Wrapped entry:', error);
  if (error || !state.currentUser || viewerId() !== key) return;
  link.querySelector('.wrapped-year').textContent = year;
  link.hidden = !data.length;
}

let kit = null;
function loadKit() {
  kit ??= Promise.all([
    import('./wrapped/data.js'),
    import('./wrapped/player.js'),
    import('./wrapped/kit.js'),
    new Promise((done, fail) => {
      const link = el('link', { rel: 'stylesheet', href: 'wrapped.css' });
      link.addEventListener('load', done);
      link.addEventListener('error', () => { link.remove(); fail(new Error('Nie wczytał się wygląd Wrapped.')); });
      document.head.append(link);
    }),
  ]).then(([data, player, tools]) => ({ ...data, ...player, tools }))
    .catch(err => { kit = null; throw err; });
  return kit;
}

const noBooks = year => `Nie masz w ${year} żadnej książki na koncie, więc nie ma czego podsumowywać.`;

let opening = false;
export async function openMyWrapped(year, link) {
  if (opening || !state.currentUser) return;
  opening = true;
  link.setAttribute('aria-busy', 'true');
  try {
    const app = await loadKit();
    const data = await app.fetchYear(year);
    const key = viewerId();
    if (app.peopleOf(data).some(p => p.key === key)) app.openPlayer(app.buildWrapped(data, key));
    else showToast(noBooks(data.year));
  } catch (err) {
    console.error('Wrapped:', err);
    showToast('Nie udało się wczytać Wrapped. ' + friendlyError(err));
  } finally {
    opening = false;
    link.removeAttribute('aria-busy');
  }
}

let pickerYear = null;  // rok na ekranie z okładkami; null = bieżący Wrapped

function wire(link, yearOf) {
  link.addEventListener('click', e => {
    e.preventDefault();
    if (!wrappedPicker()) {
      openMyWrapped(yearOf(), link);
      return;
    }
    pickerYear = yearOf();
    goTo('wrapped');
  });
}

export function initWrappedLink() {
  wire(document.getElementById('wrapped-link'), () => wrappedYear());
}

// Ta sama karta dla roku z archiwum
export function wrappedCard(year) {
  const link = el('a', { href: '#wrapped', class: 'wrapped-link t-deep' }, [
    el('span', { class: 'wrapped-link-rays', 'aria-hidden': 'true' }),
    el('span', { class: 'wrapped-link-text' }, [
      el('strong', { text: `Wrapped ${year}` }),
      el('span', { text: 'Rok w książkach, strona po stronie' }),
    ]),
    icon('play'),
  ]);
  wire(link, () => year);
  return link;
}

let seq = 0;
export async function renderWrapped() {
  const root = document.getElementById('wrapped-content');
  if (!root || !wrappedPicker()) return;
  const mine = ++seq;
  const year = pickerYear ?? wrappedYear();
  document.querySelector('.wrapped-head .wrapped-year').textContent = year;
  document.getElementById('wrapped-hint').textContent = 'Wybierz okładkę. Ten ekran ma tylko admin, pozostałym od razu otwiera się ich Wrapped.';
  if (root.dataset.year !== String(year) || !root.querySelector('.wr-shelf')) root.replaceChildren(el('div', { class: 'status-box loading', text: 'Składam okładki…' }));
  try {
    const app = await loadKit();
    const data = await app.fetchYear(year);
    if (mine !== seq) return;
    root.dataset.year = year;
    const people = app.peopleOf(data);
    if (!people.length) {
      document.getElementById('wrapped-hint').textContent = '';
      root.replaceChildren(el('div', { class: 'status-box', text: `Nikt nie ma w ${data.year} żadnej książki, więc nie ma czego podsumowywać.` }));
      return;
    }
    const { h, fit, fitLines, face, paletteOf, style } = app.tools;
    const me = viewerId();
    people.sort((a, b) => (b.key === me) - (a.key === me) || a.place - b.place);
    const shelf = h('div', 'wr-shelf', people.map(p => {
      const { bg, a: shape, fg: ink } = paletteOf(p.color).themes.main;  // okładka w kolorze osoby
      const book = h('button', `wr-launch${p.key === me ? ' mine' : ''}`,
        h('span', 'wr-launch-shape'),
        fit(app.firstName(p.name), { max: 26, still: true, tag: 'span' }),
        h('span', 'wr-launch-foot', face(p), h('span', '', `${p.books.length} ${app.plural(p.books.length, 'książka', 'książki', 'książek')}`)));
      book.type = 'button';
      book.setAttribute('aria-label', `Wrapped ${data.year}: ${p.name}`);
      book.addEventListener('click', () => app.openPlayer(app.buildWrapped(data, p.key)));
      return style(book, { '--bg': bg, '--shape': shape, '--ink': ink });
    }));
    root.replaceChildren(shelf);
    await document.fonts.load('900 40px "Anybody"', 'Aą').catch(() => {});
    shelf.querySelectorAll('.wr-launch').forEach(node => fitLines(node, { u: node.clientWidth / 100 }));
  } catch (err) {
    console.error('Wrapped:', err);
    if (mine === seq) root.replaceChildren(el('div', { class: 'status-box', text: 'Nie udało się wczytać Wrapped. ' + friendlyError(err) }));
  }
}
