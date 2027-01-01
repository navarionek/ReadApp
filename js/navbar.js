/* ----------------- Pasek menu: wskaźnik aktywnej zakładki ----------------- */
// Kolorowa pigułka wypełnia całą aktywną zakładkę. Miejsce i szerokość liczy sam CSS z numeru zakładki
// (--i z --n, look.css), bez mierzenia pikseli. Lot do nowej zakładki to osobna animacja z jawnym punktem
// startu: przejście CSS na transform ze zmiennymi na części telefonów ruszało zawsze od lewej krawędzi.
const FLIGHT = 520;  // ms
const STEPS = 26;
const still = matchMedia('(prefers-reduced-motion: reduce)');
let indicator = null;
let index = null;   // numer zakładki, na której stoi pigułka (null: ekran spoza menu)
let dragged = 0;     // o ile zakładki palec odciągnął pigułkę (js/swipetabs.js)
let flight = null;  // { from, to, last, start, animation }

// Sprężyna: 0 na starcie, lekko ponad 1 po drodze, 1 na końcu
function spring(t) {
  const decay = Math.exp(-6.2 * t);
  return t >= 1 ? 1 : 1 - decay * (Math.cos(7.4 * t) + 0.84 * Math.sin(7.4 * t)) * (1 - t ** 6);
}

// Przy krawędzi paska sprężyna nie wyjeżdża poza niego
const clamp = (value, last) => Math.min(last, Math.max(0, value));
const positionAt = ({ from, to, last }, t) => clamp(from + (to - from) * spring(t), last);

function fly(from, to, last) {
  flight = { from, to, last, start: performance.now() };
  const frames = Array.from({ length: STEPS + 1 }, (_, k) => {
    const t = k / STEPS;
    const at = positionAt(flight, t);
    // W pędzie pigułka się rozciąga i spłaszcza, na postoju ma dokładnie rozmiar zakładki
    const speed = k === STEPS ? 0 : Math.min(1, Math.abs(positionAt(flight, t + 1 / STEPS) - at) * 4);
    const room = to > from ? last - at : at;  // rozciągnięta nie wystaje poza pasek
    return { transform: `translateX(${((at - to) * 100).toFixed(2)}%) scale(${(1 + Math.min(room, 0.2 * speed)).toFixed(3)}, ${(1 - 0.16 * speed).toFixed(3)})` };
  });
  // Rozciąga się tylko w kierunku lotu, tył pigułki nie cofa się na starcie
  indicator.style.transformOrigin = to > from ? 'left' : 'right';
  flight.animation = indicator.animate(frames, { duration: FLIGHT, easing: 'linear' });
}

export function moveNavIndicator() {
  const nav = document.getElementById('app-nav');
  if (!indicator || !nav) return;
  const items = [...nav.querySelectorAll('.nav-item:not([hidden])')];
  const next = items.findIndex(item => item.classList.contains('active'));
  if (next < 0) {
    index = null;
    return;
  }
  nav.dataset.active = items[next].dataset.screen;
  if (next === index && !dragged) return;
  // Szybkie przeklikiwanie: kolejny lot rusza z miejsca, w którym pigułka właśnie jest
  const t = flight ? (performance.now() - flight.start) / FLIGHT : 1;
  const from = index === null ? next : t < 1 ? positionAt(flight, t) : clamp(index + dragged, items.length - 1);
  flight?.animation.cancel();
  flight = null;
  index = next;
  dragged = 0;
  indicator.style.transform = '';
  nav.style.setProperty('--n', items.length);
  nav.style.setProperty('--i', next);
  if (from !== next && !still.matches) fly(from, next, items.length - 1);
}

// Pigułka idzie za palcem: offset w zakładkach (od -1 do 1), null = wraca na miejsce
export function dragNavIndicator(offset) {
  if (!indicator || index === null) return;
  if (offset === null) {
    moveNavIndicator();
    return;
  }
  flight?.animation.cancel();
  flight = null;
  const last = document.querySelectorAll('#app-nav .nav-item:not([hidden])').length - 1;
  dragged = clamp(index + Math.max(-1, Math.min(1, offset)), last) - index;
  indicator.style.transform = `translateX(${(dragged * 100).toFixed(2)}%)`;
}

export function initNavIndicator() {
  const nav = document.getElementById('app-nav');
  if (!nav || indicator) return;
  indicator = document.createElement('span');
  indicator.className = 'nav-indicator';
  indicator.setAttribute('aria-hidden', 'true');
  nav.prepend(indicator);
  moveNavIndicator();
  // Pierwsze ustawienie bez podskoku ikony i przejścia koloru
  requestAnimationFrame(() => requestAnimationFrame(() => nav.classList.add('ready')));
}
