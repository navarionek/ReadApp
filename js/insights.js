import { bookPoints } from '../supabase/functions/_shared/logic.js';
import { tint } from './look.js';
import { DAY_MS, el, formatBookYear, icon } from './ui.js';

/* ----------------- Statystyki: tempo czytania, rekordy, rozkład długości książek ----------------- */
const MONTH_NAMES = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];

const firstName = name => (name || '?').split(' ')[0];
const formatRate = n => (n < 10 ? n.toFixed(1).replace('.', ',') : String(Math.round(n)));
const plural = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);

// Dni czytania książki z datą rozpoczęcia (minimum 1, żeby nie dzielić przez zero)
const daysOf = b => Math.max(1, (new Date(b.created_at) - new Date(b.started_at)) / DAY_MS);
const isTimed = b => !!b.started_at && !b.unfinished;

function empty(text) {
  return el('div', { class: 'status-box', text });
}

/* ----- 1. Tempo czytania ----- */
function renderPace(readers, colors) {
  const container = document.getElementById('pace-chart');
  const stats = readers
    .map(r => {
      const timed = r.books.filter(isTimed);
      if (!timed.length) return null;
      const days = timed.reduce((sum, b) => sum + daysOf(b), 0);
      const pages = timed.reduce((sum, b) => sum + b.pages, 0);
      return { reader: r, n: timed.length, avgDays: days / timed.length, perDay: pages / days };
    })
    .filter(Boolean)
    .sort((a, b) => b.perDay - a.perDay);

  if (!stats.length) {
    container.replaceChildren(empty('Pojawi się, gdy zaczniecie dodawać książki przez „Zaczynam czytać”.'));
    return;
  }

  const max = stats[0].perDay;
  container.replaceChildren(...stats.map(s => {
    const fill = el('span');
    fill.style.width = `${Math.max(4, (s.perDay / max) * 100)}%`;
    return tint(el('div', { class: 'st-person' }, [
      el('span', { class: 'st-name', text: firstName(s.reader.name) }),
      el('span', { class: 'st-number' }, [el('span', { text: formatRate(s.perDay) }), el('small', { text: 'str./dzień' })]),
      el('span', { class: 'st-track' }, [fill]),
      el('span', { class: 'st-meta', text: `${formatRate(s.avgDays)} ${plural(Math.round(s.avgDays), 'dzień', 'dni', 'dni')} na książkę (z ${s.n} ${s.n === 1 ? 'książki' : 'książek'})` }),
    ]), colors.get(s.reader.key));
  }));
}

/* ----- 2. Rekordy ----- */
function bestBucket(rows, keyOf) {
  const sums = new Map();
  rows.forEach(r => {
    const key = `${r.user_id}|${keyOf(new Date(r.created_at))}`;
    sums.set(key, (sums.get(key) || 0) + bookPoints(r));
  });
  let best = null;
  sums.forEach((points, key) => {
    if (!best || points > best.points) best = { points, key };
  });
  if (!best) return null;
  const [userId, bucket] = best.key.split('|');
  return { userId, bucket, points: best.points };
}

const record = (iconName, label, main, sub, user) => ({ icon: iconName, label, main, sub, user });

// Kafel w kolorze rekordzisty, więc od razu widać, kto zgarnął najwięcej
function recordEl(r, color) {
  return tint(el('div', { class: 'st-record' }, [
    el('span', { class: 'st-sticker' }, [icon(r.icon)]),
    el('span', { class: 'st-label', text: r.label }),
    el('strong', { text: r.main }),
    el('span', { class: 'st-meta', text: r.sub }),
  ]), color);
}

function renderRecords(readers, rows, colors) {
  const items = recordItems(readers, rows);
  document.getElementById('records-grid').replaceChildren(...(items.length ? items.map(r => recordEl(r, colors.get(r.user))) : [empty('Brak wpisów w tym roku.')]));
}

// Rekordy roku jako dane ({ icon, label, main, sub, user }); rysują je Statystyki i widok TV
export function recordItems(readers, rows) {
  const nameOf = new Map(readers.map(r => [r.key, firstName(r.name)]));
  const who = id => nameOf.get(id) || '?';
  const items = [];

  const timed = rows.filter(isTimed);
  if (timed.length) {
    const fastest = timed.reduce((best, b) => (b.pages / daysOf(b) > best.pages / daysOf(best) ? b : best));
    const days = Math.max(1, Math.round(daysOf(fastest)));
    items.push(record('zap', 'Najszybsza książka', fastest.title || 'bez tytułu', `${who(fastest.user_id)} · ${fastest.pages} str. w ${days} ${plural(days, 'dzień', 'dni', 'dni')}`, fastest.user_id));

    const slowest = timed.reduce((best, b) => (daysOf(b) > daysOf(best) ? b : best));
    const slowDays = Math.max(1, Math.round(daysOf(slowest)));
    items.push(record('turtle', 'Najwolniejsza książka', slowest.title || 'bez tytułu', `${who(slowest.user_id)} · ${slowDays} ${plural(slowDays, 'dzień', 'dni', 'dni')}`, slowest.user_id));
  }

  if (rows.length) {
    const top = rows.reduce((best, b) => (bookPoints(b) > bookPoints(best) ? b : best));
    items.push(record('gem', 'Najwięcej punktów za książkę', top.title || 'bez tytułu', `${who(top.user_id)} · ${bookPoints(top)} pkt`, top.user_id));

    const month = bestBucket(rows, d => d.getMonth());
    if (month) {
      items.push(record('calendar', 'Najlepszy miesiąc', `${month.points} pkt`, `${who(month.userId)} · ${MONTH_NAMES[Number(month.bucket)]}`, month.userId));
    }

    // Najwięcej książek w jednym miesiącu (jedna osoba)
    const counts = new Map();
    rows.forEach(r => {
      const key = `${r.user_id}|${new Date(r.created_at).getMonth()}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    let busiest = null;
    counts.forEach((n, key) => { if (!busiest || n > busiest.n) busiest = { n, key }; });
    if (busiest && busiest.n > 1) {
      const [userId, m] = busiest.key.split('|');
      items.push(record('library', 'Najwięcej książek w miesiącu', `${busiest.n} ${plural(busiest.n, 'książka', 'książki', 'książek')}`, `${who(userId)} · ${MONTH_NAMES[Number(m)]}`, userId));
    }

    const finished = rows.filter(r => !r.unfinished);
    if (finished.length) {
      const shortest = finished.reduce((best, b) => (b.pages < best.pages ? b : best));
      items.push(record('feather', 'Najkrótsza książka', shortest.title || 'bez tytułu', `${who(shortest.user_id)} · ${shortest.pages} str.`, shortest.user_id));
    }

    const longestTitle = rows.reduce((best, b) => ((b.title || '').length > (best.title || '').length ? b : best));
    if ((longestTitle.title || '').length > 0) {
      items.push(record('type', 'Najdłuższy tytuł', longestTitle.title, `${who(longestTitle.user_id)} · ${longestTitle.title.length} ${plural(longestTitle.title.length, 'znak', 'znaki', 'znaków')}`, longestTitle.user_id));
    }

    const boosted = rows.reduce((best, b) => (Number(b.multiplier) > Number(best.multiplier) ? b : best));
    if (Number(boosted.multiplier) > 1) {
      items.push(record('sparkles', 'Najwyższy mnożnik', `${String(Number(boosted.multiplier)).replace('.', ',')}x`, `${who(boosted.user_id)} · ${boosted.title || 'bez tytułu'}`, boosted.user_id));
    }

    // Najdłuższa przerwa między dwoma kolejnymi wpisami jednej osoby
    let gap = null;
    readers.forEach(r => {
      const times = r.books.map(b => new Date(b.created_at).getTime()).sort((a, b) => a - b);
      for (let i = 1; i < times.length; i++) {
        const days = Math.round((times[i] - times[i - 1]) / DAY_MS);
        if (!gap || days > gap.days) gap = { days, userId: r.key, from: new Date(times[i - 1]), to: new Date(times[i]) };
      }
    });
    if (gap && gap.days > 0) {
      const label = d => `${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0, 3)}`;
      items.push(record('moon', 'Najdłuższa przerwa', `${gap.days} ${plural(gap.days, 'dzień', 'dni', 'dni')}`, `${who(gap.userId)} · ${label(gap.from)} – ${label(gap.to)}`, gap.userId));
    }

    // Rok wydania znamy tylko dla książek z uzupełnionymi informacjami o książce
    const dated = rows.filter(r => r.published_year != null);
    if (dated.length) {
      const oldest = dated.reduce((best, b) => (b.published_year < best.published_year ? b : best));
      items.push(record('landmark', 'Najstarsza książka', oldest.title || 'bez tytułu', `${who(oldest.user_id)} · wydana ${formatBookYear(oldest.published_year)}`, oldest.user_id));
    }
  }
  return items;
}

/* ----- 3. Rozkład długości książek: stosy, jedna książka = jeden grzbiet ----- */
const BUCKETS = [
  { label: 'do 150', test: p => p <= 150 },
  { label: '151–300', test: p => p > 150 && p <= 300 },
  { label: '301–500', test: p => p > 300 && p <= 500 },
  { label: '501–800', test: p => p > 500 && p <= 800 },
  { label: '800+', test: p => p > 800 },
];

function renderLengths(readers, rows, colors) {
  const container = document.getElementById('length-chart');
  const legend = document.getElementById('length-legend');
  const finished = rows.filter(r => !r.unfinished);
  if (!finished.length) {
    container.replaceChildren(empty('Brak skończonych książek w tym roku.'));
    legend.replaceChildren();
    return;
  }

  const order = [...readers].sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  const piles = BUCKETS.map(b => order.flatMap(reader => finished
    .filter(r => r.user_id === reader.key && b.test(r.pages))
    .map(r => ({ r, reader }))));
  container.style.setProperty('--max', Math.max(...piles.map(p => p.length)));
  container.replaceChildren(...piles.map((pile, i) => el('div', { class: 'st-pile' }, [
    el('strong', { text: String(pile.length) }),
    el('div', { class: 'st-pile-books' }, pile.map(({ r, reader }) => {
      const spine = el('span', { 'data-tip': `${r.title || 'bez tytułu'} · ${firstName(reader.name)}, ${r.pages} str.` });
      spine.style.background = colors.get(reader.key);
      return spine;
    })),
    el('span', { class: 'st-pile-label', text: BUCKETS[i].label }),
  ])));

  legend.replaceChildren(...order.map(r => {
    const key = el('span', { class: 'legend-line' });
    key.style.background = colors.get(r.key);
    return el('span', { class: 'legend-item' }, [key, el('span', { text: firstName(r.name) })]);
  }));
}

export function renderInsights(readers, rows, colors) {
  renderPace(readers, colors);
  renderRecords(readers, rows, colors);
  renderLengths(readers, rows, colors);
}
