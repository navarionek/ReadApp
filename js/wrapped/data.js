import { BADGES, earnedBadges } from '../badges.js';
import { groupByReader } from '../data.js';
import { bookPoints, normalizeTitle } from '../../supabase/functions/_shared/logic.js';
import { state } from '../state.js';
import { seriesColors } from '../stats.js';
import { supabaseClient } from '../supabase.js';
import { DAY_MS } from '../ui.js';

/* ----------------- Wrapped: dane i wszystkie wyliczenia (bez rysowania) ----------------- */
// Osobne zapytania, a nie state.statsRows: apka 1 stycznia przestaje widzieć stary rok, a Wrapped
// ogląda się właśnie wtedy. Komplet danych pobieramy raz i liczymy z niego podsumowanie każdej osoby.

const READ_FIELDS = 'id, user_id, title, pages, multiplier, multiplier_labels, unfinished, debug, rating, created_at, started_at, author, published_year, cover_url, profiles(display_name, in_money_prize, avatar_url, color)';

export async function fetchYear(year) {
  const from = new Date(year, 0, 1).toISOString();
  const to = new Date(year + 1, 0, 1).toISOString();
  const [reads, now, queue, badges, comments, goals] = await Promise.all([
    supabaseClient.from('reads').select(READ_FIELDS).gte('created_at', from).lt('created_at', to)
      .order('created_at', { ascending: true }).order('id', { ascending: true }),
    supabaseClient.from('reading_now').select('id, user_id, title, author, started_at, cover_url, page_count').lt('started_at', to),
    supabaseClient.from('reading_queue').select('id, user_id, title, author, cover_url, page_count, created_at').order('created_at', { ascending: true }),
    supabaseClient.from('user_badges').select('user_id, badge_id').eq('year', year),
    supabaseClient.from('book_comments').select('read_id, user_id, created_at').gte('created_at', from).lt('created_at', to),
    supabaseClient.from('year_goals').select('user_id, year, books, set_at').in('year', [year, year + 1]),
  ]);
  if (reads.error) throw reads.error;
  // Reszta to dodatki: bez nich po prostu nie będzie kilku stron
  [now, queue, badges, comments, goals].forEach(r => { if (r.error) console.error('Wrapped:', r.error); });
  return {
    year,
    rows: (reads.data || []).filter(r => r.user_id),
    now: now.data || [],
    queue: queue.data || [],
    badges: badges.data || [],
    comments: comments.data || [],
    goals: goals.data,  // null = nie udało się wczytać
  };
}

/* ----- Drobne narzędzia ----- */
export const firstName = name => (name || '?').trim().split(/\s+/)[0];
export const plural = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);
const sum = (list, fn) => list.reduce((s, x) => s + fn(x), 0);
const maxBy = (list, fn) => list.reduce((best, x) => (best === null || fn(x) > fn(best) ? x : best), null);
const minBy = (list, fn) => maxBy(list, x => -fn(x));
const isTimed = b => !!b.started_at && !b.unfinished;
const daysOf = b => Math.max(1, (new Date(b.created_at) - new Date(b.started_at)) / DAY_MS);
const hasLabel = (b, label) => (b.multiplier_labels || []).some(l => l.toLowerCase() === label);

// Autor może być podany jako „A, B”: każdy osobno
const authorsOf = b => (b.author || '').split(',').map(a => a.trim()).filter(Boolean);

// Numer dnia w roku (0 = 1 stycznia) po dacie lokalnej; UTC, żeby zmiana czasu nie gubiła dnia
const dayIndex = (iso, year) => {
  const d = new Date(iso);
  return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(year, 0, 1)) / DAY_MS);
};

/* ----- Autorzy ----- */
function countAuthors(books) {
  const map = new Map();
  books.forEach(b => {
    new Map(authorsOf(b).map(a => [normalizeTitle(a), a])).forEach((name, key) => {
      if (!key) return;
      const entry = map.get(key) || { key, name, books: 0, pages: 0 };
      entry.books += 1;
      entry.pages += b.pages;
      map.set(key, entry);
    });
  });
  return [...map.values()].sort((a, b) => b.books - a.books || b.pages - a.pages);
}

/* ----- Kalendarz: dni z książką w toku i dni kończenia ----- */
function calendar(books, current, year, lastDay) {
  const reading = new Array(lastDay + 1).fill(false);
  const finished = new Array(lastDay + 1).fill(0);
  const mark = (from, to) => { for (let d = Math.max(0, from); d <= Math.min(lastDay, to); d++) reading[d] = true; };
  books.forEach(b => {
    const end = Math.min(lastDay, dayIndex(b.created_at, year));
    finished[end] += 1;
    mark(b.started_at ? dayIndex(b.started_at, year) : end, end);
  });
  current.forEach(item => mark(dayIndex(item.started_at, year), lastDay));

  let streak = 0;
  let run = 0;
  reading.forEach(on => { run = on ? run + 1 : 0; streak = Math.max(streak, run); });

  const ends = finished.flatMap((n, d) => (n ? [d] : []));
  let gap = null;
  for (let i = 1; i < ends.length; i++) {
    const days = ends[i] - ends[i - 1];
    if (!gap || days > gap.days) gap = { days, from: ends[i - 1], to: ends[i] };
  }
  return { reading, finished, readingDays: reading.filter(Boolean).length, streak, gap, firstEnd: ends[0], maxInDay: Math.max(...finished) };
}

/* ----- Wyścig: punkty dzień po dniu ----- */
function raceOf(readers, year, lastDay) {
  // Do rysowania punkty rozkładają się od rozpoczęcia do skończenia książki (jak na wykresie w Statystykach)…
  const smooth = readers.map(r => {
    const add = new Array(lastDay + 1).fill(0);
    r.books.forEach(b => {
      const end = Math.min(lastDay, dayIndex(b.created_at, year));
      const start = Math.min(end, Math.max(0, b.started_at ? dayIndex(b.started_at, year) : end));
      const perDay = bookPoints(b) / (end - start + 1);
      for (let d = start; d <= end; d++) add[d] += perDay;
    });
    let total = 0;
    return { key: r.key, values: add.map(v => (total += v)) };
  });
  // …a miejsca w rankingu liczą się z tego, co naprawdę było wtedy dodane
  const official = readers.map(r => {
    const add = new Array(lastDay + 1).fill(0);
    r.books.forEach(b => { add[Math.min(lastDay, dayIndex(b.created_at, year))] += bookPoints(b); });
    let total = 0;
    return { key: r.key, values: add.map(v => (total += v)) };
  });
  return { smooth, official };
}

function placesOf(official, key, lastDay) {
  const me = official.find(s => s.key === key);
  const others = official.filter(s => s.key !== key);
  let leading = 0;
  let overtakes = 0;
  let best = Infinity;
  let bestDay = 0;
  let prev = null;
  for (let d = 0; d <= lastDay; d++) {
    if (!me.values[d]) continue;
    const place = 1 + others.filter(s => s.values[d] > me.values[d]).length;
    if (place === 1) leading += 1;
    if (place < best) { best = place; bestDay = d; }
    if (prev !== null && place < prev) overtakes += prev - place;
    prev = place;
  }
  return { leading, overtakes, best, bestDay };
}

/* ----- Karty czytelnicze ----- */
// Cechy 0..1 względem ekipy; z nich radar i karta. Karty rozdajemy tak, żeby się nie powtarzały:
// najpierw ten, kto najmocniej odstaje w danej cesze.
export const TRAITS = [
  { id: 'brick', label: 'Grubość' },
  { id: 'express', label: 'Tempo' },
  { id: 'metronome', label: 'Regularność' },
  { id: 'compass', label: 'Ciekawość' },
  { id: 'machine', label: 'Wehikuł' },
  { id: 'barbell', label: 'Wyzwania' },
];

export const CARDS = {
  brick: { name: 'Cegielnia', line: 'Im grubsza, tym lepsza. Książka, którą można przytrzymać drzwi, to dopiero rozgrzewka.' },
  express: { name: 'Ekspres', line: 'Strony uciekają jak słupy za oknem pociągu. Bez postojów na stacjach pośrednich.' },
  metronome: { name: 'Metronom', line: 'Miesiąc po miesiącu, równo jak w zegarku. Żadnych zrywów, żadnych wymówek.' },
  compass: { name: 'Kompas', line: 'Co książka, to inne nazwisko. Wydeptane ścieżki są dla innych.' },
  machine: { name: 'Wehikuł czasu', line: 'Nowości mogą poczekać. Najlepsze rzeczy napisano, zanim ktokolwiek wymyślił listę bestsellerów.' },
  barbell: { name: 'Sztanga', line: 'Po angielsku? Naukowa? Proszę dołożyć na gryf. Łatwe książki są do przewracania stron.' },
  comet: { name: 'Kometa', line: 'Długo cisza, a potem nagle rozbłysk, który widać z całej ekipy.' },
};

function traitsRaw(reader, year) {
  const { books } = reader;
  const months = new Array(12).fill(0);
  books.forEach(b => { months[new Date(b.created_at).getMonth()] += b.pages; });
  const pages = sum(books, b => b.pages);
  const authors = countAuthors(books);
  const withAuthor = books.filter(b => authorsOf(b).length).length;
  const ages = books.filter(b => b.published_year != null).map(b => Math.log10(Math.max(1, year - b.published_year + 1))).sort((a, b) => a - b);
  const n = books.length;
  return {
    brick: pages / n,
    express: pages,
    metronome: months.filter(Boolean).length,
    // Sama liczba autorów faworyzowałaby tych, co czytają najwięcej, a sam udział tych z jedną książką
    compass: withAuthor ? (authors.length / withAuthor) * Math.sqrt(authors.length) : 0,
    machine: ages.length ? sum(ages, a => a) / ages.length : 0,
    barbell: sum(books, b => (Number(b.multiplier) > 1 ? b.pages : 0)) / pages,
    comet: pages ? (Math.max(...months) / pages) * Math.min(1, n / 3) : 0,
  };
}

function dealCards(readers, year) {
  const raw = new Map(readers.map(r => [r.key, traitsRaw(r, year)]));
  const ids = Object.keys(CARDS);
  const offers = [];
  ids.forEach(id => {
    const values = readers.map(r => raw.get(r.key)[id]);
    const mean = sum(values, v => v) / values.length;
    const sd = Math.sqrt(sum(values, v => (v - mean) ** 2) / values.length) || 1;
    readers.forEach(r => {
      const v = raw.get(r.key)[id];
      // Kometa to ostatnia deska ratunku: ma przegrywać z „prawdziwą” cechą
      if (v > 0) offers.push({ key: r.key, id, z: (v - mean) / sd - (id === 'comet' ? 0.6 : 0) });
    });
  });
  offers.sort((a, b) => b.z - a.z || a.id.localeCompare(b.id) || String(a.key).localeCompare(String(b.key)));
  const cards = new Map();
  const taken = new Set();
  offers.forEach(o => {
    if (cards.has(o.key) || taken.has(o.id)) return;
    cards.set(o.key, o.id);
    taken.add(o.id);
  });
  // Więcej osób niż kart: reszta dostaje swoją najmocniejszą cechę mimo powtórki
  offers.forEach(o => { if (!cards.has(o.key)) cards.set(o.key, o.id); });
  readers.forEach(r => { if (!cards.has(r.key)) cards.set(r.key, 'express'); });

  const radar = new Map(readers.map(r => [r.key, TRAITS.map(t => {
    const top = Math.max(...readers.map(x => raw.get(x.key)[t.id])) || 1;
    return Math.max(0.12, raw.get(r.key)[t.id] / top);
  })]));
  return { cards, radar };
}

/* ----- Medale: w czym ta osoba jest w ekipie pierwsza albo druga ----- */
function medalsOf(ctx, key) {
  const { readers, commentsBy, queueBy, year } = ctx;
  if (readers.length < 3) return [];
  const num = n => String(Math.round(n));
  const rate = n => (n < 10 ? n.toFixed(1).replace('.', ',') : num(n));
  const booksWord = n => `${n} ${plural(n, 'książka', 'książki', 'książek')}`;
  const defs = [
    ['Najwięcej książek', r => r.books.length, booksWord],
    ['Najwięcej stron', r => sum(r.books, b => b.pages), n => `${n} str.`],
    ['Najgrubsza książka', r => Math.max(0, ...r.books.filter(b => !b.unfinished).map(b => b.pages)), n => `${n} str.`],
    ['Najgrubsze książki średnio', r => (r.books.length >= 2 ? sum(r.books, b => b.pages) / r.books.length : 0), n => `${num(n)} str. na książkę`],
    ['Najwięcej różnych autorów', r => countAuthors(r.books).length, n => `${n} ${plural(n, 'nazwisko', 'nazwiska', 'nazwisk')}`],
    ['Najszybsza książka', r => Math.max(0, ...r.books.filter(isTimed).map(b => b.pages / daysOf(b))), n => `${rate(n)} str. dziennie`],
    ['Największa cierpliwość', r => Math.max(0, ...r.books.filter(isTimed).map(b => Math.round(daysOf(b)))), n => `${n} ${plural(n, 'dzień', 'dni', 'dni')} z jedną książką`],
    ['Najstarsza książka', r => Math.max(0, ...r.books.filter(b => b.published_year != null).map(b => year - b.published_year)), n => `sprzed ${n} ${plural(n, 'roku', 'lat', 'lat')}`],
    ['Najwięcej po angielsku', r => r.books.filter(b => hasLabel(b, 'angielski')).length, booksWord],
    ['Najwięcej naukowych', r => r.books.filter(b => hasLabel(b, 'naukowa')).length, booksWord],
    ['Najwięcej zachwytów', r => r.books.filter(b => b.rating === 1).length, n => `${n} × kciuk w górę`],
    ['Najsurowsze oko', r => r.books.filter(b => b.rating === -1).length, n => `${n} × kciuk w dół`],
    ['Najwięcej komentarzy', r => commentsBy.get(r.key) || 0, n => `${n} ${plural(n, 'komentarz', 'komentarze', 'komentarzy')}`],
    ['Najdłuższa kolejka', r => (queueBy.get(r.key) || []).length, n => `${booksWord(n)} do przeczytania`],
    ['Najcieńsza książka', r => -Math.min(Infinity, ...r.books.filter(b => !b.unfinished).map(b => b.pages)), n => `${-n} str.`],
  ];
  return defs.flatMap(([label, value, format]) => {
    const mine = value(readers.find(r => r.key === key));
    if (!mine || !Number.isFinite(mine)) return [];
    const rest = readers.filter(r => r.key !== key).map(value);
    if (rest.includes(mine)) return [];  // remis to nie medal
    const place = 1 + rest.filter(v => v > mine).length;
    return place <= 2 ? [{ label, place, value: format(mine) }] : [];
  });
}

/* ----- Literki i słowa z tytułów ----- */
const STOP = new Set('i w z o a na do się nie to jak od po za ze we czy co dla the of and in to an for is on tom część czesc księga vol czyli oraz przez pod nad bez jest'.split(' '));
function wordsOf(books) {
  const letters = new Map();
  const words = new Map();
  books.forEach(b => {
    const title = (b.title || '').toLowerCase();
    [...title].forEach(c => { if (/\p{L}/u.test(c)) letters.set(c, (letters.get(c) || 0) + 1); });
    new Set(title.match(/\p{L}{3,}/gu) || []).forEach(w => { if (!STOP.has(w)) words.set(w, (words.get(w) || 0) + 1); });
  });
  const top = map => maxBy([...map], e => e[1]);
  const word = top(words);
  return { letter: top(letters), word: word && word[1] > 1 ? word : null };
}

/* ----- Komplet dla jednej osoby ----- */
export function peopleOf(data) {
  const readers = groupByReader(data.rows).sort((a, b) => b.points - a.points);
  const colors = seriesColors(readers);
  const goals = new Map((data.goals || []).filter(g => g.year === data.year).map(g => [g.user_id, g]));
  return readers.map((r, i) => ({ ...r, place: i + 1, color: colors.get(r.key), goal: goals.get(r.key) }));
}

export function buildWrapped(data, key, today = new Date()) {
  const { year } = data;
  const readers = peopleOf(data);
  const me = readers.find(r => r.key === key);
  if (!me) return null;
  const others = readers.filter(r => r.key !== key);
  const { books } = me;
  const finished = books.filter(b => !b.unfinished);

  const daysInYear = Math.round((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / DAY_MS);
  const lastDay = Math.max(0, Math.min(daysInYear - 1, dayIndex(today.toISOString(), year)));

  const pages = sum(books, b => b.pages);
  const timed = books.filter(isTimed).map(b => ({ ...b, days: daysOf(b), perDay: b.pages / daysOf(b) }));
  const current = data.now.filter(i => i.user_id === key);
  const queueBy = new Map();
  data.queue.forEach(q => queueBy.set(q.user_id, [...(queueBy.get(q.user_id) || []), q]));
  const commentsBy = new Map();
  data.comments.forEach(c => commentsBy.set(c.user_id, (commentsBy.get(c.user_id) || 0) + 1));
  const myIds = new Set(books.map(b => b.id));

  const months = Array.from({ length: 12 }, (_, m) => {
    const list = books.filter(b => new Date(b.created_at).getMonth() === m);
    return { m, books: list, pages: sum(list, b => b.pages) };
  });

  // Data poprawiona ręcznie zapisuje się jako 12:00 co do milisekundy, więc nie mówi nic o porze dnia
  const weekdays = new Array(7).fill(0);
  const hours = [];
  books.forEach(b => {
    const d = new Date(b.created_at);
    weekdays[(d.getDay() + 6) % 7] += 1;
    if (!(d.getHours() === 12 && d.getMinutes() === 0 && d.getSeconds() === 0 && d.getMilliseconds() === 0)) hours.push(d.getHours());
  });

  const dated = books.filter(b => b.published_year != null).sort((a, b) => a.published_year - b.published_year);
  const byPoints = (a, b) => bookPoints(b) - bookPoints(a);

  // Mnożniki: ile punktów dołożyły książki „trudniejsze”
  const boosted = books.filter(b => Number(b.multiplier) > 1);
  const labels = new Map();
  boosted.forEach(b => (b.multiplier_labels || []).forEach(l => labels.set(l, (labels.get(l) || 0) + 1)));

  // Wspólne lektury: ten sam tytuł (bez wielkości liter i polskich znaków)
  const mineByTitle = new Map(books.map(b => [normalizeTitle(b.title), b]).filter(([t]) => t));
  const matches = others.map(r => ({
    reader: r,
    shared: [...new Set(r.books.map(b => normalizeTitle(b.title)))].filter(t => mineByTitle.has(t)).map(t => mineByTitle.get(t)),
  })).filter(m => m.shared.length).sort((a, b) => b.shared.length - a.shared.length);
  const readByOthers = new Set(others.flatMap(r => r.books.map(b => normalizeTitle(b.title))));

  const rival = minBy(others, r => Math.abs(r.points - me.points));
  const race = raceOf(readers, year, lastDay);
  const { cards, radar } = dealCards(readers, year);

  // Odznaki: zapisane w bazie plus wychodzące z wpisów (inni zapisują swoje dopiero po otwarciu apki)
  const badgeIds = new Map(readers.map((r, i) => [r.key, new Set([
    ...data.badges.filter(b => b.user_id === r.key).map(b => b.badge_id),
    ...earnedBadges(r, i + 1, readers).map(b => b.id),
  ])]));
  const badges = BADGES.filter(b => badgeIds.get(key).has(b.id))
    .map(b => ({ ...b, owners: [...badgeIds.values()].filter(set => set.has(b.id)).length }));

  const medals = medalsOf({ readers, commentsBy, queueBy, year }, key);
  const myQueue = queueBy.get(key) || [];
  const perDay = pages / (lastDay + 1);
  const avgPages = pages / books.length;
  const queuePages = sum(myQueue, q => q.page_count || avgPages) + sum(current, c => (c.page_count || avgPages) / 2);

  return {
    year, daysInYear, lastDay, me, readers, others,
    name: firstName(me.name),
    books, finished, pages, points: me.points, avgPages, perDay,
    crew: { people: readers.length, books: data.rows.length, pages: sum(data.rows, b => b.pages) },
    moreBooksThan: others.filter(r => r.books.length < books.length).length,
    calendar: calendar(books, current, year, lastDay),
    startedShare: books.filter(b => b.started_at).length / books.length,
    months,
    bestMonth: maxBy(months, m => m.pages),
    weekdays,
    hours,
    longest: maxBy(finished, b => b.pages),
    shortest: minBy(finished, b => b.pages),
    speed: timed.length ? {
      fastest: maxBy(timed, b => b.perDay),
      slowest: maxBy(timed, b => b.days),
      n: timed.length,
      avgDays: sum(timed, b => b.days) / timed.length,
    } : null,
    authors: countAuthors(books),
    dated,
    ratings: {
      ups: books.filter(b => b.rating === 1).sort(byPoints),
      mids: books.filter(b => b.rating === 0).sort(byPoints),
      downs: books.filter(b => b.rating === -1).sort(byPoints),
    },
    boost: { points: sum(boosted, b => bookPoints(b) - b.pages), n: boosted.length, labels: [...labels].sort((a, b) => b[1] - a[1]), best: [...boosted].sort(byPoints)[0] },
    topBook: [...books].sort(byPoints)[0],
    race,
    places: placesOf(race.official, key, lastDay),
    rival,
    matches,
    uniques: books.filter(b => normalizeTitle(b.title) && !readByOthers.has(normalizeTitle(b.title))),
    badges,
    badgesTotal: BADGES.length,
    golds: medals.filter(m => m.place === 1),
    silvers: medals.filter(m => m.place === 2),
    card: cards.get(key),
    cards,
    radar: radar.get(key),
    current,
    queue: myQueue,
    queueDays: queuePages / perDay,
    goal: me.goal?.books ?? null,
    // Pytanie o cel na kolejny rok: tylko zalogowana osoba we własnym Wrapped i tylko, gdy jeszcze go nie ma
    askGoal: key === state.currentUser?.id && year + 1 >= new Date().getFullYear() && !!data.goals && !data.goals.some(g => g.user_id === key && g.year === year + 1),
    comments: { written: commentsBy.get(key) || 0, received: data.comments.filter(c => myIds.has(c.read_id) && c.user_id !== key).length },
    words: wordsOf(books),
    longestTitle: maxBy(books, b => (b.title || '').length),
  };
}
