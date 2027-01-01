/* ----------------- Okno zamykane przesunięciem palca w dół ----------------- */
// Okno jedzie za palcem, a tło pod nim jaśnieje. Puszczone dalej albo z rozpędem zamyka się, puszczone bliżej
// wraca na miejsce. Przesuwanie zaczyna się tylko, gdy treść jest przewinięta na samą górę; inaczej to zwykłe
// przewijanie. Ruch myszą nic nie robi.
const FAR = 130;     // tyle px w dół wystarcza bez rozpędu
const FAST = 0.45;   // px/ms: szybkie machnięcie zamyka już po krótkiej drodze
const SHORT = 20;    // krótsze machnięcie to drżenie palca

// close({ y, speed }): okno jest przesunięte o y i ma zjechać do końca z tą prędkością
export function swipeDown(modal, sheet, close) {
  let start = null;    // { x, y, at } pierwszego dotknięcia
  let y = null;        // przesunięcie okna; null = jeszcze nie ciągniemy
  let trail = [];      // ostatnie położenia, do prędkości w chwili puszczenia

  const scrolledInside = node => {
    for (let n = node; n && n !== modal; n = n.parentElement) if (n.scrollTop > 0) return true;
    return false;
  };

  const place = (value, transition) => {
    sheet.style.transition = transition ? `transform ${transition}` : 'none';
    modal.style.transition = transition ? `background-color ${transition}` : 'none';
    sheet.style.transform = value ? `translateY(${value}px)` : '';
    modal.style.setProperty('--seen', String(Math.max(0.25, 1 - value / (window.innerHeight * 0.9))));
  };

  const release = cancelled => {
    if (!start) return;
    const moved = y;
    start = null;
    y = null;
    if (moved === null) return;
    const now = performance.now();
    // Droga z ostatnich 80 ms (albo z całego ruchu, jeśli był krótszy); palec zatrzymany przed puszczeniem = 0
    const from = trail.findLast(p => now - p.at >= 80) || trail[0];
    const speed = (trail.at(-1).y - from.y) / Math.max(1, now - from.at);
    const closing = !cancelled && ((moved > FAR && speed > -0.1) || (moved > SHORT && speed > FAST));
    if (closing) close({ y: moved, speed });
    else place(0, '0.32s cubic-bezier(0.2, 0.8, 0.2, 1)');
  };

  modal.addEventListener('touchstart', e => {
    if (e.touches.length > 1) {
      release(true);
      return;
    }
    if (modal.classList.contains('closing') || window.visualViewport?.scale > 1.01 || scrolledInside(e.target)) return;
    start = { x: e.touches[0].clientX, y: e.touches[0].clientY, at: performance.now() };
    // Odrysowanie okna w trakcie gestu usuwa dotknięty element, a wtedy koniec dotyku trafia już tylko do niego
    ['touchend', 'touchcancel'].forEach(type => e.target.addEventListener(type, () => release(type === 'touchcancel'), { once: true }));
  }, { passive: true });

  modal.addEventListener('touchmove', e => {
    if (!start) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;
    if (y === null) {
      if (Math.hypot(dx, dy) < 4) return;  // iOS zgłasza też drgnięcia
      // O tym, czy to przewijanie, przeglądarka decyduje na początku ruchu, więc my też
      if (dy <= Math.abs(dx) || !e.cancelable) {
        start = null;
        return;
      }
      trail = [{ y: 0, at: start.at }];
      modal.classList.add('swiping');
    }
    e.preventDefault();
    y = Math.max(0, dy);
    trail.push({ y: dy, at: performance.now() });
    if (trail.length > 12) trail.shift();
    place(y);
  }, { passive: false });
}
