import { fit, fitAll, h, nameColor, PERSON_COLORS } from '../js/cover.js';
import { calm, Fx } from './fx.js';
import { RULES, renderOath } from './oath.js';
import { paletteOf } from '../js/wrapped/palette.js';

/* ----------------- Zaproszenie do Czytanka (/zaproszenie/#token) ----------------- */
// Książka z imieniem na okładce: po stuknięciu otwiera się, kartki lecą, a kamera wpada w ostatnią stronę,
// która jest już tłem zaproszenia. Dane (imię, kto zaprasza, sumy ekipy) daje funkcja get_invite w bazie.
// Kolor wychodzi z imienia, więc każda osoba dostaje inne zaproszenie.
const SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js';

// ?podglad: admin widzi stronę tak jak nowa osoba (także zalogowany), a przycisk prowadzi do podglądu powitania.
// Bez tokenu w adresie pokazuje przykładowe dane (liczby prawdziwe, z 2026 roku).
const preview = new URLSearchParams(window.location.search).has('podglad');
const SAMPLE = {
  name: 'Ania', year: new Date().getFullYear(), from: 'fifi', email: 'a•••a@gmail.com', books: 36, pages: 12896, people: 3,
  stake: 200, players: 3, accepted: false, sworn: false,
  colors: ['#3bfa6e', '#ca0651', '#6d50d6'],
  multipliers: [{ label: 'Angielski', value: 1.2 }, { label: 'Naukowa', value: 1.2 }, { label: 'Obrazkowa', value: 0.5 }],
};

const $ = id => document.getElementById(id);
const pl = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);
const TAU = Math.PI * 2;
const GOLD = '#ffc93c';
const num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
const dec = n => String(Number(n)).replace('.', ',');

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

/* ----- Bramki przed logowaniem: zgoda na stawkę, potem przysięga ----- */
const needsConsent = invite => invite.stake > 0 && !invite.accepted;
const isGuest = () => preview || !loggedIn();
function renderAllCta(invite) {
  const guest = isGuest();
  // Podpisana przysięga zostaje na ekranie; kto wraca z podpisem za sobą, już jej nie widzi
  if (!invite.sworn) $('oath').hidden = !guest || needsConsent(invite);
  $('finale').hidden = guest && (needsConsent(invite) || !invite.sworn);
  document.querySelectorAll('.cta').forEach(box => renderCta(box, invite));
}
function scrollHint() {
  const arrow = h('span', 'down-arrow', '↓');
  arrow.setAttribute('aria-hidden', 'true');
  return h('p', 'down', 'Przewiń w dół ', arrow);
}

// Przejście do ekranu, który właśnie się odsłonił
function goTo(section) {
  section.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
  section.querySelector('.login')?.focus({ preventScroll: true });
}

const LATE = 15000;  // dłużej na pióro i krew nie czekamy

async function setUpOath(invite) {
  const section = $('oath');
  const save = async () => {
    if (preview) return;
    const supabase = await client();
    const { data, error } = await supabase.rpc('sign_invite_oath', { p_token: window.location.hash.slice(1).trim().toLowerCase() });
    if (error) throw error;
    if (data) return;
    window.location.reload();  // link wycofany w międzyczasie: strona sama to powie
    await new Promise(() => {});
  };

  // Bez WebGL2, przy ograniczonym ruchu albo gdy coś się nie wczyta, zostaje zwykła kartka: bez niej nie ma logowania
  let late = false;
  const nodes = [...section.childNodes];
  try {
    if (calm) throw new Error('reduced motion');
    section.classList.add('rite');
    const { canPerform, perform } = await import('./rite.js');
    if (!canPerform()) throw new Error('no webgl2');
    const light = hex => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
    await Promise.race([
      perform(section, {
        name: invite.name,
        rules: RULES,
        color: light(nameColor(invite.name)),
        crowd: (invite.colors || PERSON_COLORS.slice(0, invite.players)).map(light),
        save,
        late: () => late,
        reveal: () => {
          invite.sworn = true;
          renderAllCta(invite);
          section.hidden = true;
          window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
          $('finale').querySelector('.login')?.focus({ preventScroll: true });
        },
      }),
      new Promise((_, reject) => { setTimeout(() => reject(new Error('timeout')), LATE); }),
    ]);
    return;
  } catch (error) {
    late = true;
    console.info('Przysięga na kartce:', error.message);
  }
  section.classList.remove('rite');
  section.replaceChildren(...nodes);
  renderOath(section, {
    name: invite.name,
    letters,
    save,
    sealed: seal => {
      invite.sworn = true;
      celebrateOath?.(seal);
      // Najpierw sama pieczęć, ekran logowania odsłaniamy chwilę później, żeby nie przycinało
      setTimeout(() => renderAllCta(invite), 700);
      setTimeout(() => goTo($('finale')), 2100);
    },
  });
  if (document.body.classList.contains('open')) fitWithHidden($('invite'));
}

function renderPrize(invite) {
  const { stake, players, year } = invite;
  if (!stake) return;
  $('prize').hidden = false;
  // Pula to stawki wszystkich, razem z nową osobą (tak samo liczy js/admin.js)
  const all = players + 1;
  const pool = stake * all;
  $('prize-title').replaceChildren(fit('gramy o', { max: 0.2, maxVh: 0.12 }), ' ', fit(`${num(pool)} zł`, { max: 0.4, maxVh: 0.22 }));
  letters($('prize-title'));
  const notes = Array.from({ length: all }, (_, i) => {
    const note = h('span', 'note-pln', h('b', '', num(stake)), ' zł');
    note.style.setProperty('--n', i);
    return note;
  });
  $('prize-sum').replaceChildren(...notes);
  $('prize-text').textContent = `Kto zbierze najwięcej punktów w ${year}, wygrywa. W puli jest po ${num(stake)} zł od każdej osoby, z Tobą w grze: ${all} ${pl(all, 'osoba', 'osoby', 'osób')}. Kto nie wygra, płaci zwycięzcy swoje ${num(stake)} zł.`;
  renderConsent(invite);
}

function renderConsent(invite, celebrate) {
  const box = $('prize-accept');
  if (invite.accepted) {
    const stamp = h('p', 'stamp', 'Zaakceptowane');
    stamp.setAttribute('role', 'status');
    box.replaceChildren(stamp, scrollHint());
    if (celebrate) {
      // Najpierw sama pieczątka, a następny ekran odsłaniamy klatkę później: razem przycinało
      requestAnimationFrame(() => setTimeout(() => renderAllCta(invite)));
      // Chwila na pieczątkę, potem przejście do przysięgi (albo od razu do logowania, gdy jest już podpisana)
      setTimeout(() => goTo($(invite.sworn || !isGuest() ? 'finale' : 'oath')), 1300);
    }
    return;
  }
  const error = h('p', 'cta-error');
  error.hidden = true;
  error.setAttribute('role', 'alert');
  const button = h('button', 'login', `Akceptuję: jeśli nie wygram, płacę ${num(invite.stake)} zł`);
  button.type = 'button';
  button.addEventListener('click', async () => {
    button.disabled = true;
    error.hidden = true;
    try {
      if (!preview) {
        const supabase = await client();
        const token = window.location.hash.slice(1).trim().toLowerCase();
        const { data, error: failed } = await supabase.rpc('accept_invite_prize', { p_token: token, p_stake: invite.stake });
        if (failed) throw failed;
        // NULL: admin zmienił stawkę, odkąd ta strona się wczytała
        if (!data) { window.location.reload(); return; }
      }
      invite.accepted = true;
      renderConsent(invite, true);
      celebrateConsent?.();
    } catch {
      error.textContent = 'Nie udało się zapisać. Sprawdź internet i spróbuj ponownie.';
      error.hidden = false;
      button.disabled = false;
    }
  });
  box.replaceChildren(button, h('p', 'hint', 'Bez akceptacji nie przejdziesz dalej.'), error);
}
let celebrateConsent = null;  // wybuchy konfetti; podpina je start()
let celebrateOath = null;

function renderCta(box, invite) {
  if (loggedIn() && !preview) {
    const enter = h('a', 'login', 'Wejdź do Czytanka');
    enter.href = '../';
    box.replaceChildren(enter);
    return;
  }
  // Bez zgody na stawkę i przysięgi jest tylko zachęta do przewijania; ekran z logowaniem odsłania dopiero podpis
  if (needsConsent(invite) || !invite.sworn) {
    box.replaceChildren(scrollHint());
    return;
  }
  const message = h('p', 'cta-error');
  message.hidden = true;
  message.setAttribute('role', 'alert');
  if (inApp && !preview) {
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
  button.addEventListener('click', () => {
    if (preview) window.location.href = `../?powitanie=${encodeURIComponent(invite.name)}`;
    else login(button, message);
  });
  box.replaceChildren(button, h('p', 'hint', 'Wybierz konto ', h('strong', '', invite.email)), message);
}

/* ----- Treść ----- */
// x = kolor boku liter 3D: musi odcinać się i od tła, i od napisu
function setTheme(node, theme, side = theme.a) {
  Object.entries({ ...theme, x: side }).forEach(([k, v]) => node.style.setProperty(`--${k}`, v));
}

// lines: linie nagłówka; na telefonie każda osobno (wypełniają ekran), na szerokim ekranie razem, chyba że split
function band(theme, lines, text, extra = '', side, split = false) {
  const rows = split || window.matchMedia('(max-width: 640px)').matches ? lines : [lines.join(' ')];
  const title = h('h2', '', ...rows.flatMap(line => [fit(line, { max: 0.4, maxVh: rows.length > 1 ? 0.2 : 0.34 }), ' ']));
  const rays = h('span', 'rays');
  rays.setAttribute('aria-hidden', 'true');
  const node = h('section', 'band', rays, title, extra, h('p', 'lead', text));
  setTheme(node, theme, side);
  return node;
}

// Pędząca taśma na styku sekcji; treść powtórzona dwa razy, więc pętla nie ma szwu
function tape(words, tilt, cls = '') {
  const run = () => h('span', '', `${words.join(' ★ ')} ★ `.repeat(Math.ceil(90 / words.join('   ').length)));
  const node = h('div', `tape ${cls}`, h('div', 'tape-run', run(), run()));
  node.setAttribute('aria-hidden', 'true');
  node.style.setProperty('--tilt', `${tilt}deg`);
  return node;
}

// Wyścig do pasa o rankingu: cztery paski wyprzedzają się w kółko, jeden jest podpisany
function race(name) {
  const node = h('div', 'race', ...[0, 1, 2, 3].map(i => h('span', i === 2 ? 'me' : '', i === 2 ? name : '')));
  node.setAttribute('aria-hidden', 'true');
  return node;
}

// Każda litera osobno, żeby mogły wskakiwać i falować; całość czyta aria-label nagłówka
function letters(heading) {
  let n = 0;
  heading.setAttribute('aria-label', heading.textContent.trim().replace(/\s+/g, ' '));
  heading.querySelectorAll('.fit > span').forEach(line => {
    line.replaceChildren(...[...line.textContent].map(c => {
      const letter = h('i', '', c === ' ' ? '\u00a0' : c);
      letter.style.setProperty('--n', n++);
      return letter;
    }));
  });
}

// Cyfry kręcą się jak w automacie i kolejno stają; liczba cyfr się nie zmienia, więc linia nie skacze
function rollDigits(line) {
  if (calm) return;
  const final = line.textContent;
  const from = performance.now();
  const step = now => {
    const done = (now - from) / 1500;
    line.textContent = [...final].map((c, i) => (/\d/.test(c) && done < (i + 1) / final.length ? Math.floor(Math.random() * 10) : c)).join('');
    if (done < 1) requestAnimationFrame(step); else line.textContent = final;
  };
  requestAnimationFrame(step);
}

/* ----- Wstęga wokół książki ----- */
// Zamknięty pas z odcinków ustawionych w kole 3D: przechodzi raz przed książką, raz za nią
function buildRing(words) {
  const ring = $('ring');
  const radius = $('book').offsetWidth * 0.92;
  const size = $('book').offsetWidth * 0.15;
  const text = [...`${words.join(' ★ ')} ★ `.toUpperCase()];
  const around = TAU * radius;
  const n = text.length * Math.max(1, Math.round(around / (size * 0.72) / text.length));
  ring.style.setProperty('--size', `${size}px`);
  ring.replaceChildren(...Array.from({ length: n }, (_, i) => {
    const cell = h('span', '', h('b', '', text[i % text.length]));
    const width = around / n + 1;
    cell.style.cssText = `width:${width}px;margin-left:${-width / 2}px;transform:rotateY(${(i / n) * 360}deg) translateZ(${radius}px)`;
    return cell;
  }));
}

function render(invite) {
  const palette = paletteOf(nameColor(invite.name));
  const t = { ...palette.themes, gold: { bg: GOLD, fg: palette.colors.ink, a: palette.colors.mid, b: palette.colors.deep, c: palette.colors.paper } };
  const root = document.documentElement;
  setTheme(root, t.main, t.main.b);
  root.style.setProperty('--desk', palette.colors.light);
  root.style.setProperty('--deep', palette.colors.deep);
  root.style.setProperty('--me', t.main.bg);  // kolor osoby także w sekcjach o innym tle (przysięga)
  root.style.setProperty('--me-fg', t.main.fg);
  document.querySelector('meta[name="theme-color"]').content = palette.colors.light;
  document.querySelectorAll('[data-theme]').forEach(node => setTheme(node, t[node.dataset.theme], node.dataset.theme === 'main' ? t.main.b : undefined));

  const from = (invite.from || '').split(' ')[0];
  document.title = `${invite.name}: zaproszenie do Czytanka`;
  $('stage-from').textContent = from ? `${from} ma dla Ciebie książkę` : 'Ktoś ma dla Ciebie książkę';
  // Na okładce każde słowo w osobnej linii
  $('cover-name').replaceChildren(...invite.name.split(/\s+/).slice(0, 3).map(w => fit(w, { max: 0.5, maxVh: 1 })));
  $('cover-year').replaceChildren(fit(String(invite.year), { max: 0.5, maxVh: 1 }));
  $('spine-text').textContent = `${invite.name} ${invite.year}`;
  $('book').setAttribute('aria-label', `Otwórz zaproszenie: ${invite.name}`);

  $('hero-title').replaceChildren(
    fit(invite.name, { max: 0.42, maxVh: 0.24 }), ' ',
    fit('czyta', { max: 0.34, maxVh: 0.2 }), ' ',
    fit(`w ${invite.year}`, { max: 0.34, maxVh: 0.2 }),
  );
  $('hero-lead').textContent = `${from ? `${from} zaprasza Cię do Czytanka` : 'To zaproszenie do Czytanka'}, prywatnej ligi czytania dla znajomych. Czytasz, co chcesz, a każda strona daje punkty.`;

  const bands = [band(t.ink, ['strona', '= punkt'], 'Kończysz książkę, wpisujesz tytuł i dostajesz tyle punktów, ile miała stron.', '', t.ink.b)];
  const multipliers = (invite.multipliers || []).filter(m => Number(m.value) !== 1);
  // Wielkimi literami wszystkie bonusy (np. angielski i naukowa), w tekście także te, które odejmują
  const bonuses = multipliers.filter(m => Number(m.value) > 1).sort((a, b) => b.value - a.value).slice(0, 3);
  if (bonuses.length) {
    bands.push(band(t.light, bonuses.map(m => `${m.label} ×${dec(m.value)}`), `Za niektóre książki punkty liczą się inaczej: ${multipliers.map(m => `${m.label.toLowerCase()} ×${dec(m.value)}`).join(', ')}.`, '', undefined, true));
  }
  bands.push(band(t.deep, ['kto', 'prowadzi?'], 'Ranking zmienia się z każdą dodaną książką. Widać, co czytają inni i ile brakuje Ci do wyprzedzenia.', race(invite.name), t.deep.c));
  if (invite.books > 0 && invite.people > 1) {
    bands.push(band(t.pale, [num(invite.pages), 'stron'], `Tyle ekipa przeczytała w ${invite.year - 1}: ${num(invite.books)} ${pl(invite.books, 'książka', 'książki', 'książek')}, ${invite.people} ${pl(invite.people, 'osoba', 'osoby', 'osób')}. Teraz dochodzisz Ty.`));
  }
  const words = [invite.name, 'czyta', String(invite.year), 'Czytanko'];
  bands.at(-1).classList.toggle('digits', invite.books > 0 && invite.people > 1);
  $('bands').replaceChildren(tape(words, -2.5), ...bands, tape(words, 2));
  document.querySelector('.hero').after(h('div', 'tapes', tape(words, 3, 'back'), tape(words, -2)));
  $('finale-title').replaceChildren(
    fit('dzieli Cię już', { max: 0.3, maxVh: 0.24 }), ' ',
    fit('tylko jeden krok', { max: 0.3, maxVh: 0.24 }),
  );
  letters($('hero-title'));
  letters($('finale-title'));
  renderPrize(invite);
  setUpOath(invite);
  renderAllCta(invite);
  return { words, colors: [palette.colors.main, palette.colors.deep, palette.colors.light, palette.colors.paper, GOLD] };
}

/* ----- Książka ----- */
// Kręci się sama, wolniej przodem (tam jest imię), a palcem można ją rozkręcić
function spinBook() {
  const book = $('book');
  const stage = $('stage');
  const spin = { angle: -24, speed: 0, dragged: false, stop: () => { spin.stopped = true; } };
  const put = time => {
    const lift = Math.sin(time / 900) * 7;
    book.style.transform = `translateY(${lift}px) rotateX(${6 + Math.sin(time / 1300) * 4}deg) rotateY(${spin.angle}deg)`;
    book.style.setProperty('--shine', `${((spin.angle % 360) + 360) % 360 / 3.6 * 4}%`);
  };
  put(0);
  if (calm) return spin;
  let grab = null;
  let last = performance.now();
  stage.addEventListener('pointerdown', e => { grab = { x: e.clientX, from: e.clientX }; spin.dragged = false; });
  window.addEventListener('pointermove', e => {
    if (!grab) return;
    const dx = e.clientX - grab.x;
    grab.x = e.clientX;
    if (Math.abs(e.clientX - grab.from) > 10) spin.dragged = true;
    if (!spin.dragged) return;
    spin.angle += dx * 0.55;
    spin.speed = dx * 28;
  });
  ['pointerup', 'pointercancel'].forEach(type => window.addEventListener(type, () => { grab = null; }));
  const loop = now => {
    if (spin.stopped) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!grab) {
      const idle = 24 + 34 * (1 - Math.cos((spin.angle * Math.PI) / 180));
      spin.speed += (idle - spin.speed) * Math.min(1, dt * 1.4);
      spin.angle += spin.speed * dt;
    }
    put(now);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return spin;
}

async function openBook(spin, top) {
  const stage = $('stage');
  const book = $('book');
  spin.stop();
  if (calm || !book.animate) return;
  stage.classList.add('opening');
  const w = book.offsetWidth;
  const height = book.offsetHeight;
  const center = [window.innerWidth / 2, window.innerHeight / 2];
  const keep = { fill: 'forwards' };
  const WHIRL = 800;
  const zoom = Math.max(window.innerWidth / w, window.innerHeight / height) * 1.25;
  // Okładka przechodzi na lewo, więc książka odsuwa się w prawo, żeby rozkładówka była na środku
  const side = Math.min(w / 2, Math.max(0, (window.innerWidth - w) / 2 + w * 0.15));
  // Najbliższe ustawienie przodem i jeszcze jeden pełny, szybki obrót
  const face = 360 * (Math.ceil((spin.angle + 6) / 360) + 1) - 6;
  const pose = (x, rx, ry, s) => `translate3d(${x}px,0,0) rotateX(${rx}deg) rotateY(${ry}deg) scale(${s},${s})`;
  book.style.transform = pose(0, 6, spin.angle, 1);
  await book.animate([{ transform: pose(0, 6, spin.angle, 1) }, { transform: pose(0, 4, face, 1.12) }], { ...keep, duration: WHIRL, easing: 'cubic-bezier(.5,0,.3,1)' }).finished;

  top.burst(...center, 150, 1250);
  navigator.vibrate?.(30);
  $('ring').animate([{ transform: getComputedStyle($('ring')).transform }, { transform: 'rotateX(-20deg) rotateY(-120deg) scale3d(5,5,5)' }], { ...keep, duration: 600, easing: 'ease-in' })
    .finished.then(() => { $('ring')?.remove(); });
  const turn = (node, delay, duration, angle) => node.animate(
    [{ transform: getComputedStyle(node).transform }, { transform: `rotateY(${angle}deg)` }],
    { ...keep, delay, duration, easing: 'cubic-bezier(.45,.05,.25,1)' },
  );
  book.animate([
    { transform: pose(0, 4, face, 1.12), easing: 'cubic-bezier(.3,0,.2,1)' },
    { transform: pose(side, 4, face, 1), offset: 0.5, easing: 'cubic-bezier(.7,0,.25,1)' },
    { transform: pose(0, 0, face + 6, zoom) },
  ], { ...keep, duration: 2100 });
  turn(book.querySelector('.b-cover'), 0, 850, -180);
  // Między leżącymi kartkami prześwituje szczelina; pod nimi wyklejka robi się więc papierowa
  book.querySelector('.b-inner').animate({ backgroundColor: ['#fff6e4', '#fff6e4'] }, { ...keep, delay: 950, duration: 1 });
  [...book.querySelectorAll('.b-leaf')].reverse().forEach((leaf, i) => turn(leaf, 300 + i * 120, 680, -176 + i));
  setTimeout(() => top.burst(...center, 90, 1000), 750);
  await new Promise(r => setTimeout(r, 2060));
}

// Ukryte litery nie mają szerokości, więc czekające ekrany pokazujemy na czas pomiaru
function fitWithHidden(root) {
  const waiting = [$('oath'), $('finale')].filter(section => section.hidden);
  waiting.forEach(section => { section.hidden = false; });
  fitAll(root);
  waiting.forEach(section => { section.hidden = true; });
}

async function start(invite) {
  const { words, colors } = render(invite);
  // Dopasowanie liter dopiero na właściwym foncie
  const ready = Promise.all(['900 40px Anybody', '500 18px "Instrument Sans"'].map(f => document.fonts.load(f, 'Ażół2★')));
  await Promise.race([ready, new Promise(r => setTimeout(r, 3000))]).catch(() => {});
  fitAll($('stage'));
  buildRing(words);
  document.body.classList.remove('loading');
  const spin = spinBook();
  const top = new Fx($('top-fx'), colors, invite.name);
  const back = new Fx($('stage-fx'), colors, invite.name);
  back.show(700);

  let width = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === width) return;  // telefon chowa pasek adresu: litery zostają
    width = window.innerWidth;
    fitWithHidden();
    if ($('ring')) buildRing(words);
  });
  document.fonts.addEventListener?.('loadingdone', () => fitWithHidden());

  let prizeFx;
  celebrateConsent = () => {
    const box = $('prize-accept').getBoundingClientRect();
    // Tło tego ekranu staje, a konfetti jest mniej: zaraz przewija się do logowania i telefon nie nadążał
    prizeFx?.show(0);
    $('prize').classList.add('done');
    top.burst(window.innerWidth / 2, box.top, 60, 900);
    navigator.vibrate?.(30);
  };

  celebrateOath = seal => {
    const box = seal.getBoundingClientRect();
    top.burst(box.left + box.width / 2, box.top + box.height / 2, 90, 1000);
    navigator.vibrate?.([50, 40, 20]);
  };

  // Iskry za kursorem; na telefonie nie, bo leciałyby przy każdym stuknięciu
  let trailAt = 0;
  window.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.timeStamp - trailAt < 45) return;
    trailAt = e.timeStamp;
    top.trail(e.clientX, e.clientY);
  }, { passive: true });

  // Otwiera stuknięcie w dowolne miejsce (książka jest przyciskiem dla klawiatury); drugie stuknięcie w trakcie animacji nic nie robi
  let opened = false;
  const open = async () => {
    if (spin.dragged) { spin.dragged = false; return; }  // to było kręcenie, nie stuknięcie
    if (opened) return;
    opened = true;
    await openBook(spin, top);
    const main = $('invite');
    main.hidden = false;
    back.show(0);
    $('stage').remove();
    document.body.classList.add('open');
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    // Przysięga i logowanie czekają ukryte: litery mierzymy już teraz, żeby nie robić tego w trakcie przejścia
    fitWithHidden(main);
    window.scrollTo(0, 0);
    $('hero-title').tabIndex = -1;
    $('hero-title').focus({ preventScroll: true });
    main.querySelectorAll('canvas.fx').forEach(canvas => {
      const fx = new Fx(canvas, colors.slice(1), invite.name);
      fx.show(900);
      if (canvas.parentElement.id === 'prize') prizeFx = fx;
    });
    // Litery rozciągają się, gdy linia wchodzi na ekran
    const watcher = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const node = entry.target;
      node.classList.add('seen');
      if (node.classList.contains('digits')) rollDigits(node.querySelector('.fit > span'));
      if (node.matches('.band, .finale, .prize') && !(node.id === 'finale' && $('prize').classList.contains('done'))) {
        const box = node.getBoundingClientRect();
        top.burst(window.innerWidth / 2, Math.min(window.innerHeight * 0.8, box.top + box.height / 2), 45, 750);
      }
      watcher.unobserve(node);
    }), { threshold: 0.25 });
    main.querySelectorAll('section').forEach(node => watcher.observe(node));
    // Ruch w tle tylko tam, gdzie go widać
    const live = new IntersectionObserver(entries => entries.forEach(e => e.target.classList.toggle('live', e.isIntersecting)));
    main.querySelectorAll('section, .tape').forEach(node => live.observe(node));
  };
  $('stage').addEventListener('click', open);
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
  if (preview) $('preview-note').hidden = false;
  if (preview && !token) return start(SAMPLE);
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
  if (!invite) return gone();
  if (preview) invite.sworn = false;  // w podglądzie przysięgę zawsze da się obejrzeć
  return start(invite);
}

// GitHub Pages pozwala przeglądarce trzymać pliki 10 minut, więc zaraz po wdrożeniu stary HTML może trafić
// na nowy skrypt. Wtedy raz pobieramy wszystko od nowa, a dopiero przy drugim błędzie pokazujemy komunikat.
async function recover(err) {
  console.error(err);
  const retried = new URLSearchParams(window.location.search).has('odswiez');
  if (retried) {
    problem('Nie udało się otworzyć', 'Coś poszło nie tak. Spróbuj jeszcze raz.', true);
    return;
  }
  const files = ['style.css', 'invite.js', 'oath.js', 'rite.js', 'rite-gl.js', 'fx.js', '../js/cover.js', '../js/wrapped/palette.js'];
  await Promise.all(files.map(f => fetch(new URL(f, import.meta.url), { cache: 'reload' }))).catch(() => {});
  // Nowy parametr w adresie omija też zapamiętany HTML
  const url = new URL(window.location.href);
  url.searchParams.set('odswiez', Date.now());
  window.location.replace(url);
}

$('problem-retry').addEventListener('click', () => window.location.reload());
window.addEventListener('hashchange', () => window.location.reload());  // inny link wklejony w tej samej karcie
load().catch(recover);
