import { closeOnBack } from './back.js';
import { state } from './state.js';
import { supabaseClient } from './supabase.js';
import { isIos, isStandalone } from './push.js';
import { DAY_MS } from './ui.js';

/* ----------------- Ikonka na ekranie głównym telefonu ----------------- */
// Po pierwszym logowaniu (zaraz za powitaniem) instrukcja dla Androida i iPhone'a. Można ją pominąć albo odłożyć
// o tydzień. Termin siedzi na koncie (user_metadata), a nie w przeglądarce: Safari po tygodniu nieużywania strony
// czyści jej pamięć, a apka z ikonki na iPhonie ma osobną. Brak terminu = nic nie pokazujemy.
const REMIND_DAYS = 7;
const remindAt = user => user?.user_metadata?.install_remind_at || null;

export async function setInstallReminder(date) {
  const { error } = await supabaseClient.auth.updateUser({ data: { install_remind_at: date ? date.toISOString() : null } });
  if (error) console.error('Error saving install reminder:', error);
}

// Chrome na Androidzie pozwala dodać ikonkę jednym przyciskiem; zdarzenie przychodzi tuż po wczytaniu strony
let installEvent = null;
let refresh = null;  // otwarta instrukcja: pokaż albo schowaj „Dodaj teraz”
let finish = null;   // otwarta instrukcja: zamknij, bo ikonka już jest
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installEvent = e;
  refresh?.();
});
window.addEventListener('appinstalled', () => {
  installEvent = null;
  if (remindAt(state.currentUser)) setInstallReminder(null);
  finish?.();
});

// Przy każdym wejściu: czy minął tydzień od „Przypomnij” (albo ktoś zamknął apkę, zanim coś wybrał)
export async function remindInstall(color) {
  const at = remindAt(state.currentUser);
  if (!at || document.getElementById('welcome')) return;
  if (isStandalone()) {
    setInstallReminder(null);  // ikonka już jest
    return;
  }
  if (new Date(at) > new Date()) return;
  // Świeże dane konta: na innym urządzeniu ktoś mógł już dodać ikonkę albo pominąć
  const { data, error } = await supabaseClient.auth.getUser();
  const fresh = remindAt(data?.user);
  if (error || !fresh || new Date(fresh) > new Date()) return;
  openInstall({ color });
}

const svg = body => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const DOTS = svg('<path d="M12 5h.01M12 12h.01M12 19h.01" stroke-width="3.6"/>');
const SHARE = svg('<path d="M12 15V3M8 6.5 12 3l4 3.5M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2"/>');
const PLUS = svg('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>');
const CHECK = svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>');

const SYSTEMS = {
  android: {
    label: 'Android', browser: 'Chrome',
    steps: [
      [DOTS, 'Kliknij trzy kropki', 'W prawym górnym rogu Chrome.'],
      [PLUS, 'Wybierz „Dodaj do ekranu głównego”', 'Albo „Zainstaluj aplikację”.'],
      [CHECK, 'Potwierdź', 'Kliknij „Zainstaluj” albo „Dodaj”.'],
    ],
  },
  ios: {
    label: 'iPhone', browser: 'Safari',
    steps: [
      [SHARE, 'Kliknij „Udostępnij”', 'Nie widać go? Najpierw trzy kropki obok adresu.'],
      [PLUS, 'Wybierz „Do ekranu początkowego”', 'Trzeba przewinąć listę w dół.'],
      [CHECK, 'Kliknij „Dodaj”', 'Potem wejdź z ikonki i zaloguj się jeszcze raz.'],
    ],
  },
};

// „Wersja na komputer” w Chrome na Androidzie udaje Linuksa; zdradza ją ekran dotykowy
const isAndroid = () => /Android/.test(navigator.userAgent)
  || (/X11; Linux/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 && window.matchMedia('(pointer: coarse)').matches);
function rightBrowser(system) {
  const ua = navigator.userAgent;
  return system === 'ios'
    ? /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPT\/|GSA|DuckDuckGo/.test(ua)
    : /Chrome/.test(ua) && !/SamsungBrowser|EdgA|OPR|Firefox|; wv\)/.test(ua);
}

// preview: sam podgląd, niczego nie zapisuje. done() rusza po zamknięciu (albo od razu, gdy ikonka już jest).
export async function openInstall({ color, preview = false, done } = {}) {
  if (!preview && isStandalone()) {
    setInstallReminder(null);
    done?.();
    return;
  }
  if (document.getElementById('install')) return;
  const [{ loadStyles }, { fit, fitAll, h }, { paletteOf }] = await Promise.all([import('./welcome.js'), import('./cover.js'), import('./wrapped/palette.js')]);
  await loadStyles();
  if (document.getElementById('install')) return;

  const mine = isIos() ? 'ios' : isAndroid() ? 'android' : null;  // null = komputer
  let system = mine || (/Macintosh/.test(navigator.userAgent) ? 'ios' : 'android');  // na Macu zgadujemy iPhone'a

  const heading = h('h2', '', fit('dodaj ikonkę', { max: 0.24, maxVh: 0.14 }));
  heading.id = 'install-title';
  heading.tabIndex = -1;
  const logo = h('img');
  Object.assign(logo, { src: 'icon-192x192.png', alt: '' });
  const demo = h('div', 'wl-home', ...Array.from({ length: 3 }, () => h('span')), logo);
  demo.setAttribute('aria-hidden', 'true');

  const tabs = h('div', 'wl-tabs', ...Object.entries(SYSTEMS).map(([key, { label, browser }]) => {
    const tab = h('button', '', label, h('small', '', browser));
    tab.type = 'button';
    tab.dataset.system = key;
    tab.addEventListener('click', () => { system = key; draw(); });
    return tab;
  }));
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Jaki masz telefon?');

  const button = (cls, text, onClick) => {
    const node = h('button', cls, text);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  };
  const lead = h('p', 'wl-lead');
  const note = h('p', 'wl-tip');
  const now = button('wl-submit wl-now', 'Dodaj teraz', async () => {
    const event = installEvent;
    installEvent = null;  // przeglądarka pozwala użyć go tylko raz
    event.prompt();
    const { outcome } = await event.userChoice;
    if (outcome === 'accepted') choose(null);
    else draw();
  });
  const steps = h('ol', 'wl-steps');

  function draw() {
    tabs.querySelectorAll('button').forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.system === system)));
    now.hidden = !(installEvent && mine === 'android' && system === 'android');
    const { browser } = SYSTEMS[system];
    lead.textContent = system === 'ios' ? 'Czytanko będzie jak zwykła apka i będzie mogło wysyłać powiadomienia.' : 'Czytanko będzie jak zwykła apka.';
    if (!mine) note.textContent = `Na telefonie otwórz ${window.location.host} w ${browser} i zaloguj się.`;
    else if (mine === system && !rightBrowser(system)) note.textContent = `To nie jest ${browser}. Otwórz w nim ${window.location.host} i dopiero wtedy zrób te kroki.`;
    else note.textContent = '';
    note.hidden = !note.textContent;
    steps.replaceChildren(...SYSTEMS[system].steps.map(([icon, title, text]) => {
      const mark = h('span', 'wl-step-icon');
      mark.innerHTML = icon;  // stały rysunek z kodu
      return h('li', '', mark, h('div', '', h('strong', '', title), h('p', '', text)));
    }));
  }

  const overlay = h('div', 'welcome wl-tour',
    h('div', 'wl-install',
      demo, heading,
      lead, tabs, note, now, steps),
    h('div', 'wl-go wl-go-two',
      button('wl-submit', 'Przypomnij za tydzień', () => later()),
      button('wl-skip', 'Pomiń', () => choose(null))));
  overlay.id = 'install';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'install-title');
  const { themes } = paletteOf(color || '#6366f1');
  overlay.style.setProperty('--bg', themes.main.bg);
  overlay.style.setProperty('--fg', themes.main.fg);

  const onResize = () => fitAll(overlay);
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    refresh = null;
    finish = null;
    released();
    window.removeEventListener('resize', onResize);
    document.body.classList.remove('wl-lock');
    overlay.classList.add('leaving');
    setTimeout(() => overlay.remove(), 450);
    done?.();
  }
  function choose(date) {
    if (closed) return;
    if (!preview) setInstallReminder(date);
    close();
  }
  const later = () => choose(new Date(Date.now() + REMIND_DAYS * DAY_MS));
  const released = closeOnBack(later);
  refresh = draw;
  finish = close;

  draw();
  document.body.classList.add('wl-lock');
  // Pod odjeżdżającym powitaniem, żeby między ekranami nie mignęła apka
  const welcome = document.getElementById('welcome');
  if (welcome) welcome.before(overlay);
  else document.body.append(overlay);
  fitAll(overlay);
  heading.focus({ preventScroll: true });
  window.addEventListener('resize', onResize);
  await document.fonts.load('900 40px Anybody', 'Ażół2').catch(() => {});
  fitAll(overlay);
}
