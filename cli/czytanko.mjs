#!/usr/bin/env node
// Czytanko z terminala: masowe dodawanie książek. Jeden plik bez zależności, Node 18+.
// Instrukcja: https://czytanko.com/cli/instrukcja.txt
import { readFileSync, realpathSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

// Publiczny adres i publiczny klucz aplikacji (te same co w js/supabase.js); uprawnienia daje dopiero klucz osoby
const API = (process.env.CZYTANKO_API || 'https://ipqjdqvfyfgggykaazug.supabase.co/rest/v1').replace(/\/$/, '');
const PUBLIC_KEY = 'sb_publishable_lYoZG-uKAFWKMzyu4YV45Q_64jU7CBW';

const HELP = `Czytanko CLI

  node czytanko.mjs sprawdz PLIK            sprawdza plik i pokazuje, co zostanie dodane (nic nie zapisuje)
  node czytanko.mjs dodaj PLIK              to samo, a potem pyta i dodaje
  node czytanko.mjs lista [ROK]             Twoje książki z danego roku
  node czytanko.mjs mnozniki                dostępne mnożniki
  node czytanko.mjs szablon                 przykładowy plik CSV

Opcje: --historia   książki sprzed Czytanka (bez punktów, zamiast rankingu)
       --tak        dodaj bez pytania
       --duplikaty  dodaj też książki, które już masz w tym samym roku

Klucz: Czytanko → Ustawienia → „Dodaj wiele książek”. Wklej go, gdy program zapyta,
albo ustaw zmienną CZYTANKO_KLUCZ. Działa najwyżej godzinę.
Instrukcja: https://czytanko.com/cli/instrukcja.txt`;

const TEMPLATE = `tytul;autor;strony;skonczona;zaczeta;mnozniki;niedokonczona;ocena
Lalka;Bolesław Prus;680;2026-03-14;2026-02-20;;;fajna
Cosmos;Carl Sagan;396;2026-05-02;;Angielski+Naukowa;;`;

class Problem extends Error {}

/* ----- Plik ----- */
export const plain = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/[^a-z0-9]+/g, ' ').trim();
const COLUMNS = {
  title: ['tytul', 'title'], author: ['autor', 'author'], pages: ['strony', 'liczba stron', 'pages'],
  finished: ['skonczona', 'data skonczenia', 'finished'], started: ['zaczeta', 'data rozpoczecia', 'started'],
  multipliers: ['mnozniki', 'mnoznik', 'multipliers'], unfinished: ['niedokonczona', 'unfinished'],
  rating: ['ocena', 'rating'], year: ['rok', 'rok przeczytania', 'year'],
};
const columnOf = name => Object.keys(COLUMNS).find(k => COLUMNS[k].includes(plain(name)));

function parseCsv(text) {
  const first = text.split(/\r?\n/, 1)[0];
  const sep = [';', '\t', ','].reduce((a, b) => (first.split(b).length > first.split(a).length ? b : a));
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (quoted) throw new Problem('Niezamknięty cudzysłów w pliku.');
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}

// Zwraca wiersze { title, author, pages, … } z surowymi wartościami
export function readBooks(text) {
  const clean = text.replace(/^\ufeff/, '').trim();
  if (!clean) throw new Problem('Plik jest pusty.');
  let raw;
  if (/^[[{]/.test(clean)) {
    let data;
    try { data = JSON.parse(clean); } catch (err) { throw new Problem(`To nie jest poprawny JSON: ${err.message}`); }
    raw = Array.isArray(data) ? data : data.ksiazki ?? data.books;
    if (!Array.isArray(raw) || raw.some(x => !x || typeof x !== 'object' || Array.isArray(x))) throw new Problem('JSON ma być listą książek.');
  } else {
    const [head, ...rows] = parseCsv(clean);
    raw = rows.map((cells, i) => {
      if (cells.length > head.length) throw new Problem(`Książka ${i + 1}: za dużo kolumn. Pole z separatorem w środku weź w cudzysłów.`);
      return Object.fromEntries(head.map((name, j) => [name, cells[j] ?? '']));
    });
  }
  const unknown = new Set();
  const books = raw.map(item => {
    const book = {};
    Object.entries(item).forEach(([name, value]) => {
      const key = columnOf(name);
      if (key) book[key] = typeof value === 'string' ? value.trim() : value;
      else unknown.add(name);
    });
    return book;
  });
  if (unknown.size) throw new Problem(`Nieznane kolumny: ${[...unknown].join(', ')}. Dozwolone: ${Object.values(COLUMNS).map(c => c[0]).join(', ')}.`);
  if (!books.length) throw new Problem('W pliku nie ma żadnej książki.');
  return books;
}

/* ----- Sprawdzanie ----- */
export const todayInPoland = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(now);
const empty = v => v === undefined || v === null || v === '';

function parseDay(value, name) {
  const text = String(value);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text) || /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text)?.map((x, i, a) => [x, a[3], a[2], a[1]][i]);
  const day = m && `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  const time = Date.parse(`${day}T00:00:00Z`);
  if (!m || Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== day) throw new Problem(`${name}: „${text}” to nie data (RRRR-MM-DD)`);
  if (day > todayInPoland()) throw new Problem(`${name} jest w przyszłości (${day})`);
  return day;
}
// Dzień zapisujemy jako południe w Polsce, a dzisiejszy jako „teraz”, tak jak edytor w aplikacji
const dayToIso = day => (day === todayInPoland() ? new Date().toISOString() : `${day}T11:00:00.000Z`);

function parseInteger(value, name, min, max) {
  const n = typeof value === 'number' ? value : /^-?\d+$/.test(String(value)) ? Number(value) : NaN;
  if (!Number.isInteger(n) || n < min || n > max) throw new Problem(`${name}: liczba od ${min} do ${max}`);
  return n;
}
function parseFlag(value, name) {
  if (empty(value) || value === false || ['nie', 'no', '0', 'false'].includes(plain(value))) return false;
  if (value === true || ['tak', 'yes', '1', 'true', 'x'].includes(plain(value))) return true;
  throw new Problem(`${name}: tak albo nie`);
}
const RATINGS = { 1: ['1', 'fajna', 'dobra'], 0: ['0', 'taka se'], '-1': ['-1', 'slaba'] };
function parseRating(value) {
  if (empty(value)) return null;
  const text = String(value).trim() === '-1' ? '-1' : plain(value);
  const found = Object.keys(RATINGS).find(k => RATINGS[k].includes(text));
  if (found === undefined) throw new Problem('ocena: fajna, taka se, słaba albo puste');
  return Number(found);
}
function parseMultipliers(value, known) {
  const names = Array.isArray(value) ? value : String(value ?? '').split(/[+|,]/);
  const picked = names.map(n => String(n).trim()).filter(Boolean).map(name => {
    const hit = known.find(m => plain(m.label) === plain(name));
    if (!hit) throw new Problem(`nieznany mnożnik „${name}” (są: ${known.map(m => m.label).join(', ') || 'żadne'})`);
    return hit;
  });
  if (new Set(picked).size !== picked.length) throw new Problem('ten sam mnożnik podany dwa razy');
  return { labels: picked.map(m => m.label), value: Math.round(picked.reduce((a, m) => a * Number(m.value), 1) * 10000) / 10000 };
}

export function checkBook(raw, { history = false, multipliers = [] } = {}) {
  const title = String(raw.title ?? '').trim();
  if (!title || title.length > 300) throw new Problem('tytuł: od 1 do 300 znaków');
  const author = String(raw.author ?? '').trim() || null;
  if (author && author.length > 200) throw new Problem('autor: najwyżej 200 znaków');
  const unfinished = parseFlag(raw.unfinished, 'niedokończona');
  if (history) {
    const extra = ['pages', 'finished', 'started', 'multipliers', 'rating'].filter(k => !empty(raw[k]));
    if (extra.length) throw new Problem(`w historii nie ma pól: ${extra.map(k => COLUMNS[k][0]).join(', ')}`);
    return { title, author, unfinished, read_year: empty(raw.year) ? null : parseInteger(raw.year, 'rok', 1900, Number(todayInPoland().slice(0, 4))) };
  }
  if (!empty(raw.year)) throw new Problem('kolumna „rok” jest tylko dla --historia; podaj pełną datę w „skonczona”');
  // Od daty zależy rok rywalizacji, więc nie zgadujemy jej
  if (empty(raw.finished)) throw new Problem('brakuje daty skończenia');
  if (empty(raw.pages)) throw new Problem('brakuje liczby stron');
  const pages = parseInteger(raw.pages, 'strony', 1, 5000);
  const finished = parseDay(raw.finished, 'data skończenia');
  const started = empty(raw.started) ? null : parseDay(raw.started, 'data rozpoczęcia');
  if (finished < '2000-01-01') throw new Problem('data skończenia sprzed 2000 roku; takie książki dodaj z --historia');
  if (started && started > finished) throw new Problem('data rozpoczęcia jest po dacie skończenia');
  const mult = parseMultipliers(raw.multipliers, multipliers);
  return { title, author, pages, unfinished, multiplier: mult.value, multiplier_labels: mult.labels, rating: parseRating(raw.rating), finished, started, points: Math.round(pages * mult.value) };
}

/* ----- API ----- */
function personId(key) {
  let claims;
  try { claims = JSON.parse(Buffer.from(key.split('.')[1], 'base64url')); } catch { /* niżej */ }
  if (!claims?.sub) throw new Problem('To nie wygląda na klucz z Czytanka. Skopiuj go jeszcze raz z ustawień.');
  if (claims.exp * 1000 < Date.now()) throw new Problem('Klucz wygasł. Weź nowy: Czytanko → Ustawienia → „Dodaj wiele książek”.');
  return claims.sub;
}

function client(key) {
  return async (method, path, body) => {
    let res;
    try {
      res = await fetch(`${API}/${path}`, {
        method,
        headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(20000),
      });
    } catch (err) {
      throw new Problem(`Brak połączenia z Czytankiem (${err.cause?.code || err.message}).`);
    }
    const data = await res.json().catch(() => null);
    if (res.status === 401) throw Object.assign(new Problem('Klucz wygasł albo jest niepoprawny. Weź nowy z ustawień Czytanka.'), { stop: true });
    if (!res.ok) throw new Problem(`Czytanko odrzuciło zapis: ${data?.message || `błąd ${res.status}`}`);
    return data;
  };
}

// Baza sama ustawia nowemu wpisowi dzisiejszą datę, więc prawdziwą poprawiamy od razu po dodaniu.
// Gdy to się nie uda, wpis usuwamy, żeby nie policzył się do złego roku.
async function addRead(api, b) {
  const today = b.finished === todayInPoland();
  // Zapas 5 minut na różnicę zegarów: rozpoczęcie nie może być późniejsze niż wpis
  const justNow = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  const noon = b.started && dayToIso(b.started);
  const startedAt = noon && (noon < justNow ? noon : justNow);
  const [row] = await api('POST', 'reads?select=id', {
    title: b.title, author: b.author, pages: b.pages, unfinished: b.unfinished,
    multiplier: b.multiplier, multiplier_labels: b.multiplier_labels, started_at: startedAt,
  });
  const fixes = { ...(today ? {} : { created_at: dayToIso(b.finished) }), ...(b.rating === null ? {} : { rating: b.rating }) };
  if (!Object.keys(fixes).length) return;
  try {
    const changed = await api('PATCH', `reads?id=eq.${row.id}&select=id`, fixes);
    if (!changed?.length) throw new Problem('nie udało się ustawić daty skończenia');
  } catch (err) {
    await api('DELETE', `reads?id=eq.${row.id}&select=id`)
      .catch(() => { err.message += ' UWAGA: wpis został z dzisiejszą datą, popraw go albo usuń na Półce.'; });
    throw err;
  }
}

async function myBooks(api, me, history) {
  return history
    ? (await api('GET', `past_reads?user_id=eq.${me}&select=title,read_year`)).map(r => ({ title: r.title, year: r.read_year }))
    : (await api('GET', `reads?user_id=eq.${me}&select=title,author,pages,multiplier,created_at&order=created_at,id`)).map(r => ({ ...r, day: todayInPoland(new Date(r.created_at)) })).map(r => ({ ...r, year: Number(r.day.slice(0, 4)) }));
}

/* ----- Polecenia ----- */
async function askKey() {
  const fromEnv = process.env.CZYTANKO_KLUCZ?.trim();
  if (fromEnv) return fromEnv;
  if (!process.stdin.isTTY) throw new Problem('Ustaw zmienną CZYTANKO_KLUCZ (klucz: Czytanko → Ustawienia → „Dodaj wiele książek”).');
  return (await ask('Wklej klucz z ustawień Czytanka: ')).trim();
}
async function ask(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try { return await rl.question(question); } finally { rl.close(); }
}

async function importFile(file, { history, yes, duplicates, dryRun }) {
  if (!file) throw new Problem('Podaj plik z książkami. Przykład: node czytanko.mjs szablon');
  let text;
  try { text = readFileSync(file === '-' ? 0 : file, 'utf8'); } catch { throw new Problem(`Nie mogę odczytać pliku „${file}”.`); }
  const raw = readBooks(text);
  const key = await askKey();
  const me = personId(key);
  const api = client(key);
  const [multipliers, mine] = await Promise.all([history ? [] : api('GET', 'multipliers?select=label,value&order=id'), myBooks(api, me, history)]);

  const mark = b => `${plain(b.title)}|${b.year ?? ''}`;
  const have = new Set(mine.map(mark));
  const ready = [];
  const errors = [];
  let skipped = 0;
  raw.forEach((item, i) => {
    try {
      const b = checkBook(item, { history, multipliers });
      const id = mark({ title: b.title, year: history ? b.read_year : Number(b.finished.slice(0, 4)) });
      if (have.has(id) && !duplicates) {
        skipped++;
        console.log(`  =  ${b.title}: już jest, pomijam`);
        return;
      }
      have.add(id);
      ready.push(b);
      console.log(history
        ? `  +  ${b.title}${b.author ? ` (${b.author})` : ''}, ${b.read_year ?? 'bez roku'}`
        : `  +  ${b.finished}  ${b.title}${b.author ? ` (${b.author})` : ''}, ${b.pages} str., ${b.points} pkt${b.multiplier_labels.length ? `, ${b.multiplier_labels.join('+')}` : ''}${b.unfinished ? ', niedokończona' : ''}`);
    } catch (err) {
      if (!(err instanceof Problem)) throw err;
      errors.push(`Książka ${i + 1} („${item.title || 'bez tytułu'}”): ${err.message}`);
    }
  });

  if (errors.length) throw new Problem(`\n${errors.join('\n')}\n\nNic nie dodano. Popraw plik i spróbuj ponownie.`);
  const years = history ? '' : Object.entries(ready.reduce((a, b) => { const y = b.finished.slice(0, 4); a[y] = (a[y] || 0) + b.points; return a; }, {})).map(([y, p]) => `, ${p} pkt w ${y}`).join('');
  console.log(`\nDo dodania: ${ready.length}${years}${skipped ? `. Pominięte: ${skipped}` : ''}.`);
  if (dryRun || !ready.length) return;
  if (!yes) {
    if (!process.stdin.isTTY || file === '-') throw new Problem('Nic nie dodano. Po sprawdzeniu listy uruchom ponownie z opcją --tak.');
    if (!['t', 'tak'].includes(plain(await ask('Dodać? (tak/nie) ')))) { console.log('Nic nie dodano.'); return; }
  }

  let added = 0;
  const failed = [];
  for (const b of ready) {
    try {
      if (history) await api('POST', 'past_reads?select=id', b);
      else await addRead(api, b);
      added++;
      console.log(`  ok ${b.title}`);
    } catch (err) {
      if (!(err instanceof Problem)) throw err;
      failed.push(`${b.title}: ${err.message}`);
      console.log(`  !! ${b.title}: ${err.message}`);
      if (err.stop) break;
    }
  }
  console.log(`\nDodano ${added} z ${ready.length}.`);
  if (failed.length || added < ready.length) throw new Problem('Uruchom to samo polecenie jeszcze raz: dodane książki zostaną pominięte.');
}

async function main(argv) {
  const options = new Set(argv.filter(a => a.startsWith('--')));
  const [command, arg, ...rest] = argv.filter(a => !a.startsWith('--'));
  const bad = [...options].find(o => !['--historia', '--tak', '--duplikaty', '--pomoc', '--help'].includes(o));
  if (bad || rest.length) throw new Problem(`Nie rozumiem: ${bad || rest[0]}\n\n${HELP}`);
  const flags = { history: options.has('--historia'), yes: options.has('--tak'), duplicates: options.has('--duplikaty') };
  if (!command || options.has('--pomoc') || options.has('--help')) return console.log(HELP);
  if (command === 'szablon') return console.log(TEMPLATE);
  if (command === 'sprawdz') return importFile(arg, { ...flags, dryRun: true });
  if (command === 'dodaj') return importFile(arg, flags);
  if (command === 'mnozniki' || command === 'lista') {
    const key = await askKey();
    const me = personId(key);
    const api = client(key);
    if (command === 'mnozniki') return (await api('GET', 'multipliers?select=label,value&order=id')).forEach(m => console.log(`${m.label}  ×${m.value}`));
    const books = (await myBooks(api, me, flags.history)).filter(b => !arg || b.year === Number(arg));
    books.forEach(b => console.log(flags.history ? `${b.year ?? '----'}  ${b.title}` : `${b.day}  ${b.title}${b.author ? ` (${b.author})` : ''}, ${b.pages} str., ${Math.round(b.pages * b.multiplier)} pkt`));
    return console.log(`Razem: ${books.length}`);
  }
  throw new Problem(`Nieznane polecenie „${command}”.\n\n${HELP}`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(err => {
    console.error(err instanceof Problem ? err.message : err);
    process.exitCode = 1;
  });
}
