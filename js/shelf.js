import { openBookEditor } from './bookeditor.js';
import { createAura, inkFor, setAuraColor, setOrbit, holdOrbit, replayOrbit } from './aura.js';
import { commentsSection } from './comments.js';
import { isHidden, loadMyTeam, rememberTeam, TEAM_FIELDS } from './coreteam.js';
import { cropImage } from './cropper.js';
import { viewerId } from './admin.js';
import { loadReads, READ_FIELDS, renderReadingNow } from './data.js';
import { daysSince, formatMultiplier, startFinishing } from './form.js';
import { bookPoints, normalizeTitle, titleEquals } from '../supabase/functions/_shared/logic.js';
import { tint } from './look.js';
import { quizTile, resetQuizzes } from './quiz.js';
import { ratingControl } from './ratings.js';
import { currentScreen, goTo } from './shell.js';
import { state } from './state.js';
import { avatar } from './ranking.js';
import { formatDay, seriesColors } from './stats.js';
import { supabaseClient } from './supabase.js';
import { currentYear, el, formatBookYear, friendlyError, icon, refreshIcons, showToast } from './ui.js';

/* ----------------- Półka (okładki i informacje z publicznych baz) ----------------- */
export const lookupCache = new Map();  // zapytanie -> Promise<{ results, google, failed }>, żeby nie pytać dwa razy w sesji

// google: czy funkcja miała dostęp do Google Books (bez niego „nie znaleziono” nie jest pewne);
// failed: samo wywołanie się nie udało. Obie informacje idą razem z wynikiem, bez wspólnej zmiennej.
export function lookupBook(q, limit = 6) {
  const key = `${q.toLowerCase()}|${limit}`;
  if (!lookupCache.has(key)) {
    lookupCache.set(key, supabaseClient.functions.invoke('book-lookup', { body: { q, limit } })
      .then(({ data, error }) => {
        if (error) throw error;
        return { results: data?.results || [], google: !!data?.google, failed: false };
      })
      .catch(err => {
        lookupCache.delete(key);
        console.error('Book lookup failed:', err);
        return { results: [], google: false, failed: true };
      }));
  }
  return lookupCache.get(key);
}

// Uzupełnianie okładek robi serwer (funkcja fill-book-info): znajduje je, kopiuje do naszego bucketa
// i zapisuje w bazie dla wszystkich, więc cudza półka też ładuje się szybko, a wyszukiwanie dzieje się raz.
// Tu tylko o to prosimy i podstawiamy wynik. onBatch dostaje każdą gotową paczkę (po 5 książek).
const enrichInFlight = new Set();  // `${table}:${id}`: nie pytamy dwa razy o to samo naraz

async function enrichBooks(table, items, onBatch) {
  const todo = items.filter(i => !i.info_checked_at && !enrichInFlight.has(`${table}:${i.id}`));
  todo.forEach(i => enrichInFlight.add(`${table}:${i.id}`));
  try {
    for (let i = 0; i < todo.length; i += 5) {
      const ids = todo.slice(i, i + 5).map(r => r.id);
      try {
        const { data, error } = await supabaseClient.functions.invoke('fill-book-info', { body: { table, ids } });
        if (error) throw error;
        const done = (data?.items || []).filter(it => !it.pending && it.info_checked_at);
        if (done.length) onBatch(done);
      } catch (err) {
        console.error('fill-book-info failed:', err);
      }
    }
  } finally {
    todo.forEach(i => enrichInFlight.delete(`${table}:${i.id}`));  // niepowodzenia spróbujemy przy następnej wizycie
  }
}

const INFO_FIELDS = ['cover_url', 'author', 'published_year', 'page_count', 'info_url', 'description', 'info_checked_at'];

function applyInfo(list, it) {
  const row = list.find(r => r.id === it.id);
  if (row) INFO_FIELDS.forEach(f => { row[f] = it[f]; });
}

// Okładka książki „Teraz czytam”: z bazy; jeśli jej jeszcze nie ma, prosimy serwer i po odpowiedzi
// odrysowujemy wszystkie miejsca, w których może być widoczna (Start, półka, okno).
let openReadingId = null;  // id książki z „Teraz czytam” otwartej w oknie (null = okno pokazuje coś innego)

function redrawReadingCovers() {
  renderReadingNow();
  if (currentScreen() === 'polka') renderShelf();
  const item = state.readingNow.find(i => i.id === openReadingId);
  const picker = document.querySelector('#book-modal-body .cover-picker');
  // Nie ruszamy okna, gdy ktoś właśnie wybiera okładkę
  if (item && !document.getElementById('book-modal').hidden && (!picker || picker.hidden)) openReadingModal(item);
  refreshIcons();
}

export function readingCoverOf(item) {
  if (item.info_checked_at) return item;  // okładka wybrana albo zapisana w bazie
  enrichBooks('reading_now', [item], items => {
    items.forEach(it => applyInfo(state.readingNow, it));
    redrawReadingCovers();
  });
  return null;
}

// Serwer (fill-book-info) uzupełnia dane tylko wpisom bez info_checked_at i wpisuje wtedy rok
// z wyszukiwarki. Zanim zapiszemy rok ręcznie, niech to uzupełnienie się odbędzie, inaczej
// nadpisałoby nasz rok. Gdy serwer nie da rady (np. Google nie odpowiada), sami oznaczamy wpis
// jako sprawdzony: rok zostaje, a okładkę można wtedy wybrać ręcznie.
export async function settleBookInfo(table, row) {
  if (row.info_checked_at) return {};
  try {
    const { data, error } = await supabaseClient.functions.invoke('fill-book-info', { body: { table, ids: [row.id] } });
    if (error) throw error;
    const it = (data?.items || []).find(i => i.id === row.id && !i.pending && i.info_checked_at);
    if (it) {
      INFO_FIELDS.forEach(f => { if (f in it) row[f] = it[f]; });
      return {};
    }
  } catch (err) {
    console.error('fill-book-info failed:', err);
  }
  return { info_checked_at: new Date().toISOString() };
}

// source: element okładki, z którego otwarto okno (okładka przeleci z niego na środek)
export function openReadingModal(item, source = null) {
  const info = readingCoverOf(item);
  openReadingId = item.id;
  const book = { title: item.title, cover_url: info?.cover_url, author: item.author || info?.author };
  const own = item.user_id === viewerId();
  const days = daysSince(item.started_at);
  const started = new Date(item.started_at);
  const actions = own ? [] : wantButton(item);
  if (own) {
    const done = el('button', { type: 'button', class: 'btn btn-primary btn-block' }, [icon('check'), el('span', { text: 'Skończone' })]);
    done.addEventListener('click', async () => {
      await closeBookModal({ animate: false });
      startFinishing(item);
    });
    actions.push(done, editButton('reading_now', item, {
      onSaved: () => {
        if (currentScreen() === 'polka') renderShelf();
        const fresh = state.readingNow.find(i => i.id === item.id);
        if (fresh) openReadingModal(fresh);
      },
      onRemoved: () => { if (currentScreen() === 'polka') renderShelf(); },
    }));
  }
  showSheet(bookSheet({
    book,
    year: item.published_year,
    kicker: own ? 'Czytam teraz' : 'Czyta teraz',
    facts: [
      [days ? String(days) : 'dziś', days ? plural(days, 'dzień', 'dni', 'dni') : 'zaczęta'],
      ...(item.page_count ? [[String(item.page_count), 'stron']] : []),
    ],
    meta: `Zaczęta ${formatDay(started)} ${started.getFullYear()}`,
    description: item.description,
    link: item.info_url,
    actions,
  }), source);
}

export function titleHue(title) {
  let h = 0;
  for (const c of title || '') h = (h * 31 + c.codePointAt(0)) % 360;
  return h;
}

// Okładka albo zastępcza „okładka” z tytułem (kolor z tytułu, więc zawsze ten sam)
export function coverEl(book, extraClass = '') {
  const placeholder = () => {
    const h = titleHue(book.title);
    const ph = el('div', { class: `book-cover placeholder ${extraClass}`, 'aria-hidden': 'true' }, [
      el('span', { class: 'ph-title', text: book.title || 'bez tytułu' }),
      ...(book.author ? [el('span', { class: 'ph-author', text: book.author })] : []),
    ]);
    ph.style.background = `linear-gradient(160deg, hsl(${h} 45% 42%), hsl(${(h + 40) % 360} 50% 24%))`;
    return ph;
  };
  if (!book.cover_url) return placeholder();
  const img = el('img', { class: `book-cover ${extraClass}`, src: book.cover_url, alt: `Okładka: ${book.title}`, loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
  img.addEventListener('error', () => img.replaceWith(placeholder()));
  return img;
}

/* ----------------- Do przeczytania (kolejka) ----------------- */
// Uzupełnianie okładek książek w kolejce (patrz enrichBooks)
async function fillMissingQueueInfo(userId) {
  await enrichBooks('reading_queue', state.shelfQueue, items => {
    if ((state.shelfUserId || viewerId()) !== userId) return;  // ktoś przełączył półkę
    items.forEach(it => applyInfo(state.shelfQueue, it));
    if (currentScreen() === 'polka') renderShelf();
  });
}

// „Też chcę przeczytać” w oknie cudzej książki: dokłada ją do mojej kolejki razem z okładką i opisem.
// Gdy już ją mam, zamiast przycisku jest informacja, gdzie
function wantButton(row) {
  const me = viewerId();
  if (!me || !row.title || !row.user_id || row.user_id === me) return [];
  const same = other => titleEquals(row.title, other.title);
  const have = state.myQueue.some(same) ? 'Jest w twojej kolejce'
    : state.readingNow.some(i => i.user_id === me && same(i)) ? 'Właśnie ją czytasz'
    : [...state.statsRows.filter(r => r.user_id === me), ...(shelfCache.get(me)?.rows || [])].some(same) ? 'Masz ją już za sobą'
    : null;
  const btn = el('button', { type: 'button', class: 'btn btn-primary btn-block' });
  const show = (name, text) => btn.replaceChildren(icon(name), el('span', { text }));
  if (have) {
    show('check', have);
    btn.disabled = true;
    return [btn];
  }
  show('bookmark-plus', 'Też chcę przeczytać');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    const values = { title: row.title, author: row.author || null, from_user_id: row.user_id };
    // Bez info_checked_at książka nie ma jeszcze danych z bazy: uzupełni je serwer, jak przy zwykłym dodaniu
    if (row.info_checked_at) {
      for (const field of INFO_FIELDS) if (row[field] != null) values[field] = row[field];
    }
    const { data, error } = await supabaseClient.from('reading_queue').insert(values).select('id, title, author');
    if (error) {
      btn.disabled = false;
      showToast('Nie udało się dodać: ' + friendlyError(error));
      return;
    }
    state.myQueue.push(...data);
    show('check', 'Jest w twojej kolejce');
    refreshIcons();
    showToast('Dodane do „Do przeczytania”.');
  });
  return [btn];
}

export function openQueueModal(item, source = null) {
  openReadingId = null;
  const own = item.user_id === viewerId();
  const added = new Date(item.created_at);
  const actions = own ? [] : wantButton(item);
  if (own) {
    const start = el('button', { type: 'button', class: 'btn btn-primary btn-block' }, [icon('book-open'), el('span', { text: 'Zaczynam czytać' })]);
    start.addEventListener('click', async () => {
      start.disabled = true;
      const { error } = await supabaseClient.rpc('start_from_queue', { p_id: item.id });
      if (error) {
        start.disabled = false;
        showToast('Nie udało się: ' + friendlyError(error));
        return;
      }
      await closeBookModal({ animate: false });
      showToast('Zaczęte! Książka jest teraz w „Czyta teraz”.');
      shelfSignature = null;
      await loadReads();
      await loadShelf();
    });
    actions.push(start, editButton('reading_queue', item, {
      onSaved: () => {
        renderShelf();
        openQueueModal(item);
      },
      onRemoved: () => {
        shelfSignature = null;
        loadShelf();
      },
    }));
  }
  showSheet(bookSheet({
    book: { title: item.title, cover_url: item.cover_url, author: item.author },
    year: item.published_year,
    kicker: 'Do przeczytania',
    facts: item.page_count ? [[String(item.page_count), 'stron']] : [],
    meta: `W kolejce od ${formatDay(added)} ${added.getFullYear()}${item.from?.display_name ? ` · z półki: ${firstName(item.from.display_name)}` : ''}`,
    description: item.description,
    link: item.info_url,
    actions,
  }), source);
}

const QUEUE_FIELDS = 'id, user_id, title, author, cover_url, published_year, page_count, info_url, description, info_checked_at, created_at, from:profiles!reading_queue_from_user_id_fkey(display_name)';
const PAST_FIELDS = 'id, user_id, title, author, read_year, unfinished, cover_url, published_year, page_count, info_url, description, info_checked_at, created_at';

let shelfSeq = 0;  // numer ostatniego żądania półki: starsze odpowiedzi są ignorowane
let shelfSignature = null;  // odcisk ostatnio pobranych danych: bez zmian = nie rysujemy półki od nowa
let loadedOwner = null;     // czyje książki są teraz w state.shelfRows
let shelfRenderId = 0;
const shelfCache = new Map();  // userId -> { rows, queue, past, signature }: ostatnio pobrana półka każdej osoby (tylko w tej sesji)
let shownOwner = null;     // czyja półka jest narysowana pod kartą (przy zmianie osoby wjeżdża od nowa)

// Odcisk tego, co widać na półce (wpisy z bazy + „Czyta teraz”), liczony z danych sprzed lokalnych uzupełnień
function shelfSig(userId, rows, queue = [], past = []) {
  const current = state.readingNow.filter(item => item.user_id === userId);
  return JSON.stringify([
    userId,
    queue.map(q => [q.id, q.title, q.author, q.cover_url, q.info_checked_at]),
    past.map(r => [r.id, r.title, r.author, r.read_year, r.unfinished, r.cover_url, r.published_year, r.info_checked_at]),
    rows.map(r => [r.id, r.title, r.pages, r.multiplier, r.unfinished, r.rating, r.created_at, r.cover_url, r.author, r.published_year, r.info_checked_at]),
    current.map(i => [i.id, i.title, i.cover_url, i.info_checked_at]),
  ]);
}

export async function loadShelf() {
  const userId = state.shelfUserId || viewerId();
  if (!userId) return;
  const seq = ++shelfSeq;
  const shelf = document.getElementById('shelf');
  const cached = shelfCache.get(userId);
  if (cached && loadedOwner !== userId) {
    // Osobę znamy już z tej sesji: jej półka pojawia się od razu z pamięci (bez czekania na sieć, kiedy stara
    // półka stała przygaszona), a świeże dane dochodzą w tle i rysują ją od nowa tylko, jeśli się zmieniły.
    // Rysujemy w następnej klatce, żeby stuknięcie zdążyło się pokazać
    requestAnimationFrame(() => {
      if (seq !== shelfSeq || loadedOwner === userId) return;
      state.shelfRows = cached.rows;
      state.shelfQueue = cached.queue;
      state.shelfPast = cached.past;
      shelfSignature = cached.signature;
      loadedOwner = userId;
      renderShelf();
    });
  } else if (loadedOwner !== userId) {
    // Przy zmianie osoby stara półka przygasa, zamiast znikać pod napisem „Ładowanie”
    if (shownOwner && shownOwner !== userId && shelf.querySelector('.shelf-section, .status-box:not(.loading)')) shelf.classList.add('switching');
    else shelf.replaceChildren(el('div', { class: 'status-box loading', text: 'Ładowanie półki…' }));
  } else {
    shelf.classList.remove('switching');  // powrót do tej samej osoby, zanim wczytała się inna
  }
  loadShelfPeople();

  const [readsResult, queueResult, pastResult] = await Promise.all([
    supabaseClient
      .from('reads')
      .select('id, user_id, title, pages, multiplier, multiplier_labels, unfinished, rating, created_at, started_at, cover_url, author, published_year, info_url, description, info_checked_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false }),
    supabaseClient
      .from('reading_queue')
      .select(QUEUE_FIELDS)
      .eq('user_id', userId)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true }),
    supabaseClient
      .from('past_reads')
      .select(PAST_FIELDS)
      .eq('user_id', userId)
      .order('read_year', { ascending: false, nullsFirst: false })
      .order('id', { ascending: false }),
  ]);
  const { data, error } = readsResult;
  if (queueResult.error) console.error('Error loading reading queue:', queueResult.error);
  const queueRows = queueResult.data || [];
  if (pastResult.error) console.error('Error loading past reads:', pastResult.error);
  const pastRows = pastResult.data || [];

  if (seq !== shelfSeq) return;  // w międzyczasie ktoś przełączył półkę albo odświeżył ją ponownie
  if (error) {
    shelfSignature = loadedOwner = null;  // po błędzie następna próba rysuje wszystko od nowa
    shelf.classList.remove('switching');
    shelf.replaceChildren(el('div', { class: 'status-box', text: 'Nie udało się wczytać półki. ' + friendlyError(error) }));
    return;
  }
  const signature = shelfSig(userId, data || [], queueRows, pastRows);
  // Nic się nie zmieniło od ostatniej wizyty: zostawiamy półkę w spokoju, żeby okładki nie mrugały
  // (pusta półka też się liczy: bez tego wjeżdżała drugi raz)
  if (signature === shelfSignature && loadedOwner === userId) return;
  shelfSignature = signature;
  state.shelfRows = data || [];
  state.shelfQueue = queueRows;
  state.shelfPast = pastRows;
  loadedOwner = userId;
  shelfCache.set(userId, { rows: state.shelfRows, queue: state.shelfQueue, past: state.shelfPast, signature });
  renderShelf();
  fillMissingBookInfo(userId);
  fillMissingQueueInfo(userId);
  fillMissingPastInfo(userId);
}

/* ----------------- Półka ----------------- */
// U góry nagłówek osoby (zdjęcie, liczby, w tle karta w kolorze osoby z orbitą książek, js/aura.js) i wybór, czyją
// półkę oglądamy. Niżej „Czytam teraz” jako karty, stos „Do przeczytania” i przeczytane książki
// w siatce okładek, rok po roku. Stuknięcie otwiera okno książki.
const firstName = name => (name || '?').split(' ')[0];
const plural = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);

let shelfPeople = [];    // [{ key, name, avatarUrl, color }] z profili

export async function loadShelfPeople() {
  const [{ data, error }] = await Promise.all([
    supabaseClient.from('profiles').select(`display_name, avatar_url, color, ${TEAM_FIELDS}`).order('display_name'),
    loadMyTeam(),
  ]);
  if (error) return;
  rememberTeam(data);
  shelfPeople = data.filter(p => !isHidden(p.id) || p.id === state.shelfUserId).map(p => ({ key: p.id, name: p.display_name || '?', avatarUrl: p.avatar_url, color: p.color }));
  renderShelfPeople();
  renderShelfHero();
}

function shelfOwner() {
  const id = state.shelfUserId || viewerId();
  return shelfPeople.find(p => p.key === id) || { key: id, name: '' };
}

// Zaznaczona osoba ma być widoczna na pasku: gdy ktoś na nim dochodzi (np. po wyłączeniu Core Teamu), wypychał ją
// za ekran i książki pod spodem wyglądały na cudze. Tylko po zmianie, żeby nie przerywać przewijania palcem.
let peopleShown = '';
function keepActiveInView(box) {
  const chip = box.querySelector('.shelf-person.active');
  if (!chip || !box.clientWidth) return;
  const shown = [chip.dataset.id, ...shelfPeople.map(p => p.key)].join();
  if (shown === peopleShown) return;
  const left = chip.getBoundingClientRect().left - box.getBoundingClientRect().left + box.scrollLeft;
  const edge = 24;
  const target = Math.max(Math.min(box.scrollLeft, left - edge), left + chip.offsetWidth + edge - box.clientWidth);
  box.scrollTo({ left: target, behavior: peopleShown && !calmMotion() ? 'smooth' : 'auto' });
  peopleShown = shown;
}

// Wybór osoby: okrągłe zdjęcia z imionami, przewijane w bok
function renderShelfPeople() {
  const box = document.getElementById('shelf-people');
  if (shelfPeople.length < 2) {
    box.replaceChildren();
    return;
  }
  const colors = seriesColors(shelfPeople);
  const current = state.shelfUserId || viewerId();
  const me = viewerId();
  const people = [...shelfPeople].sort((a, b) => (b.key === me) - (a.key === me));  // ja na początku, reszta alfabetycznie
  box.replaceChildren(...people.map(p => {
    const active = p.key === current;
    const chip = el('button', { type: 'button', class: `shelf-person${active ? ' active' : ''}`, 'aria-pressed': String(active), 'data-id': p.key }, [
      avatar(p, colors),
      el('span', { text: p.key === me ? 'Ty' : firstName(p.name) }),
    ]);
    chip.style.setProperty('--person', colors.get(p.key));
    chip.style.setProperty('--person-ink', inkFor(colors.get(p.key)));
    tint(chip, colors.get(p.key));
    chip.addEventListener('click', () => {
      if (active) return;
      state.shelfUserId = p.key === me ? null : p.key;
      renderShelfPeople();
      renderShelfHero();  // kolory i imię zmieniają się od razu, książki dojdą po wczytaniu
      loadShelf();
    });
    return chip;
  }));
  keepActiveInView(box);
}

// Karta zostaje między przełączeniami osób; zmienia się to, co trzeba (płynnie, patrz js/aura.js).
// Książki nowej osoby przychodzą chwilę później: do tego czasu liczby są przygaszone, a orbity nie ma.
let heroDrawn = { owner: null, orbit: null, stats: [0, 0, 0] };

// Liczby na karcie: z bieżącego roku albo ze wszystkich lat (wybór zostaje w telefonie)
const STATS_RANGE_KEY = 'shelf-stats';
let statsRange = 'all';
try {
  if (localStorage.getItem(STATS_RANGE_KEY) === 'year') statsRange = 'year';
} catch { /* bez pamięci przeglądarki: łącznie */ }

function statsSwitch() {
  const option = range => {
    const button = el('button', { type: 'button', 'data-range': range });
    button.addEventListener('click', () => {
      statsRange = range;
      try { localStorage.setItem(STATS_RANGE_KEY, range); } catch { /* wybór tylko do zamknięcia aplikacji */ }
      renderShelfHero();
    });
    return button;
  };
  const group = el('div', { class: 'shelf-range', role: 'group', 'aria-label': 'Zakres statystyk' }, [option('year'), option('all')]);
  group.addEventListener('pointerdown', e => e.stopPropagation());  // przełączanie nie rozkręca okręgów na karcie
  return group;
}

// Liczba „przewija się” od poprzedniej wartości do nowej
function countTo(node, from, to) {
  const show = n => { node.textContent = Math.round(n).toLocaleString('pl-PL'); };
  cancelAnimationFrame(node._count);
  if (from === to || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    show(to);
    return;
  }
  const start = performance.now();
  const step = now => {
    const t = Math.min(1, (now - start) / 600);
    show(from + (to - from) * (1 - (1 - t) ** 3));
    if (t < 1) node._count = requestAnimationFrame(step);
  };
  node._count = requestAnimationFrame(step);
}

// Wejście na Półkę: okręgi na karcie wyrastają od nowa (gdy karta jest już narysowana)
export function replayShelfOrbit() {
  const hero = document.getElementById('shelf-hero');
  if (hero?.querySelector('.shelf-aura') && heroDrawn.orbit) replayOrbit(hero);
  // Ekran wchodzi od góry: tło z poprzedniej wizyty zaczyna od nowa, schowane pod kartą
  backdropAt = 0;
  scheduleBackdrop();
}

/* ----- Tło Półki z karty osoby ----- */
// Gdy karta osoby chowa się u góry przy przewijaniu, jej gradient (warstwa #shelf-backdrop w tych samych
// barwach, zawsze na cały ekran) się rozjaśnia i zostaje tłem; przy powrocie gaśnie. Tylko przezroczystość:
// skalowanie warstwy od rozmiaru karty pokazywało w trakcie jej brzeg i obciążało przewijanie.
// Przewijanie wyznacza tylko cel: tło dochodzi do niego płynnie i z opóźnieniem (BACKDROP_LAG), więc
// nawet po szybkim przewinięciu pojawia się w swoim tempie, a nie skacze razem z palcem.
const BACKDROP_LAG = 200;  // stała czasu dochodzenia do celu (ms); do celu ok. 0,6 s
const BACKDROP_LAG_BACK = 90;  // to samo przy gaszeniu (przewijanie w górę): szybciej
const BACKDROP_EARLY = 0.6;    // tło jest w pełni, gdy schowała się taka część karty
let backdropFrame = 0;
let backdropAt = 0;        // bieżący stan 0 (niewidoczne) .. 1 (w pełni)
let backdropLast = 0;

function placeBackdrop(now) {
  backdropFrame = 0;
  const backdrop = document.getElementById('shelf-backdrop');
  const hero = document.getElementById('shelf-hero');
  if (!backdrop || !hero?.offsetHeight || currentScreen() !== 'polka') {
    backdropLast = 0;
    return;
  }
  for (const name of ['--aura-h', '--aura-s']) {
    const value = hero.style.getPropertyValue(name);
    if (value && backdrop.style.getPropertyValue(name) !== value) backdrop.style.setProperty(name, value);
  }
  const card = hero.getBoundingClientRect();
  const hidden = Math.min(1, Math.max(0, -card.top / (card.height * BACKDROP_EARLY)));  // jak daleko karta uciekła w górę (1 = po schowaniu BACKDROP_EARLY jej wysokości)
  const target = hidden * hidden * (3 - 2 * hidden);
  const dt = backdropLast ? Math.min(64, now - backdropLast) : 16;
  backdropLast = now;
  // Pojawianie spokojne, gaszenie szybsze: po powrocie na górę tło nie zostaje za wracającą kartą
  const lag = target < backdropAt ? BACKDROP_LAG_BACK : BACKDROP_LAG;
  backdropAt += (target - backdropAt) * (1 - Math.exp(-dt / lag));
  if (Math.abs(target - backdropAt) < 0.002) backdropAt = target;
  backdrop.style.opacity = backdropAt.toFixed(3);
  // Jeszcze nie u celu: następna klatka (także gdy przewijanie już stanęło)
  if (backdropAt !== target) backdropFrame = requestAnimationFrame(placeBackdrop);
  else backdropLast = 0;
}

function scheduleBackdrop() {
  if (!backdropFrame) backdropFrame = requestAnimationFrame(placeBackdrop);
}

window.addEventListener('scroll', scheduleBackdrop, { passive: true });
window.addEventListener('resize', scheduleBackdrop);

function renderShelfHero() {
  const hero = document.getElementById('shelf-hero');
  const owner = shelfOwner();
  const isOwn = owner.key === viewerId();
  const loaded = loadedOwner === owner.key;
  const rows = loaded ? state.shelfRows.filter(r => r.user_id === owner.key) : [];
  const colors = seriesColors(shelfPeople.length ? shelfPeople : [owner]);

  const fresh = !hero.querySelector('.shelf-aura');
  if (fresh) {
    hero.replaceChildren(
      createAura(),
      el('div', { class: 'shelf-hero-body' }),
      statsSwitch(),
      el('div', { class: 'shelf-stats' }, [0, 1, 2].map(() => el('div', { class: 'shelf-stat' }, [el('strong', { text: '0' }), el('span')]))),
    );
    heroDrawn = { owner: null, orbit: null, stats: [0, 0, 0] };
    // Przytrzymanie karty rozkręca okręgi; puszczenie (albo przewinięcie strony palcem) je wyhamowuje
    hero.addEventListener('pointerdown', () => holdOrbit(hero, true));
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) hero.addEventListener(type, () => holdOrbit(hero, false));
    hero.addEventListener('contextmenu', e => e.preventDefault());  // długie przytrzymanie bez menu telefonu
  }
  const changed = owner.key !== heroDrawn.owner;
  const avatarSig = `${owner.name}|${owner.avatarUrl || ''}|${colors.get(owner.key)}`;
  tint(hero, colors.get(owner.key), 'deep');
  tint(document.getElementById('shelf'), colors.get(owner.key), 'light');
  setAuraColor(hero, colors.get(owner.key), !fresh);
  scheduleBackdrop();  // tło ekranu w barwach karty

  if (changed) {
    hero.querySelector('.shelf-hero-body').replaceChildren(
      avatar(owner, colors, 'rank-avatar-lg shelf-hero-avatar hero-enter'),
      el('div', { class: 'shelf-hero-text hero-enter' }, [
        el('span', { class: 'shelf-hero-kicker' }),
        el('h2', { class: 'shelf-hero-title' }),
      ]),
    );
    if (!fresh) setOrbit(hero, null, '', true);  // okręgi czekają przygaszone na książki nowej osoby
    heroDrawn.orbit = null;
  } else if (avatarSig !== heroDrawn.avatar) {
    // Ta sama osoba, ale doszły jej dane: karta bywa rysowana, zanim wczytają się profile (bez imienia
    // i zdjęcia awatar był inicjałem „?”), a sam awatar odświeżał się dotąd tylko przy zmianie osoby
    hero.querySelector('.shelf-hero-avatar')?.replaceWith(avatar(owner, colors, 'rank-avatar-lg shelf-hero-avatar'));
  }
  heroDrawn.avatar = avatarSig;
  hero.querySelector('.shelf-hero-kicker').textContent = isOwn ? 'Twoja półka' : 'Półka';
  hero.querySelector('.shelf-hero-title').textContent = firstName(owner.name) || 'Półka';

  hero.querySelectorAll('.shelf-range button').forEach(button => {
    button.textContent = button.dataset.range === 'year' ? String(currentYear()) : 'Łącznie';
    button.setAttribute('aria-pressed', String(button.dataset.range === statsRange));
  });

  const stats = hero.querySelector('.shelf-stats');
  stats.classList.toggle('pending', !loaded);
  if (loaded) {
    const counted = statsRange === 'year' ? rows.filter(r => new Date(r.created_at).getFullYear() === currentYear()) : rows;
    const loved = counted.filter(r => r.rating === 1).length;
    const values = [counted.length, counted.reduce((sum, r) => sum + (r.pages || 0), 0), loved];
    const labels = [plural(counted.length, 'książka', 'książki', 'książek'), plural(values[1], 'strona', 'strony', 'stron'), plural(loved, 'ulubiona', 'ulubione', 'ulubionych')];
    [...stats.children].forEach((tile, i) => {
      countTo(tile.firstChild, heroDrawn.stats[i], values[i]);
      tile.lastChild.textContent = labels[i];
    });
    heroDrawn.stats = values;

    // Orbita: okręgi płynnie przechodzą w nowe (inna osoba, nowa książka, zmiana oceny)
    const orbitSig = JSON.stringify(rows.map(r => [r.id, r.pages, r.rating, r.multiplier, r.unfinished]));
    if (orbitSig !== heroDrawn.orbit) {
      setOrbit(hero, rows, String(owner.key), true);
      heroDrawn.orbit = orbitSig;
    }
  }
  heroDrawn.owner = owner.key;
}

/* ----- Szukanie na półce ----- */
// Każde słowo musi być w tytule albo autorze (bez wielkości liter i polskich znaków). Filtr zostaje przy
// zmianie osoby, więc można sprawdzić, kto ma daną książkę.
let shelfWords = [];

const matchesWords = row => {
  const text = normalizeTitle(`${row.title || ''} ${row.author || ''}`);
  return shelfWords.every(word => text.includes(word));
};
const filtering = () => shelfWords.length > 0;

export function initShelfSearch() {
  const input = document.getElementById('shelf-query');
  let timer = null;
  const apply = () => {
    shelfWords = normalizeTitle(input.value).split(' ').filter(Boolean);
    if (loadedOwner) renderShelf();
  };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(apply, 120);
  });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });  // chowa klawiaturę
  // Lupka otwiera pole, krzyżyk je chowa i czyści szukanie
  document.getElementById('shelf-search-btn').addEventListener('click', () => {
    const open = document.getElementById('shelf-search-field').hidden;
    showSearchField(open);
    if (open) {
      input.focus({ preventScroll: true });
      return;
    }
    clearTimeout(timer);
    input.value = '';
    if (filtering()) apply();
  });
}

function showSearchField(open) {
  const button = document.getElementById('shelf-search-btn');
  document.getElementById('shelf-search-field').hidden = !open;
  button.setAttribute('aria-expanded', String(open));
  button.title = open ? 'Zamknij szukanie' : 'Szukaj na półce';
  button.setAttribute('aria-label', button.title);
}

function resetShelfSearch() {
  shelfWords = [];
  document.getElementById('shelf-query').value = '';
  showSearchField(false);
  document.getElementById('shelf-search').hidden = true;
}

export function renderShelf() {
  renderShelfPeople();
  renderShelfHero();
  const userId = state.shelfUserId || viewerId();
  if (loadedOwner !== userId) return;  // w pamięci są książki kogoś innego: te właściwe zaraz wczyta loadShelf
  const isOwn = userId === viewerId();
  const sections = [];
  const heading = (text, count) => el('h3', { class: 'shelf-heading' }, [
    el('span', { text }),
    ...(count ? [el('span', { class: 'shelf-heading-count', text: String(count) })] : []),
  ]);

  // Czytam teraz: karty z okładką i licznikiem dni
  const filtered = filtering();
  const current = state.readingNow.filter(item => item.user_id === userId && matchesWords(item));
  const queue = state.shelfQueue.filter(matchesWords);
  const rows = state.shelfRows.filter(matchesWords);
  const past = state.shelfPast.filter(matchesWords);
  document.getElementById('shelf-search').hidden = !filtered && !state.shelfRows.length && !state.shelfPast.length && !state.shelfQueue.length;
  document.getElementById('shelf').classList.toggle('filtered', filtered);
  if (current.length) {
    sections.push(el('section', { class: 'shelf-section' }, [
      heading(isOwn ? 'Czytam teraz' : 'Czyta teraz'),
      el('div', { class: 'shelf-now' }, current.map(item => {
        const info = readingCoverOf(item);
        const book = { title: item.title, cover_url: info?.cover_url, author: item.author || info?.author };
        const days = daysSince(item.started_at);
        const card = el('button', { type: 'button', class: 'shelf-now-card' }, [
          coverEl(book),
          el('span', { class: 'shelf-now-text' }, [
            el('strong', { text: item.title }),
            ...(book.author ? [el('span', { class: 'shelf-now-author', text: book.author })] : []),
            el('span', { class: 'shelf-now-days' }, [icon('bookmark'), el('span', { text: days > 1 ? `od ${days} dni` : days ? 'od wczoraj' : 'od dziś' })]),
          ]),
        ]);
        card.addEventListener('click', () => openReadingModal(item, card.querySelector('.book-cover')));
        return card;
      })),
    ]));
  }

  // Stos do przeczytania: małe okładki przewijane w bok
  if (queue.length || (isOwn && !filtered)) {
    const nq = queue.length;
    sections.push(el('section', { class: 'shelf-section' }, [
      heading('Do przeczytania', nq),
      nq
        ? el('div', { class: 'shelf-stack' }, queue.map(item => {
            const book = { title: item.title, author: item.author, cover_url: item.cover_url };
            const tile = el('button', { type: 'button', class: 'shelf-stack-book', title: item.title }, [
              coverEl(book),
              el('span', { class: 'shelf-stack-title', text: item.title }),
            ]);
            tile.addEventListener('click', () => openQueueModal(item, tile.querySelector('.book-cover')));
            return tile;
          }))
        : el('p', { class: 'shelf-empty-line', text: 'Pusto.' }),
    ]));
  }

  // Przeczytane: rok po roku, siatka okładek z tytułami. Historia (past_reads) dochodzi do swojego roku
  // za wpisami z Czytanka, a książki bez roku lądują w „Dawniej” na końcu.
  const byYear = new Map();
  const add = (y, tile) => {
    if (!byYear.has(y)) byYear.set(y, []);
    byYear.get(y).push(tile);
  };
  rows.forEach(r => add(new Date(r.created_at).getFullYear(), bookTile(r)));
  const undated = [];
  past.forEach(r => (r.read_year ? add(r.read_year, pastTile(r)) : undated.push(pastTile(r))));
  [...byYear.keys()].sort((a, b) => b - a).forEach(year => {
    const tiles = byYear.get(year);
    sections.push(el('section', { class: 'shelf-section' }, [
      heading(String(year), tiles.length),
      el('div', { class: 'shelf-grid' }, tiles),
    ]));
  });
  if (undated.length) {
    sections.push(el('section', { class: 'shelf-section' }, [
      heading('Dawniej', undated.length),
      el('div', { class: 'shelf-grid' }, undated),
    ]));
  }
  if (filtered) {
    if (!sections.length) sections.push(el('div', { class: 'status-box', text: 'Nie ma tu takiej książki.' }));
  } else if (!current.length && !byYear.size && !undated.length) {
    sections.push(el('div', { class: 'status-box', text: isOwn ? 'Pusto na półce. Dodaj pierwszą przeczytaną książkę!' : 'Ta osoba nie ma jeszcze książek na półce.' }));
  }

  const shelf = document.getElementById('shelf');
  const switched = shownOwner !== userId;
  const renderId = ++shelfRenderId;
  // Przy zmianie osoby najpierw dwie pierwsze sekcje (to widać), reszta dochodzi chwilę później: setki okładek
  // naraz zacinały animację karty i wjazd półki
  if (switched && sections.length > 2) {
    shelf.replaceChildren(...sections.slice(0, 2));
    const rest = sections.slice(2);
    setTimeout(() => {
      if (renderId !== shelfRenderId) return;
      shelf.append(...rest);
      refreshIcons();
    }, 180);
  } else {
    shelf.replaceChildren(...sections);
  }
  // Przygaszenie znika od razu (bez 0,25 s przejścia): nowa półka wjeżdża własną animacją, dwie naraz zacinały
  shelf.style.transition = 'none';
  shelf.classList.remove('switching');
  void shelf.offsetWidth;
  shelf.style.transition = '';
  if (switched) {
    // Półka innej osoby wjeżdża sekcja po sekcji
    shelf.classList.remove('enter');
    void shelf.offsetWidth;
    shelf.classList.add('enter');
    shownOwner = userId;
  } else {
    shelf.classList.remove('enter');  // ta sama półka narysowana jeszcze raz nie wjeżdża od nowa
  }
  refreshIcons();
}

// Przeczytana książka w siatce: okładka, tytuł, autor
// Okładka kafelka z rokiem wydania na wierzchu, w rogu
function tileCover(row) {
  return el('span', { class: 'book-tile-cover' }, [
    coverEl(row),
    ...(row.published_year != null ? [el('span', { class: 'pub-year', text: formatBookYear(row.published_year) })] : []),
  ]);
}

function bookTile(row) {
  const tile = el('button', { type: 'button', class: 'book-tile', title: row.title || '' }, [
    tileCover(row),
    el('span', { class: 'book-tile-title', text: row.title || 'bez tytułu' }),
    ...(row.unfinished ? [el('span', { class: 'unfinished-tag', text: 'niedokończona' })] : []),
    ...(row.author ? [el('span', { class: 'book-tile-author', text: row.author })] : []),
  ]);
  tile.addEventListener('click', () => openBookModal(row, tile.querySelector('.book-cover')));
  return tile;
}

// Książka z historycznej półki: tak samo, ale otwiera własne okno (bez punktów, oceny i komentarzy)
function pastTile(row) {
  const tile = el('button', { type: 'button', class: 'book-tile', title: row.title || '' }, [
    tileCover(row),
    el('span', { class: 'book-tile-title', text: row.title || 'bez tytułu' }),
    ...(row.unfinished ? [el('span', { class: 'unfinished-tag', text: 'niedokończona' })] : []),
    ...(row.author ? [el('span', { class: 'book-tile-author', text: row.author })] : []),
  ]);
  tile.addEventListener('click', () => openPastModal(row, tile.querySelector('.book-cover')));
  return tile;
}

async function fillMissingPastInfo(userId) {
  await enrichBooks('past_reads', state.shelfPast, items => {
    if ((state.shelfUserId || viewerId()) !== userId) return;  // ktoś przełączył półkę
    items.forEach(it => applyInfo(state.shelfPast, it));
    if (currentScreen() === 'polka') renderShelf();
  });
}

// Dodawanie do historii: pusty edytor; „Zapisz i dodaj następną” otwiera kolejny z tym samym rokiem
let lastPastYear = null;
export function openPastEditor() {
  openBookEditor('past_reads', { title: '', author: null, read_year: lastPastYear, unfinished: false }, {
    create: true,
    onSaved: saved => {
      lastPastYear = saved.read_year ?? null;
      shelfSignature = null;
      loadShelf();
    },
    onNext: () => openPastEditor(),
  });
}

export function openPastModal(row, source = null) {
  openReadingId = null;
  const own = row.user_id === viewerId();
  const facts = [
    [row.read_year ? String(row.read_year) : 'dawno', 'czytana'],
    ...(row.published_year != null ? [[formatBookYear(row.published_year), 'wydana']] : []),
    ...(row.page_count ? [[String(row.page_count), 'stron']] : []),
  ];
  showSheet(bookSheet({
    book: row,
    kicker: row.unfinished ? 'Niedokończona' : 'Przeczytana',
    kickerIcon: 'history',
    facts,
    extra: [quizTile(row, 'past_reads')].filter(Boolean),
    description: row.description,
    link: row.info_url,
    actions: own
      ? [editButton('past_reads', row, {
          onSaved: () => {
            renderShelf();
            openPastModal(row);
          },
          onRemoved: () => {
            shelfSignature = null;
            loadShelf();
          },
        })]
      : wantButton(row),
  }), source);
}

// Okładki wpisów na półce, których jeszcze nie ma w bazie (patrz enrichBooks)
export async function fillMissingBookInfo(userId) {
  await enrichBooks('reads', state.shelfRows, items => {
    if ((state.shelfUserId || viewerId()) !== userId) return;  // ktoś przełączył półkę
    items.forEach(it => applyInfo(state.shelfRows, it));
    if (currentScreen() === 'polka') renderShelf();
  });
}

/* ----------------- Szczegóły książki ----------------- */
// Jedno okno dla przeczytanej, czytanej i czekającej książki: rozmyta okładka w tle, duża
// okładka, tytuł i autor szeryfowo, kafelki z liczbami, data, ocena, rozwijany opis, link
// i przyciski. Otwarte z okładki na półce: okładka przelatuje z półki na środek (shared
// element), a przy zamykaniu wraca na swoje miejsce. Na półce w tym czasie jej nie widać.

// „Edytuj książkę” w oknie: otwiera jeden wspólny ekran edycji (js/bookeditor.js) nad oknem. Okno czeka pod
// spodem ze swoim wpisem w historii. Nie zamykamy go i nie otwieramy potem na nowo: wpisu dodanego bez dotknięcia
// ekranu Chrome na Androidzie nie uznaje i drugie „Wstecz” zamykałoby całą aplikację.
function editButton(kind, row, callbacks) {
  const btn = el('button', { type: 'button', class: 'btn btn-outline btn-block' }, [icon('pencil'), el('span', { text: 'Edytuj książkę' })]);
  btn.addEventListener('click', () => {
    openBookEditor(kind, row, {
      ...callbacks,
      onRemoved: async () => {
        await closeBookModal({ animate: false });
        callbacks.onRemoved();
      },
    });
  });
  return btn;
}

// kickerIcon: ikonka w plakietce nad tytułem (np. historia dla książek z przeszłości)
function bookSheet({ book, year, kicker, kickerIcon, lead = [], facts = [], meta, extra = [], description, link, actions = [], after = [] }) {
  const backdrop = el('div', { class: 'bs-bg', 'aria-hidden': 'true' });
  if (book.cover_url) backdrop.style.setProperty('--cover', `url("${book.cover_url.replace(/"/g, '%22')}")`);
  else {
    const h = titleHue(book.title);
    backdrop.style.setProperty('--cover', `linear-gradient(160deg, hsl(${h} 55% 45%), hsl(${(h + 40) % 360} 55% 25%))`);
  }
  // Długi opis zwinięty do kilku linii, z przyciskiem „Więcej”
  let desc = [];
  if (description) {
    const text = el('p', { class: 'bs-desc', text: description });
    desc = [text];
    if (description.length > 260) {
      text.classList.add('clamped');
      const more = el('button', { type: 'button', class: 'bs-more', text: 'Więcej' });
      more.addEventListener('click', () => {
        const open = text.classList.toggle('clamped');
        more.textContent = open ? 'Więcej' : 'Mniej';
      });
      desc.push(more);
    }
  }
  // Link do bazy książek jako okrągła ikonka w lewym górnym rogu (naprzeciw zamykania)
  const source = link?.includes('google') ? 'Google Books' : 'Open Library';
  return [
    backdrop,
    ...(link
      ? [el('a', { class: 'btn btn-outline btn-icon bs-link', href: link, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Więcej w ${source}`, title: source }, [icon('external-link')])]
      : []),
    el('div', { class: 'bs-hero' }, [
      el('div', { class: 'bs-cover' }, [coverEl(book, 'large')]),
      el('span', { class: 'bs-kicker' }, [...(kickerIcon ? [icon(kickerIcon)] : []), el('span', { text: kicker })]),
      el('h2', { id: 'book-modal-title', class: 'bs-title', text: book.title || 'bez tytułu' }),
      ...(book.author || year ? [el('p', { class: 'bs-author', text: [book.author, formatBookYear(year)].filter(Boolean).join(' · ') })] : []),
    ]),
    el('div', { class: 'bs-body' }, [
      ...lead,
      ...(facts.length
        ? [el('div', { class: 'bs-facts' }, facts.map(([value, label]) => el('div', { class: 'bs-fact' }, [el('strong', { text: value }), el('span', { text: label })])))]
        : []),
      ...(meta ? [el('p', { class: 'bs-meta' }, [icon('calendar'), el('span', { text: meta })])] : []),
      ...extra,
      ...desc,
      ...(actions.length ? [el('div', { class: 'bs-actions' }, actions)] : []),
      ...after,
    ]),
  ];
}

const calmMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let sheetSource = null;   // okładka na półce, z której przyleciała okładka okna
let sheetClosing = null;  // trwające zamykanie (obietnica)

// Kopia okładki leci nad oknem między okładką na półce (small) a tą w oknie (large).
// Kopia ma rozmiar dużej okładki i jest zmniejszana, więc w locie się nie rozmywa.
// way: 'in' = z półki do okna, 'out' = z okna z powrotem na półkę; smallEl: okładka na półce.
// Cień kopii przechodzi w locie od cienia okładki na półce do cienia w oknie (przeliczony przez
// skalę, bo kopia jest zmniejszana), więc przy lądowaniu nie zmienia się skokowo.
// reveal: prawdziwa okładka w miejscu lądowania. Odsłaniamy ją jeszcze pod kopią, kopia w tej
// samej chwili gubi cień (inaczej przez moment byłyby dwa), a znika dopiero po dwóch klatkach:
// przeglądarka zdąży narysować okładkę, więc nic nie mignie.
// Okładki mają transition: all, przez co chowanie i odsłanianie (visibility) oraz zdjęcie cienia
// działały z opóźnieniem: przy lądowaniu przez klatkę nie było ani cienia kopii, ani prawdziwej
// okładki. Dlatego przełączamy je zawsze bez przejścia.
function setShown(node, shown) {
  node.style.transition = 'none';
  node.style.visibility = shown ? '' : 'hidden';
}

function flyCover(small, large, cover, way, reveal, smallEl) {
  const ghost = cover.cloneNode(true);
  ghost.classList.add('bs-ghost');
  ghost.style.transition = 'none';
  ghost.style.visibility = 'visible';
  Object.assign(ghost.style, { left: `${large.left}px`, top: `${large.top}px`, width: `${large.width}px`, height: `${large.height}px` });
  document.body.appendChild(ghost);
  const kx = small.width / large.width;
  const ky = small.height / large.height;
  const bigShadow = getComputedStyle(cover).boxShadow;
  const smallShadow = smallEl ? getComputedStyle(smallEl).boxShadow.replace(/(-?\d*\.?\d+)px/g, (_, n) => `${(Number(n) / ((kx + ky) / 2)).toFixed(2)}px`) : bigShadow;
  const shrunk = { transform: `translate(${small.left - large.left}px, ${small.top - large.top}px) scale(${kx}, ${ky})`, boxShadow: smallShadow };
  const grown = { transform: 'none', boxShadow: bigShadow };
  const frames = way === 'in' ? [shrunk, grown] : [grown, shrunk];
  const anim = ghost.animate(frames, { duration: way === 'in' ? 420 : 320, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'forwards' });
  // Bezpiecznik: gdyby animacja stanęła (np. karta w tle), okładka i tak wraca na miejsce
  const timeout = new Promise(resolve => setTimeout(resolve, way === 'in' ? 700 : 550));
  const twoFrames = () => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
    setTimeout(resolve, 120);  // karta w tle nie ma klatek
  });
  return Promise.race([anim.finished.catch(() => {}), timeout])
    .then(() => {
      // Kopia zostaje w miejscu lądowania (styl z ostatniej klatki), ale już bez cienia
      try {
        anim.commitStyles();
        anim.cancel();
      } catch {}
      ghost.style.boxShadow = 'none';
      if (reveal) setShown(reveal, true);
      return twoFrames();
    })
    .then(() => {
      ghost.remove();
      if (reveal) reveal.style.transition = '';
    });
}

// Okno otwiera się na środku ekranu, ale potem jego góra stoi w miejscu: gdy doczytają się komentarze albo rozwinie
// się opis, okno rośnie tylko w dół. Bez tego uciekało w górę w trakcie lotu okładki i okładka przeskakiwała.
function pinSheet(modal) {
  modal.style.removeProperty('--pin');
  const room = parseFloat(getComputedStyle(modal).paddingTop);
  const top = modal.querySelector('.book-modal-content').offsetTop - room;
  modal.style.setProperty('--pin', `${Math.max(0, top)}px`);
}

// Obrót telefonu: okno znowu na środek
let sheetWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === sheetWidth) return;
  sheetWidth = window.innerWidth;
  const modal = document.getElementById('book-modal');
  if (!modal.hidden) pinSheet(modal);
});

function showSheet(children, source) {
  const modal = document.getElementById('book-modal');
  const wasOpen = !modal.hidden;
  const from = !wasOpen && source?.isConnected && !calmMotion() ? source.getBoundingClientRect() : null;
  const flying = !!from?.width;
  // Przy przelocie okno tylko się rozjaśnia (bez przesuwania i skalowania): okładka w oknie stoi
  // od początku w swoim miejscu, więc kopia ląduje dokładnie na niej, bez przeskoku na końcu
  modal.classList.toggle('flying', flying);
  document.getElementById('book-modal-body').replaceChildren(...children);
  const target = modal.querySelector('.bs-cover .book-cover');
  if (flying && target) setShown(target, false);
  showBookModal();
  refreshIcons();
  if (!wasOpen) pinSheet(modal);
  if (!flying || !target) return;
  sheetSource = source;
  flyCover(from, target.getBoundingClientRect(), target, 'in', target, source);
  // Okładkę na półce chowamy klatkę później, gdy kopia już jest narysowana (bez mrugnięcia na starcie)
  requestAnimationFrame(() => { if (sheetSource === source) setShown(source, false); });
}

// Wyjście: okładka wraca na półkę (jeśli jej miejsce jest widoczne), okno gaśnie.
// swipe: okno przesunięte palcem (js/swipedown.js) nie gaśnie, tylko zjeżdża dalej w dół z tą samą prędkością
function animateClose(animate, swipe = null) {
  const modal = document.getElementById('book-modal');
  const sheet = modal.querySelector('.book-modal-content');
  const source = sheetSource;
  sheetSource = null;
  const target = modal.querySelector('.bs-cover .book-cover');
  const back = animate && !calmMotion() && source?.isConnected && target ? source.getBoundingClientRect() : null;
  const finish = () => {
    modal.hidden = true;
    modal.classList.remove('closing', 'swiping', 'swiped');
    modal.removeAttribute('style');
    sheet.removeAttribute('style');
    if (source) {
      setShown(source, true);
      requestAnimationFrame(() => { source.style.transition = ''; });
    }
  };
  if (!animate || calmMotion()) {
    finish();
    return Promise.resolve();
  }
  let duration = 240;
  const coverRect = target?.getBoundingClientRect();
  if (swipe) {
    const rest = window.innerHeight - sheet.getBoundingClientRect().top + 20;
    duration = Math.round(Math.min(380, Math.max(200, rest / Math.max(swipe.speed, 1.6))));
    modal.classList.add('swiped');
    sheet.style.transition = `transform ${duration}ms cubic-bezier(0.3, 0.6, 0.5, 1)`;
    sheet.style.transform = `translateY(${swipe.y + rest}px)`;
    modal.style.transition = `background-color ${duration}ms ease`;
    modal.style.setProperty('--seen', '0');
  }
  modal.classList.add('closing');
  const waits = [new Promise(resolve => setTimeout(resolve, duration))];
  if (back?.width && back.bottom > 0 && back.top < window.innerHeight) {
    setShown(target, false);
    waits.push(flyCover(back, coverRect, target, 'out', source, source));
  }
  return Promise.all(waits).then(finish);
}

// Okno ma własny wpis w historii, więc „Wstecz” zamyka tylko okno i zostaje na tej samej stronie.
// Zwraca obietnicę, która kończy się po zamknięciu (cofnięcie historii jest asynchroniczne),
// żeby kolejna nawigacja nie została przez nie cofnięta.
export function closeBookModal({ animate = true, swipe = null } = {}) {
  const modal = document.getElementById('book-modal');
  if (modal.hidden) return sheetClosing || Promise.resolve();
  openReadingId = null;
  const leaving = history.state?.bookModal
    ? new Promise(resolve => {
        window.addEventListener('popstate', resolve, { once: true });
        history.back();
      })
    : Promise.resolve();
  sheetClosing = Promise.all([animateClose(animate, swipe), leaving]).then(() => { sheetClosing = null; });
  return sheetClosing;
}

function showBookModal() {
  const modal = document.getElementById('book-modal');
  if (modal.hidden) history.pushState({ bookModal: true }, '');
  modal.classList.remove('closing');
  modal.hidden = false;
}

// „Wstecz” w telefonie: okno zamyka się z animacją (gdy zamykamy sami, okno jest już w trakcie)
window.addEventListener('popstate', () => {
  const modal = document.getElementById('book-modal');
  if (history.state?.bookModal || history.state?.bookEditor) return;  // wróciliśmy do okna z edycji nad nim albo do samej edycji
  if (!modal.hidden && !modal.classList.contains('closing')) {
    openReadingId = null;
    animateClose(true);
  }
});

// Okno książki przewinięte do komentarzy (karta „Nowe komentarze” na Starcie i powiadomienie)
export function openComments(row, source = null) {
  openBookModal(row, source);
  setTimeout(() => {
    document.querySelector('#book-modal:not([hidden]) .bs-comments')?.scrollIntoView({ block: 'end', behavior: calmMotion() ? 'auto' : 'smooth' });
  }, 700);
}

// Powiadomienie o komentarzu (./?ksiazka=ID): półka właściciela książki, a na niej okno z komentarzami
export async function openLinkedBook(id) {
  const { data: row, error } = await supabaseClient.from('reads').select(READ_FIELDS).eq('id', id).maybeSingle();
  if (row) state.shelfUserId = row.user_id === viewerId() ? null : row.user_id;
  if (currentScreen() === 'polka') loadShelf();
  else goTo('polka');
  if (row) setTimeout(() => openComments(row), 0);
  else showToast(error ? 'Nie udało się otworzyć książki. ' + friendlyError(error) : 'Tej książki już nie ma.');
}

export function openBookModal(row, source = null) {
  openReadingId = null;
  const own = row.user_id === viewerId();
  const finished = new Date(row.created_at);
  const started = row.started_at ? new Date(row.started_at) : null;
  const days = started ? Math.max(1, Math.round((finished - started) / 86400000)) : null;
  const meta = started
    ? `${formatDay(started)} – ${formatDay(finished)} ${finished.getFullYear()}`
    : `Skończona ${formatDay(finished)} ${finished.getFullYear()}`;
  const mult = Number(row.multiplier);

  // Ocena zaraz pod tytułem: własna książka = dwa duże przyciski (zapis od razu), cudza = sama ocena
  const rating = ratingControl(row, own, () => {
    renderShelf();
    openBookModal(row);
  }, { big: true });
  const lead = rating ? [el('div', { class: 'bs-rate' }, [...(own ? [el('span', { class: 'bs-rate-label', text: 'Jak ci się podobała?' })] : []), rating])] : [];

  showSheet(bookSheet({
    book: row,
    year: row.published_year,
    kicker: row.unfinished ? 'Niedokończona' : 'Przeczytana',
    facts: [
      [String(row.pages), 'stron'],
      [String(bookPoints(row)), 'punktów'],
      ...(mult !== 1 ? [[`×${formatMultiplier(mult).replace('.', ',')}`, 'mnożnik']] : []),
      ...(days ? [[String(days), plural(days, 'dzień', 'dni', 'dni')]] : []),
    ].slice(0, 3),
    meta,
    lead,
    extra: [quizTile(row)].filter(Boolean),
    description: row.description,
    link: row.info_url,
    actions: own
      ? [editButton('reads', row, {
          onSaved: () => {
            renderShelf();
            openBookModal(row);
          },
          onRemoved: () => {
            shelfSignature = null;
            loadShelf();
          },
        })]
      : wantButton(row),
    after: [commentsSection(row)],
  }), source);
}

// Okładkę z Google/Open Library kopiujemy do naszego bucketa (funkcja cover-copy), żeby ładowała się
// szybko i nie znikała razem ze źródłem. Gdy kopiowanie się nie uda, zostaje link zewnętrzny.
async function ownCover(url) {
  if (!url) return null;
  try {
    const { data, error } = await supabaseClient.functions.invoke('cover-copy', { body: { url } });
    if (error) throw error;
    return data?.url || url;
  } catch (err) {
    console.error('Cover copy failed:', err);
    return url;
  }
}

// Wysyła skadrowane zdjęcie do własnego folderu w buckecie „covers” i zwraca jego publiczny adres
async function uploadCoverPhoto(blob) {
  const path = `${state.currentUser.id}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabaseClient.storage.from('covers').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error;
  return supabaseClient.storage.from('covers').getPublicUrl(path).data.publicUrl;
}

// Baza przyjmuje tylko linki do Google Books i Open Library; Google podaje czasem link do Google Play
// (z id książki), więc zamieniamy go na stronę w Google Books, a inne linki pomijamy
function safeInfoUrl(url) {
  if (!url) return null;
  if (/^https:\/\/(books\.google\.[a-z.]+|openlibrary\.org)\//.test(url)) return url;
  const id = url.match(/^https:\/\/play\.google\.com\/.*[?&]id=([^&]+)/)?.[1];
  return id ? `https://books.google.com/books?id=${id}` : null;
}

// save(row, info) dostaje wybór (okładka i informacje z bazy książek); zapisuje go edytor książki
export function renderCoverPicker(container, row, query, save) {
  const input = el('input', { type: 'search', class: 'plain-input', 'aria-label': 'Szukaj książki', placeholder: 'Tytuł, autor…' });
  input.value = query;
  const searchBtn = el('button', { type: 'submit', class: 'btn btn-primary' }, [el('span', { text: 'Szukaj' })]);
  const form = el('form', { class: 'cover-search' }, [input, searchBtn]);
  const results = el('div', { class: 'cover-results' }, [el('div', { class: 'status-box', text: 'Szukam…' })]);

  // Własne zdjęcie okładki: z aparatu (capture) albo z galerii. Oba kończą się kadrowaniem.
  const makePhotoSource = (iconName, label, capture) => {
    const attrs = { type: 'file', accept: 'image/*', hidden: '' };
    if (capture) attrs.capture = 'environment';
    const fileInput = el('input', attrs);
    const btn = el('button', { type: 'button', class: 'btn btn-outline cover-photo-btn' }, [icon(iconName), el('span', { text: label })]);
    btn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0];
      fileInput.value = '';
      if (file) await handlePhoto(file);
    });
    return [btn, fileInput];
  };

  const photoButtons = [];
  const handlePhoto = async file => {
    photoButtons.forEach(b => { b.disabled = true; });
    try {
      const blob = await cropImage(file);
      if (!blob) return;  // anulowano kadrowanie
      results.replaceChildren(el('div', { class: 'status-box', text: 'Wysyłam zdjęcie…' }));
      const url = await uploadCoverPhoto(blob);
      // Tekstowe informacje (autor, rok, opis) zostają, zmienia się tylko okładka
      await save(row, {
        cover_url: url, author: row.author ?? null, published_year: row.published_year ?? null,
        page_count: row.page_count ?? null,
        info_url: row.info_url ?? null, description: row.description ?? null,
      });
    } catch (err) {
      console.error('Cover upload failed:', err);
      showToast('Nie udało się dodać zdjęcia: ' + friendlyError(err));
      run(input.value.trim() || row.title || '');
    } finally {
      photoButtons.forEach(b => { b.disabled = false; });
    }
  };

  const [cameraBtn, cameraInput] = makePhotoSource('camera', 'Zrób zdjęcie', true);
  const [galleryBtn, galleryInput] = makePhotoSource('image', 'Wybierz z galerii', false);
  photoButtons.push(cameraBtn, galleryBtn);
  const photoRow = el('div', { class: 'cover-photo-row' }, [cameraBtn, galleryBtn, cameraInput, galleryInput]);

  container.replaceChildren(form, photoRow, results);
  refreshIcons();

  const run = async q => {
    results.replaceChildren(el('div', { class: 'status-box', text: 'Szukam…' }));
    const { results: found } = await lookupBook(q, 8);
    const options = found.map(r => {
      const btn = el('button', { type: 'button', class: 'cover-option' }, [
        coverEl({ title: r.title, author: r.author, cover_url: r.cover }),
        el('span', { class: 'book-tile-title', text: r.title }),
        el('span', { class: 'book-tile-author', text: [r.author, formatBookYear(r.year)].filter(Boolean).join(' · ') }),
      ]);
      btn.addEventListener('click', async () => {
        results.replaceChildren(el('div', { class: 'status-box', text: 'Zapisuję okładkę…' }));
        save(row, {
          cover_url: await ownCover(r.cover), author: r.author?.slice(0, 200) || null, published_year: r.year, page_count: r.pages ?? null,
          info_url: safeInfoUrl(r.infoUrl), description: r.description,
        });
      });
      return btn;
    });
    const none = el('button', { type: 'button', class: 'cover-option' }, [
      coverEl({ title: row.title }),
      el('span', { class: 'book-tile-title', text: 'Bez okładki' }),
    ]);
    none.addEventListener('click', () => save(row, { cover_url: null, author: null, published_year: null, page_count: null, info_url: null, description: null }));
    results.replaceChildren(...(options.length ? options : [el('div', { class: 'status-box', text: 'Nic nie znaleziono. Spróbuj inaczej, np. z autorem.' })]), none);
  };

  form.addEventListener('submit', e => {
    e.preventDefault();
    run(input.value.trim() || row.title || '');
  });
  run(query);
}

// Po wylogowaniu: następne konto na tym urządzeniu nie dostaje cudzych okładek ani wyników
export function resetShelfCaches() {
  shelfSignature = null;
  loadedOwner = null;
  shownOwner = null;
  lookupCache.clear();
  enrichInFlight.clear();
  shelfCache.clear();
  resetQuizzes();
  resetShelfSearch();
  shelfSeq++;
}
