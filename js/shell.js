import { onScreenShown } from './wallpause.js';
import { moveNavIndicator } from './navbar.js';
import { playRankingIntro } from './ranking.js';
import { loadFeedback } from './feedback.js';
import { resetForm } from './form.js';
import { refit } from './look.js';
import { renderArchive } from './archive.js';
import { hideRaceCard, showRaceCard } from './flight.js';
import { closeBookModal, loadShelf, replayShelfOrbit } from './shelf.js';
import { renderSettings } from './settings.js';
import { state } from './state.js';
import { drawTimeline, playRace } from './stats.js';
import { renderWrapped, wrappedPicker } from './wrapped.js';
import { icon, refreshIcons } from './ui.js';

export const AUTH_ONLY_SECTIONS = ['user-panel', 'app-nav', 'app-screens'];
export const SCREENS = ['start', 'dodaj', 'polka', 'ranking', 'statystyki', 'postepy', 'archiwum', 'wrapped', 'ustawienia', 'admin'];
/* ----------------- Ekrany (menu) ----------------- */
// Ekran wynika z #hash w adresie, więc działa przycisk Wstecz.
// Nieznany hash (np. #access_token po powrocie z logowania Google) = Start; nie nadpisujemy go,
// bo supabase-js sam go czyta i czyści.
export function currentScreen() {
  const name = window.location.hash.slice(1);
  return SCREENS.includes(name) ? name : 'start';
}

let shownScreen = null;
let beforeSettings = 'start';

export function showScreen(name) {
  if (name === 'admin' && !state.isAdmin) name = 'start';
  if (name === 'wrapped' && !wrappedPicker()) name = 'start';
  if (name === 'statystyki') name = 'start';  // Statystyki ukryte na czas robienia Wrapped (powtarzałyby się)
  // Postępy są teraz w Rankingu (wiersz osoby rozwija jej książki); stare linki prowadzą tam
  const toProgress = name === 'postepy';
  if (toProgress) name = 'ranking';
  // Wyjście z formularza w trakcie kończenia książki = porzucenie, żeby „Dodaj” było znowu puste
  if (name !== 'dodaj' && state.finishing) resetForm();
  // Karty nowego ekranu wjeżdżają po kolei (style.css, .screen-enter). Nie w trakcie intro na Starcie,
  // które samo wprowadza karty. Animacje ruszają same, gdy ekran przestaje być ukryty.
  const intro = document.documentElement.classList.contains('intro-pending')
    || document.body.classList.contains('wall-intro') || document.body.classList.contains('wall-intro-reveal');
  document.querySelectorAll('.screen').forEach(screen => {
    const shown = screen.dataset.screen === name;
    if (shown && name !== shownScreen) {
      screen.classList.toggle('screen-enter', !intro);
      screen.classList.remove('slid-in');  // dodaje ją js/swipetabs.js
    }
    screen.hidden = !shown;
  });
  onScreenShown(name);
  const entered = name !== shownScreen;
  // Panel admina otwiera się z ustawień, więc powrót do niego zapętliłby przycisk
  if (name === 'ustawienia' && entered && shownScreen && shownScreen !== 'admin') beforeSettings = shownScreen;
  shownScreen = name;
  const settingsBtn = document.getElementById('settings-btn');
  settingsBtn.classList.toggle('open', name === 'ustawienia');
  settingsBtn.setAttribute('aria-label', name === 'ustawienia' ? 'Zamknij ustawienia' : 'Ustawienia');
  settingsBtn.title = settingsBtn.getAttribute('aria-label');
  document.querySelectorAll('.nav-item').forEach(item => {
    const active = item.dataset.screen === (name === 'archiwum' ? 'ranking' : name);  // archiwum należy do Rankingu
    item.classList.toggle('active', active);
    if (active) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
    // Podskok ikony tylko przy zmianie zakładki (klasa, a nie sama .active): lucide.createIcons przy każdym
    // rysowaniu Półki odtwarza ikony paska, a animacja przypięta do .active svg odpalała się za każdym razem
    if (active && entered) {
      item.classList.add('pop');
      setTimeout(() => item.classList.remove('pop'), 700);
    } else if (!active) item.classList.remove('pop');
  });
  moveNavIndicator();
  refit();
  window.scrollTo(0, 0);
  if (toProgress) requestAnimationFrame(() => document.getElementById('ranking-viz')?.scrollIntoView({ block: 'start' }));

  if (name === 'polka' && state.currentUser) loadShelf();
  if (name === 'polka' && entered) replayShelfOrbit();  // okręgi wyrastają przy każdym wejściu
  if (name === 'ranking') playRankingIntro();
  if (name === 'archiwum' && state.currentUser) renderArchive();
  if (name === 'wrapped') renderWrapped();
  if (name === 'ustawienia') renderSettings();
  if (name === 'admin') loadFeedback();  // przy każdym wejściu: powiadomienie otwiera panel bez przeładowania apki
  if (name !== 'polka') closeBookModal();

  // Wyścig odpala się przy każdym wejściu na Statystyki (po wczytaniu danych)
  if (name === 'statystyki') {
    if (state.hasData) requestAnimationFrame(() => { drawTimeline(); playRace(); showRaceCard(true); });
    else state.racePending = true;
  } else {
    hideRaceCard();
    if (state.raceFrame !== null) {
      cancelAnimationFrame(state.raceFrame);
      state.raceFrame = null;
    }
  }
}

export function goTo(name) {
  if (window.location.hash === '#' + name) showScreen(name);
  else window.location.hash = name;
}

/* ----------------- Theme handling ----------------- */
export function setTheme(isDark) {
  document.documentElement.classList.toggle('dark-mode', isDark);
  // Pasek statusu telefonu w kolorze tła apki
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', document.documentElement.classList.contains('eink') ? '#ffffff' : isDark ? '#15110e' : '#fff6e4');
  document.getElementById('theme-toggle')?.setAttribute('aria-checked', String(isDark));
  document.getElementById('theme-switch')?.classList.toggle('on', isDark);
  try {
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
  } catch {}
  refreshIcons();
}

// Przycisk w nagłówku: otwiera ustawienia, a na nich wraca do ekranu, z którego się przyszło
export function toggleSettings() {
  goTo(currentScreen() === 'ustawienia' ? beforeSettings : 'ustawienia');
}

export function toggleTheme() {
  setTheme(!document.documentElement.classList.contains('dark-mode'));
}
