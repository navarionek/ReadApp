import { bookPoints } from '../supabase/functions/_shared/logic.js';
import { svgEl as svg } from './stats.js';
import { DAY_MS, el } from './ui.js';

/* ----------------- Karty „do 1. miejsca” ----------------- */
// Dwie karty do losowania w js/special.js: półka (ile książek brakuje) i wykres roku z prognozą.
const PACE_DAYS = 60;    // tempo z ostatnich 2 miesięcy; przy kilkunastu książkach rocznie krótsze okno skacze
const CHART_FROM = 31;   // w styczniu wykres byłby pusty, a prognoza z jednej książki bez sensu
const SLOTS = 16;        // tyle grzbietów mieści się na telefonie
const MAX_GAPS = 5;      // a tyle z nich to najwyżej puste miejsca

const plural = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);
const longDay = date => date.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' });
const best = (list, value) => list.reduce((a, b) => (value(b) > value(a) ? b : a));

// Średnio punktów za książkę: z moich, a gdy mam ich za mało, z książek wszystkich. Na początku roku i tych jest za mało
// (jedna cienka dawałaby „2 książki do 1. miejsca” przy różnicy 2 pkt), więc wtedy liczy się typowa. Bez debugowych.
const SAMPLE = 3;      // od tylu książek średnia coś znaczy
const TYPICAL = 400;   // mniej więcej tyle dawała książka w 2026
function averageBook(me, readers) {
  const real = books => books.filter(b => !b.debug);
  const mine = real(me?.books ?? []);
  const all = real(readers.flatMap(r => r.books));
  const [books, whose] = mine.length >= SAMPLE ? [mine, 'Twoja książka'] : [all, 'książka'];
  if (books.length < SAMPLE) return { points: TYPICAL, text: `typowa książka daje ok. ${TYPICAL}` };
  const points = Math.max(1, books.reduce((total, book) => total + bookPoints(book), 0) / books.length);
  return { points, text: `${whose} daje średnio ${Math.round(points)}` };
}

/* ---- Półka ---- */
export function shelfView({ me, others, readers }) {
  if (!others.length) return null;  // nikt poza mną nic nie skończył: nie ma się z kim porównać
  const average = averageBook(me, readers);
  const mine = me?.points ?? 0;
  const books = me?.books ?? [];
  const rival = best(others, r => r.points);
  const gap = rival.points - mine;
  if (gap >= 0) {
    const need = Math.ceil((gap + 1) / average.points);
    return {
      title: ['', `${need} ${plural(need, 'książka', 'książki', 'książek')}`, ' do 1. miejsca'],
      sub: gap ? `Brakuje ${gap} pkt, a ${average.text}.` : `Masz tyle samo punktów co ${rival.name}.`,
      body: spines(books, need),
    };
  }
  const ahead = Math.floor(-gap / average.points);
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
export function chartView({ me, others, readers, now }) {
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
    const need = Math.ceil((after(rival, daysLeft) - me.points + 1) / averageBook(me, readers).points);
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
