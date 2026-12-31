import { viewerId } from './admin.js';
import { state } from './state.js';
import { el, friendlyError } from './ui.js';

/* ----------------- Czytanko Wrapped: wejście (karta na Starcie i ekran z okładkami) ----------------- */
// Każda zalogowana osoba widzi swój Wrapped, admin może obejrzeć wszystkie.
// Samo „Stories” (js/wrapped/, wrapped.css, fonty) wczytuje się dopiero po wejściu na ten ekran.
export const wrappedAllowed = () => Boolean(state.currentUser);

// Wrapped dotyczy trwającego roku tylko w grudniu; od stycznia pokazuje ten, który się skończył
export function wrappedYear(now = new Date()) {
  return now.getMonth() === 11 ? now.getFullYear() : now.getFullYear() - 1;
}

export function syncWrappedEntry() {
  const link = document.getElementById('wrapped-link');
  link.hidden = !wrappedAllowed();
  document.querySelectorAll('.wrapped-year').forEach(node => { node.textContent = wrappedYear(); });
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

let seq = 0;
export async function renderWrapped() {
  const root = document.getElementById('wrapped-content');
  if (!root || !wrappedAllowed()) return;
  const mine = ++seq;
  document.getElementById('wrapped-hint').textContent = state.isAdmin
    ? 'Wybierz okładkę. Jako admin widzisz wszystkie, reszta ekipy tylko swoją.'
    : 'Stuknij okładkę, żeby otworzyć swój rok. Najlepiej z dźwiękiem.';
  if (!root.querySelector('.wr-shelf')) root.replaceChildren(el('div', { class: 'status-box loading', text: 'Składam okładki…' }));
  try {
    const app = await loadKit();
    const data = await app.fetchYear(wrappedYear());
    if (mine !== seq) return;
    const people = app.peopleOf(data).filter(p => state.isAdmin || p.key === viewerId());
    if (!people.length) {
      document.getElementById('wrapped-hint').textContent = '';
      root.replaceChildren(el('div', { class: 'status-box', text: `Nie masz w ${data.year} żadnej książki na koncie, więc nie ma czego podsumowywać. Dodaj choć jedną i wróć tutaj.` }));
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
