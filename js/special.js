import { viewerId } from './admin.js';
import { nameColor } from './cover.js';
import { goalJokeThisOpen, isKrystian } from './discourage.js';
import { chartView, shelfView } from './goal.js';
import { avatar } from './ranking.js';
import { state } from './state.js';
import { el } from './ui.js';

/* ----------------- Karta specjalna na Starcie ----------------- */
// Jedno miejsce, a w nim przy każdym otwarciu apki inna, wylosowana karta. Nowa karta = nowa pozycja w CARDS:
// view dostaje { me, others, readers, now } i zwraca { title: [przed, wyróżnione, po], sub, body } albo null,
// gdy nie ma jeszcze czego pokazać (wtedy nie bierze udziału w losowaniu).
const CARDS = [
  { id: 'polka', view: shelfView },
  { id: 'wykres', view: chartView },
  { id: 'w-drodze', view: onTheWayView },
];
const LAST = 'specialCard';  // ostatnio pokazana, żeby nie trafiła się dwa razy z rzędu

/* ---- Punkty w drodze ---- */
// Przeczytane strony z książek, których nikt jeszcze nie skończył. Bez mnożników: wybiera się je dopiero na końcu.
function onTheWayView({ readers }) {
  const people = new Map();
  state.readingNow.forEach(item => {
    if (!item.current_page) return;
    const key = item.user_id;
    const name = item.profiles?.display_name || '?';
    const person = people.get(key) || {
      key, name, avatarUrl: item.profiles?.avatar_url, color: item.profiles?.color || nameColor(name),
      points: readers.find(r => r.key === key)?.points ?? 0, way: 0,
    };
    person.way += item.current_page;
    people.set(key, person);
  });
  const list = [...people.values()].sort((a, b) => b.way - a.way);
  if (!list.length) return null;

  const first = list[0];
  const mine = first.key === viewerId();
  const max = first.way;
  const colors = new Map(list.map(p => [p.key, p.color]));
  return {
    title: [mine ? 'Masz ' : `${first.name} ma `, `${first.way} pkt`, ' w drodze'],
    sub: `${wayNote(people, readers)} Liczone bez mnożników.`,
    body: el('div', { class: 'way-list' }, list.slice(0, 5).map(p => {
      const bar = el('i', { style: `width:${Math.max(3, (p.way / max) * 100).toFixed(1)}%` });
      bar.style.setProperty('--who', p.color);
      return el('div', { class: 'way-row' }, [
        avatar(p, colors),
        el('span', { class: 'set-quiet', text: p.name }),
        el('span', { class: 'way-track', 'aria-hidden': 'true' }, [bar]),
        el('b', { text: `+${p.way}` }),
      ]);
    })),
  };
}

// Czy te punkty coś zmieniają w rankingu między mną a resztą
function wayNote(people, readers) {
  if (!readers.length) return 'Ranking pokazuje same zera, ale wyścig już trwa.';
  const now = key => readers.find(r => r.key === key)?.points ?? 0;
  const then = key => now(key) + (people.get(key)?.way ?? 0);
  const me = viewerId();
  const others = [...new Set([...readers.map(r => r.key), ...people.keys()])].filter(key => key !== me);
  const passing = others.filter(key => now(key) <= now(me) && then(key) > then(me)).sort((a, b) => then(b) - then(a))[0];
  if (passing) return `Z nimi ${people.get(passing).name} jest przed Tobą.`;
  const wasFirst = others.every(key => now(me) > now(key));
  if (!wasFirst && others.length && others.every(key => then(me) > then(key))) return 'Z nimi masz 1. miejsce.';
  return 'To przeczytane strony z książek, które jeszcze trwają.';
}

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

let shown = [];  // ostatnie dane z rankingu, do odświeżenia samej karty

export function renderSpecial(readers = shown, now = new Date()) {
  shown = readers;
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
