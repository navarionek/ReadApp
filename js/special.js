import { viewerId } from './admin.js';
import { goalJokeThisOpen, isKrystian } from './discourage.js';
import { chartView, shelfView } from './goal.js';
import { el } from './ui.js';

/* ----------------- Karta specjalna na Starcie ----------------- */
// Jedno miejsce, a w nim przy każdym otwarciu apki inna, wylosowana karta. Nowa karta = nowa pozycja w CARDS:
// view dostaje { me, others, readers, now } i zwraca { title: [przed, wyróżnione, po], sub, body } albo null,
// gdy nie ma jeszcze czego pokazać (wtedy nie bierze udziału w losowaniu).
const CARDS = [
  { id: 'polka', view: shelfView },
  { id: 'wykres', view: chartView },
];
const LAST = 'specialCard';  // ostatnio pokazana, żeby nie trafiła się dwa razy z rzędu

/* ---- Losowanie ---- */
let picked = null;  // raz na otwarcie apki; odświeżenie danych nie podmienia karty pod palcem

function pick(available) {
  if (available.some(c => c.id === picked)) return available.find(c => c.id === picked);
  let last = null;
  try { last = localStorage.getItem(LAST); } catch { /* bez pamięci losujemy ze wszystkich */ }
  const fresh = available.filter(c => c.id !== last);
  const pool = fresh.length ? fresh : available;
  const card = pool[Math.floor(Math.random() * pool.length)];
  picked = card.id;
  try { localStorage.setItem(LAST, picked); } catch { /* najwyżej się powtórzy */ }
  return card;
}

export function renderSpecial(readers, now = new Date()) {
  const me = readers.find(r => r.key === viewerId());
  const data = { me, others: readers.filter(r => r !== me), readers, now };
  const available = CARDS.map(c => ({ id: c.id, view: c.view(data) })).filter(c => c.view);
  const card = document.getElementById('goal-card');
  card.hidden = !available.length;
  if (!available.length) return;
  let { view } = pick(available);

  // Żart: co 6. otwarcie aplikacji Krystian czyta w tej karcie, że nic nie musi czytać
  const name = me?.name ?? document.getElementById('display-name').textContent;
  if (goalJokeThisOpen && isKrystian(name)) view = { title: ['Nic nie musisz czytać', '', ''], sub: 'Masz wystarczająco stron.' };

  const [before, strong, rest] = view.title;
  document.getElementById('goal-title').replaceChildren(before, el('em', { text: strong }), rest);
  document.getElementById('goal-sub').textContent = view.sub;
  document.getElementById('goal-body').replaceChildren(...(view.body ? [view.body] : []));
}
