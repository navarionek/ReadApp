import { el } from './ui.js';

/* ----------------- Odpowiedź na dotyk ----------------- */
// Fala od miejsca stuknięcia i lekkie wciśnięcie, jednym nasłuchem dla całej apki: nowe przyciski dostają to same.
// Reaguje tylko to, co coś robi: fala na zwykłej karcie sugerowałaby, że da się ją otworzyć. Wygląd: style.css (.tap-ripple).
const BUTTONS = 'button, summary, .rank-head, a.btn, a.nav-item, a.stat-card, a.wrapped-link, a.archive-link, label.checkbox-label';
// Kafle bez własnego :active w arkuszach wciska animacja; reszta przycisków ma to już w CSS
const PRESS = '.wrapped-link, .archive-link, .shelf-now-card, .shelf-stack-book, .book-tile, .cover-option';
// Pola, koła kolorów, wykresy i Wrapped mają własną obsługę palca
const SKIP = 'input, textarea, select, canvas, .wr-stage, :disabled, [aria-disabled="true"]';
const SCROLL_WAIT = 70;  // tyle czekamy na dotyk, który okaże się przewijaniem

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
let current = null;

function begin(tap) {
  clearTimeout(tap.timer);
  tap.begun = true;
  if (tap.press && !calm.matches) {
    tap.pressing = tap.press.animate([{ scale: '1' }, { scale: '0.97' }], { duration: 110, easing: 'ease-out', fill: 'forwards' });
  }
  // Książka: fala na okładce, nie na podpisie pod nią
  // „Teraz czytasz” z jedną książką: cała karta to jeden przycisk
  const only = tap.target.matches('.reading-now-item:only-child') && tap.target.closest('.card');
  const host = only || tap.target.querySelector(':scope > .book-tile-cover') || tap.target;
  const wave = el('b');
  tap.ripple = el('span', { class: 'tap-ripple', 'aria-hidden': 'true' }, [wave]);
  if (getComputedStyle(host).position === 'static') {
    host.style.position = 'relative';
    tap.unpin = () => { if (!host.querySelector(':scope > .tap-ripple')) host.style.position = ''; };
  }
  host.append(tap.ripple);
  // Mierzymy pole fali, a nie element: w wierszach bywa szersze od niego (style.css)
  const { offsetWidth: w, offsetHeight: hgt } = tap.ripple;
  const box = tap.ripple.getBoundingClientRect();
  // Obrócone i zeskalowane elementy mają inne wymiary w układzie niż na ekranie
  const x = (tap.x - box.left) * (w / box.width || 1);
  const y = (tap.y - box.top) * (hgt / box.height || 1);
  const r = Math.hypot(Math.max(x, w - x), Math.max(y, hgt - y));
  Object.assign(wave.style, { left: `${x - r}px`, top: `${y - r}px`, width: `${2 * r}px`, height: `${2 * r}px` });
  if (!calm.matches) wave.animate([{ transform: 'scale(0.1)' }, { transform: 'scale(1)' }], { duration: Math.min(520, 260 + r * 0.6), easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' });
}

function end(tap) {
  const fade = tap.ripple.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, delay: 120, easing: 'ease-out', fill: 'both' });
  const clean = () => {
    tap.ripple.remove();
    tap.unpin?.();
  };
  fade.finished.then(clean, clean);
  if (!tap.pressing) return;
  const release = () => {
    tap.press.animate([{ scale: '0.97' }, { scale: '1.012', offset: 0.55 }, { scale: '1' }], { duration: 300, easing: 'ease-out' });
    tap.pressing.cancel();
  };
  tap.pressing.finished.then(release, () => {});  // szybkie stuknięcie też zdąży się wcisnąć
}

function finish(tapped) {
  const tap = current;
  current = null;
  if (!tap) return;
  clearTimeout(tap.timer);
  if (!tap.begun) {
    if (!tapped) return;  // przewijanie: nic nie pokazujemy
    begin(tap);
  }
  end(tap);
}

// Ruch okazał się gestem (js/swipetabs.js): puszczenie palca nie pokaże już fali
export const cancelRipple = () => finish(false);

export function initRipple() {
  document.addEventListener('pointerdown', e => {
    finish(false);
    if (e.button || !e.isPrimary || !(e.target instanceof Element) || document.documentElement.classList.contains('eink')) return;
    if (e.target.closest(SKIP)) return;
    const target = e.target.closest(BUTTONS);
    if (!target) return;
    const tap = { target, press: target.matches(PRESS) ? target : null, x: e.clientX, y: e.clientY };
    current = tap;
    if (e.pointerType === 'mouse') begin(tap);
    else tap.timer = setTimeout(() => begin(tap), SCROLL_WAIT);
  }, { capture: true, passive: true });
  document.addEventListener('pointerup', () => finish(true), { capture: true, passive: true });
  document.addEventListener('pointercancel', () => finish(false), { capture: true, passive: true });
}
