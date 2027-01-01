import { einkEnabled } from './eink.js';
import { dragNavIndicator } from './navbar.js';
import { cancelRipple } from './ripple.js';
import { goTo } from './shell.js';

/* ----------------- Zmiana zakładki przesunięciem palca w bok ----------------- */
// Ekran jedzie za palcem, a pigułka w menu razem z nim. Puszczony dalej albo z rozpędem odjeżdża i z drugiej
// strony wjeżdża sąsiednia zakładka (kolejność jak w menu), puszczony bliżej wraca na miejsce.
const FAR = 0.28;     // taka część szerokości ekranu wystarcza bez rozpędu
const FAST = 0.35;    // px/ms: szybkie machnięcie zmienia ekran już po krótkiej drodze
const SHORT = 24;     // krótsze machnięcie to drżenie palca
const EDGE = 24;      // przy krawędzi zaczyna się systemowy gest „wstecz”
const HOLD = 500;     // dłuższe przytrzymanie przed ruchem to zaznaczanie tekstu albo menu, nie zmiana ekranu
const SKIP = 'input, textarea, select, canvas';  // mają własną obsługę palca

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const still = () => reduced.matches || einkEnabled();  // bez jazdy za palcem, ekran po prostu się zmienia

// Sąsiednie zakładki; null na ekranie spoza menu (ustawienia, archiwum) i w otwartym formularzu, żeby nie zgubić wpisanych danych
function neighbours() {
  const shown = document.querySelector('.screen:not([hidden])')?.dataset.screen;
  if (shown === 'dodaj' && document.getElementById('read-form').dataset.step === 'fields') return null;
  const tabs = [...document.querySelectorAll('#app-nav .nav-item:not([hidden])')].map(item => item.dataset.screen);
  const at = tabs.indexOf(shown);
  return at < 0 ? null : { prev: tabs[at - 1], next: tabs[at + 1] };
}

// Coś pod palcem przewija się w bok albo samo obsługuje taki ruch
function takesSideways(node, root) {
  if (node.closest(SKIP)) return true;
  for (let n = node; n && n !== root; n = n.parentElement) {
    const style = getComputedStyle(n);
    if (/^(none|pan-y)$/.test(style.touchAction)) return true;
    if (n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(style.overflowX)) return true;
  }
  return false;
}

export function initSwipeTabs() {
  const screens = document.getElementById('app-screens');
  const main = screens.parentElement;
  const html = document.documentElement;
  let start = null;   // { x, y, at, prev, next } pierwszego dotknięcia
  let x = null;       // przesunięcie ekranu; null = jeszcze nie ciągniemy
  let trail = [];     // ostatnie położenia, do prędkości w chwili puszczenia
  let motion = null;  // trwający dojazd
  let leaving = false;

  const width = () => window.innerWidth;
  const place = value => { screens.style.transform = value ? `translateX(${value}px)` : ''; };

  async function slide(from, to, duration, easing) {
    motion?.cancel();
    const mine = screens.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], { duration, easing, fill: 'forwards' });
    motion = mine;
    // Przerwany przez następny gest: resztą zajmuje się już on
    if (!await mine.finished.then(() => true, () => false)) return;
    place(to);
    mine.cancel();
    motion = null;
    if (!to) html.classList.remove('swiping-tabs');
  }

  async function change(name, from) {
    const side = from < 0 ? -1 : 1;
    if (still()) {
      html.classList.remove('swiping-tabs');
      goTo(name);
      return;
    }
    leaving = true;
    await slide(from, side * width(), Math.max(90, 190 * (1 - Math.abs(from) / width())), 'ease-out');
    // Ekran zmienia main.js po hashchange (nasłuch dodany wcześniej, więc rusza przed tym)
    window.addEventListener('hashchange', () => {
      leaving = false;
      // Karty wjeżdżają razem z ekranem z boku, a nie osobno od dołu (style.css)
      document.querySelector('.screen:not([hidden])')?.classList.add('slid-in');
      slide(-side * width() * 0.7, 0, 300, 'cubic-bezier(0.2, 0.8, 0.2, 1)');
    }, { once: true });
    goTo(name);
  }

  const release = cancelled => {
    if (!start) return;
    const { prev, next } = start;
    const moved = x;
    start = null;
    x = null;
    if (moved === null) return;
    const now = performance.now();
    // Droga z ostatnich 80 ms (albo z całego ruchu, jeśli był krótszy); palec zatrzymany przed puszczeniem = 0
    const from = trail.findLast(p => now - p.at >= 80) || trail[0];
    const way = Math.sign(moved);
    const speed = way * (trail.at(-1).x - from.x) / Math.max(1, now - from.at);  // dodatnia = dalej w tę samą stronę
    const name = way < 0 ? next : prev;
    const far = Math.abs(moved);
    if (!cancelled && name && ((far > width() * FAR && speed > -0.1) || (far > SHORT && speed > FAST))) {
      change(name, moved);
      return;
    }
    dragNavIndicator(null);
    if (still()) html.classList.remove('swiping-tabs');
    else slide(moved, 0, 260, 'cubic-bezier(0.2, 0.8, 0.2, 1)');
  };

  document.addEventListener('touchstart', e => {
    if (e.touches.length > 1) {
      release(true);
      return;
    }
    const { clientX, clientY } = e.touches[0];
    const node = e.target;
    // Ekran albo puste tło pod nim; okna, menu i nagłówek leżą poza nim
    if (!screens.contains(node) && ![main, document.body, html].includes(node)) return;
    if (screens.hidden || leaving || window.visualViewport?.scale > 1.01) return;
    if (clientX < EDGE || clientX > width() - EDGE) return;
    if (html.classList.contains('intro-pending') || document.body.className.includes('wall-intro')) return;
    const near = neighbours();
    if (!near || takesSideways(node, screens)) return;
    start = { x: clientX, y: clientY, at: performance.now(), ...near };
    // Odrysowanie ekranu w trakcie gestu usuwa dotknięty element, a wtedy koniec dotyku trafia już tylko do niego
    ['touchend', 'touchcancel'].forEach(type => node.addEventListener(type, () => release(type === 'touchcancel'), { once: true }));
  }, { passive: true });

  document.addEventListener('touchmove', e => {
    if (!start) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;
    if (x === null) {
      if (Math.hypot(dx, dy) < 6) return;  // iOS zgłasza też drgnięcia
      // O tym, czy to przewijanie, przeglądarka decyduje na początku ruchu, więc my też
      if (Math.abs(dx) < Math.abs(dy) * 1.3 || !e.cancelable || performance.now() - start.at > HOLD) {
        start = null;
        return;
      }
      trail = [{ x: 0, at: start.at }];
      cancelRipple();
      motion?.cancel();
      motion = null;
      html.classList.add('swiping-tabs');
    }
    e.preventDefault();
    trail.push({ x: dx, at: performance.now() });
    if (trail.length > 12) trail.shift();
    // Za ostatnią zakładką nic nie ma: ekran tylko lekko się poddaje
    x = (dx < 0 ? start.next : start.prev) ? dx : dx * 0.2;
    if (still()) return;
    place(x);
    dragNavIndicator(-x / width());
  }, { passive: false });
}
