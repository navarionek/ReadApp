import { paletteOf } from '../js/wrapped/palette.js';

/* ----------------- Zaproszenie do Czytanka (/zaproszenie/#token) ----------------- */
// Książka z imieniem na okładce: po stuknięciu otwiera się, kartki lecą, a kamera wpada w ostatnią stronę,
// która jest już tłem zaproszenia. Dane (imię, kto zaprasza, sumy ekipy) daje funkcja get_invite w bazie.
// Kolor wychodzi z imienia, więc każda osoba dostaje inne zaproszenie.
const COLORS = ['#eb6834', '#2a78d6', '#eda100', '#e87ba4', '#1baf7a', '#6250d6', '#e34948'];
const BOOK_PAGES = 300;  // przyjęta grubość książki na suwaku
const SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js';

const $ = id => document.getElementById(id);
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const pl = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);
const num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
const dec = n => String(Number(n)).replace('.', ',');
const hash = text => [...text].reduce((a, c) => Math.imul(a ^ c.codePointAt(0), 16777619) >>> 0, 2166136261);

// Tekst zawsze jako węzeł tekstowy (imię i nazwy pochodzą od ludzi)
function h(tag, cls, ...children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.append(...children);
  return node;
}

/* ----- Litery dopasowane szerokością do linii ----- */
// max = największe pismo jako ułamek szerokości linii; maxVh = jako ułamek wysokości ekranu
function fit(text, { max = 0.3, maxVh = 0.3 } = {}) {
  const node = h('span', 'fit', h('span', '', text));
  Object.assign(node.dataset, { max, maxVh });
  return node;
}

function fitAll(root = document) {
  root.querySelectorAll('.fit').forEach(node => {
    const line = node.firstChild;
    const target = node.clientWidth;
    if (!target) return;
    node.classList.add('measuring');
    let size = Math.min(target * node.dataset.max, window.innerHeight * node.dataset.maxVh);
    // Im węższe litery, tym cieńsze, bo inaczej zlewają się w plamę
    const widthAt = pct => {
      node.style.setProperty('--wdth', `${pct}%`);
      node.style.setProperty('--wght', String(Math.round(720 + 180 * Math.min(1, (pct - 50) / 45))));
      return line.offsetWidth;
    };
    node.style.fontSize = `${size}px`;
    const narrow = widthAt(50);
    if (narrow > target) {
      size *= (target / narrow) * 0.99;
      node.style.fontSize = `${size}px`;
    } else if (widthAt(150) > target) {
      let lo = 50;
      let hi = 150;
      for (let i = 0; i < 7; i++) {
        const mid = (lo + hi) / 2;
        if (widthAt(mid) <= target) lo = mid; else hi = mid;
      }
      widthAt(lo);
    }
    void node.offsetWidth;  // szerokość ustalona, zanim wrócą animacje
    node.classList.remove('measuring');
  });
}

/* ----- Dane ----- */
// js/supabase.js tworzy klienta od razu po wczytaniu, więc najpierw musi być biblioteka
let clientPromise;
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = h('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = () => { script.remove(); reject(new Error('script')); };
    document.head.append(script);
  });
}
function client() {
  clientPromise ??= loadScript(SUPABASE_CDN)
    .then(() => import('../js/supabase.js'))
    .then(m => m.supabaseClient)
    .catch(err => { clientPromise = undefined; throw err; });
  return clientPromise;
}

const loggedIn = () => {
  try {
    return Object.keys(localStorage).some(k => k.startsWith('sb-') && k.endsWith('-auth-token'));
  } catch {
    return false;
  }
};

/* ----- Logowanie ----- */
// Google nie wpuszcza przez przeglądarki wbudowane w komunikatory, a tam najczęściej otworzy się ten link
const inApp = /FBAN|FBAV|FB_IAB|Messenger|Instagram|TikTok|Snapchat|; wv\)/i.test(navigator.userAgent);

async function login(button, message) {
  button.disabled = true;
  message.hidden = true;
  try {
    const supabase = await client();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      // Wybór konta za każdym razem, bo wpuszczamy tylko jeden adres
      options: { redirectTo: new URL('../', window.location.href.split('#')[0]).href, queryParams: { prompt: 'select_account' } },
    });
    if (error) throw error;
  } catch {
    message.textContent = 'Nie udało się połączyć z Google. Sprawdź internet i spróbuj ponownie.';
    message.hidden = false;
    button.disabled = false;
  }
}

const GOOGLE_G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.700 1.200 9.200 3.600l6.900-6.900C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M47 24.600c0-1.600-.2-3.100-.4-4.600H24v9h12.900c-.6 3-2.200 5.500-4.800 7.200l7.700 6C44.400 38 47 31.800 47 24.600z"/><path fill="#FBBC05" d="M10.500 28.600A14.500 14.500 0 0 1 9.800 24c0-1.600.3-3.200.8-4.600l-8-6.200A24 24 0 0 0 0 24c0 3.900.9 7.500 2.600 10.800l7.900-6.200z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-7.900 6.200C6.500 42.600 14.600 48 24 48z"/></svg>';

function renderCta(box, invite) {
  if (loggedIn()) {
    const enter = h('a', 'login', 'Wejdź do Czytanka');
    enter.href = '../';
    box.replaceChildren(enter);
    return;
  }
  const message = h('p', 'cta-error');
  message.hidden = true;
  message.setAttribute('role', 'alert');
  if (inApp) {
    const copy = h('button', 'login', 'Kopiuj link');
    copy.type = 'button';
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        copy.textContent = 'Skopiowano';
      } catch {
        message.textContent = 'Nie udało się skopiować. Otwórz menu tej przeglądarki i wybierz „Otwórz w przeglądarce”.';
        message.hidden = false;
      }
    });
    box.replaceChildren(copy, h('p', 'hint', 'Logowanie Google nie działa wewnątrz komunikatora. Otwórz ten link w Chrome albo Safari.'), message);
    return;
  }
  const mark = h('span', 'g-mark');
  mark.innerHTML = GOOGLE_G;  // stały rysunek z kodu
  const button = h('button', 'login', mark, 'Zaloguj się przez Google');
  button.type = 'button';
  button.addEventListener('click', () => login(button, message));
  box.replaceChildren(button, h('p', 'hint', 'Wybierz konto ', h('strong', '', invite.email)), message);
}

/* ----- Treść ----- */
function setTheme(node, theme) {
  Object.entries(theme).forEach(([k, v]) => node.style.setProperty(`--${k}`, v));
}

function band(theme, title, text) {
  const node = h('section', 'band', h('h2', '', fit(title, { max: 0.22, maxVh: 0.34 })), h('p', 'lead', text));
  setTheme(node, theme);
  return node;
}

function renderPlan(invite, palette) {
  const now = new Date();
  const start = new Date(invite.year, 0, 1);
  const end = new Date(invite.year + 1, 0, 1);
  // W trakcie roku liczymy od dziś, bo tyle dni naprawdę zostało
  const days = Math.max(1, Math.round((end - Math.max(start, now)) / 86400000));
  const pace = $('pace');
  const most = Math.max(1, Math.floor((Number(pace.max) * days) / BOOK_PAGES));
  const narrow = window.matchMedia('(max-width: 640px)').matches;
  const perRow = Math.max(8, Math.ceil(most / (narrow ? 4 : 2)));

  const spines = Array.from({ length: most }, (_, i) => {
    const seed = hash(`${invite.name}${i}`);
    const [bg, mark] = palette.covers[seed % palette.covers.length];
    const spine = h('span', 'spine');
    spine.style.cssText = `--s:${bg};--m:${mark};--h:${62 + ((seed >>> 5) % 38)}%;--w:${8 + ((seed >>> 11) % 7)};--d:${(i % perRow) * 9}ms`;
    return spine;
  });
  const rows = [];
  for (let i = 0; i < most; i += perRow) {
    const row = h('div', 'shelf-row', ...spines.slice(i, i + perRow));
    rows.push(row);
  }
  // Niepełna ostatnia półka: puste miejsce zamiast rozciągniętych grzbietów
  const missing = rows.length * perRow - most;
  if (missing > 0) {
    const gap = h('span', 'shelf-gap');
    gap.style.flexGrow = missing * 11;
    rows.at(-1).append(gap);
  }
  $('shelf').replaceChildren(...rows);

  const title = fit('', { max: 0.24, maxVh: 0.24 });
  $('plan-title').replaceChildren(title);
  let shown = false;
  const update = () => {
    const perDay = Number(pace.value);
    const pages = perDay * days;
    const books = Math.floor(pages / BOOK_PAGES);
    $('pace-out').textContent = `${perDay} ${pl(perDay, 'strona', 'strony', 'stron')} dziennie`;
    title.firstChild.textContent = `${books} ${pl(books, 'książka', 'książki', 'książek')}`;
    fitAll($('plan-title'));
    pace.style.setProperty('--fill', `${((perDay - pace.min) / (pace.max - pace.min)) * 100}%`);
    spines.forEach((s, i) => s.classList.toggle('on', shown && i < books));
    $('plan-note').textContent = `Tyle wyjdzie do sylwestra ${invite.year}, przy ${BOOK_PAGES} stronach na książkę. To ${num(pages)} ${pl(pages, 'punkt', 'punkty', 'punktów')} w rankingu.`;
  };
  pace.addEventListener('input', update);
  update();
  return () => { shown = true; update(); };
}

function render(invite) {
  const palette = paletteOf(COLORS[hash(invite.name.toLowerCase()) % COLORS.length]);
  const t = palette.themes;
  const root = document.documentElement;
  setTheme(root, t.main);
  root.style.setProperty('--desk', palette.colors.light);
  root.style.setProperty('--deep', palette.colors.deep);
  document.querySelector('meta[name="theme-color"]').content = palette.colors.light;
  document.querySelectorAll('[data-theme]').forEach(node => setTheme(node, t[node.dataset.theme]));

  const from = (invite.from || '').split(' ')[0];
  document.title = `${invite.name}: zaproszenie do Czytanka`;
  $('stage-from').textContent = from ? `${from} ma dla Ciebie książkę` : 'Ktoś ma dla Ciebie książkę';
  // Na okładce każde słowo w osobnej linii
  $('cover-name').replaceChildren(...invite.name.split(/\s+/).slice(0, 3).map(w => fit(w, { max: 0.5, maxVh: 1 })));
  $('cover-year').replaceChildren(fit(String(invite.year), { max: 0.5, maxVh: 1 }));
  $('book').setAttribute('aria-label', `Otwórz zaproszenie: ${invite.name}`);

  $('hero-title').replaceChildren(
    fit(invite.name, { max: 0.42, maxVh: 0.24 }), ' ',
    fit('czyta', { max: 0.34, maxVh: 0.2 }), ' ',
    fit(`w ${invite.year}`, { max: 0.34, maxVh: 0.2 }),
  );
  $('hero-lead').textContent = `${from ? `${from} zaprasza Cię do Czytanka` : 'To zaproszenie do Czytanka'}, prywatnej ligi czytania dla znajomych. Czytasz, co chcesz, a każda strona daje punkty.`;
  const showShelf = renderPlan(invite, palette);

  const bands = [band(t.ink, 'strona = punkt', 'Kończysz książkę, wpisujesz tytuł i dostajesz tyle punktów, ile miała stron.')];
  const multipliers = (invite.multipliers || []).filter(m => Number(m.value) !== 1);
  const best = multipliers.reduce((a, m) => (!a || Number(m.value) > Number(a.value) ? m : a), null);
  if (best && Number(best.value) > 1) {
    bands.push(band(t.light, `${best.label} ×${dec(best.value)}`, `Niektóre książki liczą się inaczej. Teraz: ${multipliers.map(m => `${m.label} ×${dec(m.value)}`).join(', ')}.`));
  }
  bands.push(band(t.deep, 'kto prowadzi?', 'Ranking zmienia się z każdą dodaną książką. Widać, co czytają inni i ile brakuje Ci do wyprzedzenia.'));
  if (invite.books > 0 && invite.people > 1) {
    bands.push(band(t.pale, `${num(invite.pages)} stron`, `Tyle ekipa przeczytała w ${invite.year - 1}: ${num(invite.books)} ${pl(invite.books, 'książka', 'książki', 'książek')}, ${invite.people} ${pl(invite.people, 'osoba', 'osoby', 'osób')}. Teraz dochodzisz Ty.`));
  }
  $('bands').replaceChildren(...bands);
  $('finale-title').replaceChildren(
    fit('pierwsza strona', { max: 0.3, maxVh: 0.24 }), ' ',
    fit('jest Twoja', { max: 0.3, maxVh: 0.24 }),
  );
  document.querySelectorAll('.cta').forEach(box => renderCta(box, invite));
  return showShelf;
}

/* ----- Książka ----- */
function tiltBook() {
  if (calm) return;
  window.addEventListener('pointermove', e => {
    const book = $('book');
    if (!book) return;
    book.style.setProperty('--ry', `${-24 + (e.clientX / window.innerWidth - 0.5) * 26}deg`);
    book.style.setProperty('--rx', `${8 - (e.clientY / window.innerHeight - 0.5) * 16}deg`);
  });
}

async function openBook() {
  const stage = $('stage');
  const book = $('book');
  if (!calm && book.animate) {
    stage.classList.add('opening');
    const w = book.offsetWidth;
    const height = book.offsetHeight;
    const zoom = Math.max(window.innerWidth / w, window.innerHeight / height) * 1.25;
    const keep = { fill: 'forwards' };
    const turn = (node, delay, duration, angle) => node.animate(
      [{ transform: getComputedStyle(node).transform }, { transform: `rotateY(${angle}deg)` }],
      { ...keep, delay, duration, easing: 'cubic-bezier(.45,.05,.25,1)' },
    );
    // Okładka przechodzi na lewo, więc książka odsuwa się w prawo, żeby rozkładówka była na środku
    const side = Math.min(w / 2, Math.max(0, (window.innerWidth - w) / 2 + w * 0.15));
    const from = getComputedStyle(book).transform;
    book.animate([
      { transform: from, easing: 'cubic-bezier(.3,0,.2,1)' },
      { transform: `translate3d(${side}px,0,0) rotateX(4deg) rotateY(-6deg) scale(1,1)`, offset: 0.52, easing: 'cubic-bezier(.7,0,.25,1)' },
      { transform: `translate3d(0,0,0) rotateX(0deg) rotateY(0deg) scale(${zoom},${zoom})` },
    ], { ...keep, duration: 2300 });
    turn(book.querySelector('.b-cover'), 150, 950, -180);
    // Między leżącymi kartkami prześwituje szczelina; pod nimi wyklejka robi się więc papierowa
    book.querySelector('.b-inner').animate({ backgroundColor: ['#fff6e4', '#fff6e4'] }, { ...keep, delay: 1150, duration: 1 });
    const leaves = [...book.querySelectorAll('.b-leaf')].reverse();  // od wierzchu
    const turns = leaves.map((leaf, i) => turn(leaf, 480 + i * 130, 700, -176 + i));
    await Promise.all([...turns.map(a => a.finished), new Promise(r => setTimeout(r, 2260))]);
  }
}

async function start(invite) {
  const showShelf = render(invite);
  // Dopasowanie liter dopiero na właściwym foncie
  const ready = Promise.all(['900 40px Anybody', '500 18px "Instrument Sans"'].map(f => document.fonts.load(f, 'Ażół2')));
  await Promise.race([ready, new Promise(r => setTimeout(r, 3000))]).catch(() => {});
  fitAll($('stage'));
  document.body.classList.remove('loading');
  tiltBook();

  let width = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === width) return;  // telefon chowa pasek adresu: litery zostają
    width = window.innerWidth;
    fitAll();
  });
  document.fonts.addEventListener?.('loadingdone', () => fitAll());

  $('book').addEventListener('click', async () => {
    await openBook();
    const main = $('invite');
    main.hidden = false;
    $('stage').remove();
    document.body.classList.add('open');
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    fitAll(main);
    window.scrollTo(0, 0);
    $('hero-title').tabIndex = -1;
    $('hero-title').focus({ preventScroll: true });
    // Litery rozciągają się, gdy linia wchodzi na ekran; półka zapełnia się, gdy ją widać
    const watcher = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('seen');
      if (entry.target.id === 'shelf') showShelf();
      watcher.unobserve(entry.target);
    }), { threshold: 0.25 });
    main.querySelectorAll('section, #shelf').forEach(node => watcher.observe(node));
  }, { once: true });
}

function problem(title, text, retry = false) {
  document.body.classList.remove('loading');
  $('stage').hidden = true;
  $('problem-title').textContent = title;
  $('problem-text').textContent = text;
  $('problem-retry').hidden = !retry;
  $('problem').hidden = false;
}

async function load() {
  const token = window.location.hash.slice(1).trim().toLowerCase();
  const gone = () => problem('Ten link nie działa', 'Mógł się uciąć przy kopiowaniu albo ktoś go wycofał. Poproś o nowy osobę, od której go masz.');
  if (!/^[a-f0-9]{20}$/.test(token)) return gone();
  let invite;
  try {
    const supabase = await client();
    const { data, error } = await supabase.rpc('get_invite', { p_token: token });
    if (error) throw error;
    invite = data;
  } catch {
    return problem('Nie udało się otworzyć', 'Sprawdź internet i spróbuj jeszcze raz.', true);
  }
  return invite ? start(invite) : gone();
}

$('problem-retry').addEventListener('click', () => window.location.reload());
window.addEventListener('hashchange', () => window.location.reload());  // inny link wklejony w tej samej karcie
load();
