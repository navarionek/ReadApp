import { bookPoints } from '../supabase/functions/_shared/logic.js';
import { viewerId } from './admin.js';
import { goalJokeThisOpen, isKrystian, openNumber } from './discourage.js';
import { svgEl as svg } from './stats.js';
import { DAY_MS, el } from './ui.js';

/* ----------------- Karta „do 1. miejsca” ----------------- */
// Dwa widoki na zmianę, co otwarcie apki: półka (ile książek brakuje) i wykres roku z prognozą.
const PACE_DAYS = 60;    // tempo z ostatnich 2 miesięcy; przy kilkunastu książkach rocznie krótsze okno skacze
const CHART_FROM = 31;   // w styczniu wykres byłby pusty, a prognoza z jednej książki bez sensu: wtedy zawsze półka
const SLOTS = 16;        // tyle grzbietów mieści się na telefonie
const MAX_GAPS = 5;      // a tyle z nich to najwyżej puste miejsca

const plural = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);
const longDay = date => date.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' });
const best = (list, value) => list.reduce((a, b) => (value(b) > value(a) ? b : a));

// Średnio punktów za książkę: moich, a gdy jeszcze żadnej nie mam, wszystkich
function averageBook(me, readers) {
  const books = me?.books.length ? me.books : readers.flatMap(r => r.books);
  const sum = books.reduce((total, book) => total + bookPoints(book), 0);
  return books.length ? Math.max(1, sum / books.length) : 0;
}

/* ---- Półka ---- */
function shelfView(me, others, readers) {
  const average = averageBook(me, readers);
  const mine = me?.points ?? 0;
  const books = me?.books ?? [];
  if (!average) return { title: ['', 'Pierwsza książka', ' daje prowadzenie'], sub: 'W tym roku nikt jeszcze nic nie skończył.', body: spines([], 1) };
  if (!others.length) return { title: ['Na razie nie masz rywali', '', ''], sub: 'Poza Tobą nikt jeszcze nic nie skończył.', body: spines(books, 0) };

  const rival = best(others, r => r.points);
  const gap = rival.points - mine;
  if (gap >= 0) {
    const need = Math.ceil((gap + 1) / average);
    const whose = books.length ? 'Twoja książka' : 'książka';
    return {
      title: ['', `${need} ${plural(need, 'książka', 'książki', 'książek')}`, ' do 1. miejsca'],
      sub: gap ? `Brakuje ${gap} pkt, a ${whose} daje średnio ${Math.round(average)}.` : `Masz tyle samo punktów co ${rival.name}.`,
      body: spines(books, need),
    };
  }
  const ahead = Math.floor(-gap / average);
  return {
    title: ['Prowadzisz o ', ahead ? `${ahead} ${plural(ahead, 'książkę', 'książki', 'książek')}` : `${-gap} pkt`, ''],
    sub: `Ty ${mine} pkt, ${rival.name} ${rival.points} pkt.`,
    body: spines(books, 0),
  };
}

// Grzbiety: wysokość z liczby stron, puste miejsca przerywaną kreską
function spines(books, missing) {
  const gaps = Math.min(missing, MAX_GAPS);
  const shown = books.slice(-(SLOTS - gaps));
  const longest = Math.max(1, ...shown.map(b => b.pages));
  return el('div', { class: 'goal-shelf', 'aria-hidden': 'true' }, [
    ...shown.map(b => el('b', { style: `height:${Math.round(48 + 36 * (b.pages / longest))}px` })),
    ...Array.from({ length: gaps }, (_, i) => el('b', { class: 'goal-gap', text: i === gaps - 1 && missing > gaps ? `+${missing - i}` : String(i + 1) })),
  ]);
}

/* ---- Wykres roku ---- */
function chartView(me, others, readers, now) {
  const yearStart = new Date(now.getFullYear(), 0, 1);
  const yearEnd = new Date(now.getFullYear() + 1, 0, 1);
  const elapsed = (now - yearStart) / DAY_MS;
  const daysLeft = Math.floor((yearEnd - now) / DAY_MS);
  if (elapsed < CHART_FROM || !me || !others.length) return null;

  const span = Math.min(PACE_DAYS, elapsed);
  const paces = new Map(readers.map(r => [r, r.books
    .filter(b => now - new Date(b.created_at) <= span * DAY_MS)
    .reduce((total, b) => total + bookPoints(b), 0) / span]));
  const after = (r, days) => r.points + paces.get(r) * days;
  const top = days => best(others, r => after(r, days));
  const leads = days => me.points > top(0).points ? after(me, days) >= after(top(days), days) : after(me, days) > after(top(days), days);

  const leading = leads(0);
  let change = null;  // za ile dni zmieni się prowadzenie
  for (let day = 1; day <= daysLeft && change === null; day++) if (leads(day) !== leading) change = day;
  // Wykres pokazuje tego, z kim rozstrzyga się prowadzenie
  const rival = top(change ?? daysLeft);
  const date = change && longDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + change));

  const pace = 'Jeśli wszyscy utrzymają tempo z ostatnich 2 miesięcy.';
  let title;
  let sub = pace;
  if (leading) title = change ? ['', date, ' stracisz prowadzenie'] : ['W tym tempie ', 'wygrasz ten rok', ''];
  else if (change) title = ['', date, ' obejmiesz prowadzenie'];
  else {
    const need = Math.ceil((after(rival, daysLeft) - me.points + 1) / averageBook(me, readers));
    title = ['W tym tempie ', 'nie dogonisz lidera', ''];
    sub = `Żeby wygrać, skończ do końca roku jeszcze ok. ${need} ${plural(need, 'książkę', 'książki', 'książek')}.`;
  }

  const W = 320, H = 150, BASE = 126, TOP = 10;
  const yearDays = (yearEnd - yearStart) / DAY_MS;
  const max = Math.max(after(me, daysLeft), after(rival, daysLeft), 1);
  const x = day => (day / yearDays) * W;
  const y = points => BASE - (points / max) * (BASE - TOP);
  const at = (day, points) => `${x(day).toFixed(1)} ${y(points).toFixed(1)}`;
  const line = (r, cls) => {
    let sum = 0;
    const points = r.books
      .map(b => [(new Date(b.created_at) - yearStart) / DAY_MS, bookPoints(b)])
      .sort((a, b) => a[0] - b[0])
      .map(([day, value]) => at(Math.min(day, elapsed), sum += value));
    return [
      svg('path', { class: `goal-line ${cls}`, d: `M${[at(0, 0), ...points, at(elapsed, r.points)].join('L')}` }),
      svg('path', { class: `goal-line goal-next ${cls}`, d: `M${at(elapsed, r.points)}L${at(yearDays, after(r, daysLeft))}` }),
    ];
  };
  const label = (day, anchor, text) => {
    const node = svg('text', { x: x(day).toFixed(1), y: H - 6, 'text-anchor': anchor });
    node.textContent = text;
    return node;
  };
  const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'goal-chart', 'aria-hidden': 'true' });
  chart.append(
    svg('path', { class: 'goal-axis', d: `M0 ${BASE}H${W}M${x(elapsed).toFixed(1)} ${TOP}V${BASE}` }),
    ...line(rival, 'goal-rival'), ...line(me, 'goal-me'),
    svg('circle', { class: 'goal-me-dot', cx: x(elapsed), cy: y(me.points), r: 5 }),
    ...(change ? [svg('circle', { class: 'goal-turn', cx: x(elapsed + change), cy: y(after(me, change)), r: 7 })] : []),
    // Przy brzegach „dziś” weszłoby na nazwę miesiąca
    ...(x(elapsed) > 75 ? [label(0, 'start', 'styczeń')] : []),
    label(elapsed, x(elapsed) < 20 ? 'start' : x(elapsed) > W - 15 ? 'end' : 'middle', 'dziś'),
    ...(x(elapsed) < W - 80 ? [label(yearDays, 'end', 'grudzień')] : []),
  );
  const key = (cls, name, points) => el('span', { class: `goal-key ${cls}` }, [el('span', { text: name }), el('b', { text: `${points} pkt` })]);
  return { title, sub, body: el('div', {}, [chart, el('div', { class: 'goal-keys' }, [key('goal-me', 'Ty', me.points), key('goal-rival', rival.name, rival.points)])]) };
}

export function goalView(readers, viewer, wantChart, now = new Date()) {
  const me = readers.find(r => r.key === viewer);
  const others = readers.filter(r => r.key !== viewer);
  return (wantChart && chartView(me, others, readers, now)) || shelfView(me, others, readers);
}

export function renderGoal(readers) {
  let view = goalView(readers, viewerId(), openNumber % 2 === 1);
  // Żart: co 6. otwarcie aplikacji Krystian czyta w tej karcie, że nic nie musi czytać
  const name = readers.find(r => r.key === viewerId())?.name ?? document.getElementById('display-name').textContent;
  if (goalJokeThisOpen && isKrystian(name)) view = { title: ['Nic nie musisz czytać', '', ''], sub: 'Masz wystarczająco stron.' };

  const [before, strong, rest] = view.title;
  document.getElementById('goal-title').replaceChildren(before, el('em', { text: strong }), rest);
  document.getElementById('goal-sub').textContent = view.sub;
  document.getElementById('goal-body').replaceChildren(...(view.body ? [view.body] : []));
  document.getElementById('goal-card').hidden = false;
}
