import { einkEnabled } from '../eink.js';
import { el } from '../ui.js';
import { buildSlides } from './slides.js';
import { COLORS, fitLines, THEMES, usePalette } from './kit.js';
import * as music from './music.js';

/* ----------------- Wrapped: odtwarzacz w stylu Stories ----------------- */
// Strony przewraca się jak w książce. Czas każdej strony liczy jeden zegar (page.t): przytrzymanie palca
// zatrzymuje pasek, animacje CSS (klasa .paused) i animacje liczone w kodzie (ctx.tween), wszystko naraz.
const FLIP_MS = 620;
const HOLD_MS = 220;
const PRELOAD_LIMIT_MS = 2600;

const calm = () => einkEnabled() || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const btn = (cls, label, svg, onClick) => {
  const b = el('button', { type: 'button', class: cls, 'aria-label': label, title: label });
  b.innerHTML = svg;  // stałe ikonki z tego pliku
  b.addEventListener('click', e => { e.stopPropagation(); onClick(b); });
  return b;
};
const ICONS = {
  close: '<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L13 19V5L7.5 9.5z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L13 19V5L7.5 9.5z" fill="currentColor"/><path d="M17 9.5l5 5M22 9.5l-5 5"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M15 4l-8 8 8 8"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M9 4l8 8-8 8"/></svg>',
};

let open = null;  // naraz jeden odtwarzacz

// Okładki i fonty wczytane przed startem, żeby animacje nie pokazywały pustych prostokątów
function preload(d) {
  const covers = [...d.books, ...d.current, ...d.queue.slice(0, 8), ...d.matches.flatMap(m => m.shared)]
    .map(b => b.cover_url).filter(Boolean);
  const images = [...new Set(covers)].map(src => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.src = src;
    return img.decode().catch(() => {});
  });
  const fonts = ['900 40px "Anybody"', '600 16px "Instrument Sans"', '700 16px "Instrument Sans"']
    .map(f => document.fonts.load(f, 'Aąęźż8').catch(() => {}));
  return Promise.race([
    Promise.all([...images, ...fonts]),
    new Promise(done => { setTimeout(done, PRELOAD_LIMIT_MS); }),
  ]);
}

export function closePlayer({ fromHistory = false } = {}) {
  if (!open) return;
  const p = open;
  open = null;
  p.destroy();
  if (!fromHistory && history.state?.wrappedPlayer) history.back();
}

export async function openPlayer(d, { onClose, startAt = 0 } = {}) {
  closePlayer();
  const still = calm();
  music.preload();
  usePalette(d.me.color);  // wszystkie strony w odcieniach koloru tej osoby
  const stage = el('div', { class: 'wr-stage' });
  const bars = el('div', { class: 'wr-bars', 'aria-hidden': 'true' });
  const live = el('div', { class: 'wr-sr', 'aria-live': 'polite' });
  const tag = el('span', { class: 'wr-tag', text: `Wrapped ${d.year} · ${d.name}` });
  const sound = btn('wr-btn', 'Muzyka', '', () => { music.toggle(); syncSound(); });
  const chrome = el('div', { class: 'wr-chrome' }, [
    bars,
    el('div', { class: 'wr-top' }, [tag, sound, btn('wr-btn', 'Zamknij', ICONS.close, () => closePlayer())]),
  ]);
  const frame = el('div', { class: 'wr-frame' }, [stage, chrome]);
  const root = el('div', { class: `wr${still ? ' still' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': `Czytanko Wrapped ${d.year}: ${d.name}`, tabindex: '-1' }, [
    btn('wr-arrow wr-arrow-prev', 'Poprzednia strona', ICONS.prev, () => go(index - 1)),
    frame,
    btn('wr-arrow wr-arrow-next', 'Następna strona', ICONS.next, () => go(index + 1)),
    live,
  ]);

  Object.entries(COLORS).forEach(([k, v]) => root.style.setProperty(`--tone-${k}`, v));

  let index = -1;
  let page = null;
  let leaving = [];       // strony w trakcie przewracania
  let held = false;       // palec na ekranie
  let raf = 0;
  let last = 0;
  let wakeLock = null;
  const size = { w: 0, h: 0, full: 0, u: 0 };  // h = wysokość bez wycięcia i paska gestów telefonu, full = cała

  function syncSound() {
    const on = music.enabled();
    sound.innerHTML = on ? ICONS.soundOn : ICONS.soundOff;
    sound.setAttribute('aria-pressed', String(on));
  }

  function measure() {
    size.w = stage.clientWidth;
    size.full = stage.clientHeight;
    const safe = getComputedStyle(live);
    size.h = size.full - parseFloat(safe.paddingTop) - parseFloat(safe.paddingBottom);
    // Zwykle 1u = 1% szerokości; na niskich ekranach mniej, żeby wszystko się zmieściło na wysokość.
    // --pad to margines treści: tła sięgają krawędzi, treść ma zawsze 88u szerokości.
    size.u = Math.min(size.w / 100, (size.h - 74) / 172);
    root.style.setProperty('--u', `${size.u}px`);
    root.style.setProperty('--pad', `${(size.w - 88 * size.u) / 2}px`);
    root.style.setProperty('--vh', `${size.full / 100}px`);
  }

  const slides = buildSlides(d);
  const fills = slides.map(() => el('span', { class: 'wr-fill' }));
  bars.replaceChildren(...fills.map(f => el('span', { class: 'wr-bar' }, [f])));

  /* ----- Jedna strona ----- */
  function makePage(slide) {
    const theme = THEMES[slide.theme];
    const node = el('section', { class: `wr-page pg-${slide.id}`, 'aria-label': slide.title });
    Object.entries(theme).forEach(([k, v]) => node.style.setProperty(`--${k}`, v));
    const p = { node, slide, t: 0, dur: slide.dur ?? 7000, tweens: [], marks: [], live: false, cleanup: [] };
    p.ctx = {
      d, size, root: node, still,
      // Animacja liczona w kodzie: on(k) dostaje postęp 0..1 po krzywej
      tween({ at = 0, dur = 1000, ease = x => 1 - (1 - x) ** 3, on }) {
        p.tweens.push({ at, dur, ease, on, done: false });
        on(still ? 1 : 0);
      },
      at(ms, fn) { p.marks.push({ at: ms, fn, done: false }); },
      now: () => p.t,
      setDur(ms) { p.dur = ms; },
      next: () => go(index + 1),
      restart: () => go(0),
      close: () => closePlayer(),
      onCleanup(fn) { p.cleanup.push(fn); },
      sfx: music.sfx,
    };
    node.append(...[slide.render(p.ctx)].flat().filter(Boolean));
    return p;
  }

  function startPage(p) {
    p.live = true;
    p.node.classList.add('run');
    if (still) {
      p.tweens.forEach(tw => tw.on(1));
      p.marks.forEach(m => { if (!m.done) { m.done = true; m.fn(); } });
    }
  }

  function retire(p) {
    p.cleanup.forEach(fn => fn());
    p.node.remove();
    leaving = leaving.filter(x => x !== p);
  }

  function go(to) {
    if (to < 0) {
      if (page) { page.t = 0; go.replay = true; to = 0; } else return;
    }
    if (to >= slides.length) return;
    // Szybkie przeklikiwanie: poprzednie przewracanie kończy się od razu
    leaving.slice().forEach(retire);
    const back = to < index || go.replay;
    go.replay = false;
    const old = page;
    index = to;
    page = makePage(slides[to]);
    const fresh = page;
    fills.forEach((f, i) => { f.style.transform = `scaleX(${i < to || i === slides.length - 1 && i === to ? 1 : 0})`; });
    const theme = THEMES[slides[to].theme];
    root.style.setProperty('--amb', theme.bg);
    chrome.style.setProperty('--ink', theme.fg);
    chrome.classList.toggle('bare', !!slides[to].bare);
    live.textContent = slides[to].say || slides[to].title;

    if (back && old) stage.append(fresh.node);
    else stage.prepend(fresh.node);
    fitLines(fresh.node, size);

    if (!old || still) {
      if (old) retire(old);
      startPage(fresh);
      return;
    }
    leaving.push(old);
    old.live = false;
    old.node.classList.add('frozen');
    music.sfx('flip');
    const turning = back ? fresh.node : old.node;
    const under = back ? old.node : fresh.node;
    turning.classList.add('turning');
    const shut = { transform: 'rotateY(0deg)' };
    const turned = { transform: 'rotateY(-104deg)' };
    const anim = turning.animate(back ? [turned, shut] : [shut, turned], {
      duration: FLIP_MS, easing: back ? 'cubic-bezier(.2,.7,.2,1)' : 'cubic-bezier(.55,.05,.45,.95)', fill: 'both',
    });
    const shade = el('i', { class: 'wr-shade' });
    under.append(shade);
    shade.animate(back ? [{ opacity: 0 }, { opacity: 0.45 }] : [{ opacity: 0.45 }, { opacity: 0 }], { duration: FLIP_MS, easing: 'ease-out', fill: 'both' });
    const startTimer = setTimeout(() => { if (page === fresh) startPage(fresh); }, back ? 380 : 230);
    fresh.cleanup.push(() => clearTimeout(startTimer));
    anim.onfinish = () => {
      shade.remove();
      retire(old);
      if (back) {
        anim.cancel();
        fresh.node.classList.remove('turning');
      }
    };
  }

  /* ----- Zegar ----- */
  const paused = () => held || document.hidden;
  function frameTick(now) {
    raf = requestAnimationFrame(frameTick);
    const dt = Math.min(64, now - last);
    last = now;
    if (!page?.live || paused()) return;
    const p = page;
    p.t += dt;
    if (!still) {
      for (const tw of p.tweens) {
        if (tw.done || p.t < tw.at) continue;
        const k = Math.min(1, (p.t - tw.at) / tw.dur);
        if (k === 1) tw.done = true;
        tw.on(tw.ease(k), k);
      }
      for (const m of p.marks) {
        if (!m.done && p.t >= m.at) { m.done = true; m.fn(); }
      }
    }
    if (!Number.isFinite(p.dur)) return;
    fills[index].style.transform = `scaleX(${Math.min(1, p.t / p.dur)})`;
    // Bez animacji (czytnik, ograniczony ruch) strony zmienia tylko czytelnik
    if (p.t >= p.dur && !still && index < slides.length - 1) go(index + 1);
  }

  function setHeld(on) {
    held = on;
    root.classList.toggle('paused', on);
    music.duck(on);
  }

  /* ----- Dotyk: stuknięcie z prawej dalej, z lewej wstecz, przytrzymanie pauza, w dół zamknięcie ----- */
  let touch = null;
  let holdTimer = 0;
  stage.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('button, a, [data-live]')) return;
    touch = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), drag: false };
    stage.setPointerCapture?.(e.pointerId);
    holdTimer = setTimeout(() => setHeld(true), HOLD_MS);
  });
  stage.addEventListener('pointermove', e => {
    if (!touch || e.pointerId !== touch.id) return;
    const dy = e.clientY - touch.y;
    const dx = e.clientX - touch.x;
    if (!touch.drag && dy > 14 && dy > Math.abs(dx) * 1.3) {
      touch.drag = true;
      clearTimeout(holdTimer);
      setHeld(true);
    }
    if (touch.drag) {
      const k = Math.max(0, dy);
      frame.style.transform = `translateY(${k * 0.7}px) scale(${1 - Math.min(0.14, k / 2600)})`;
    }
  });
  const release = e => {
    if (!touch || e.pointerId !== touch.id) return;
    const { x, y, at, drag } = touch;
    touch = null;
    clearTimeout(holdTimer);
    const dx = e.clientX - x;
    const dy = e.clientY - y;
    const quick = performance.now() - at < HOLD_MS + 30;
    setHeld(false);
    if (drag) {
      if (dy > 110 && e.type === 'pointerup') { closePlayer(); return; }
      frame.style.transform = '';
      return;
    }
    if (e.type !== 'pointerup') return;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) { go(index + (dx < 0 ? 1 : -1)); return; }
    if (!quick) return;
    const r = stage.getBoundingClientRect();
    go(index + (index > 0 && (x - r.left) / r.width < 0.3 ? -1 : 1));  // z okładki zawsze dalej
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  // Przeglądarka mogła nie puścić muzyki przy otwarciu: wtedy rusza z pierwszym stuknięciem albo klawiszem
  ['pointerup', 'touchend', 'click', 'keydown'].forEach(type => root.addEventListener(type, () => music.unlock(), true));
  stage.addEventListener('contextmenu', e => e.preventDefault());

  const onKey = e => {
    if (e.key === 'Escape') closePlayer();
    else if (e.key === 'ArrowRight') go(index + 1);
    else if (e.key === 'ArrowLeft') go(index - 1);
    else if (e.key === ' ' && !e.target.closest?.('button')) setHeld(!held);
    else if (e.key === 'Tab') {
      // Fokus nie ucieka do apki pod spodem
      const items = [...root.querySelectorAll('button')].filter(b => b.offsetParent && !b.disabled);
      const edge = e.shiftKey ? items[0] : items.at(-1);
      if (items.length && (document.activeElement === edge || !root.contains(document.activeElement))) {
        e.preventDefault();
        (e.shiftKey ? items.at(-1) : items[0]).focus();
      }
      return;
    } else return;
    e.preventDefault();
    e.stopImmediatePropagation();  // Escape i strzałki nie idą do apki pod spodem
  };
  const onVisible = () => {
    music.duck(document.hidden || held);
    if (!document.hidden) lockScreen();
  };
  const onPop = () => closePlayer({ fromHistory: true });
  // Ekran telefonu nie gaśnie w trakcie oglądania (nikt go wtedy nie dotyka)
  const lockScreen = () => navigator.wakeLock?.request('screen').then(l => { if (open) wakeLock = l; else l.release(); }).catch(() => {});

  const observer = new ResizeObserver(() => {
    const before = size.w;
    const beforeH = size.full;
    measure();
    // Obrót telefonu: strona rysuje się od nowa w nowym rozmiarze (pasek adresu nie liczy się jako zmiana)
    if (page && before && (Math.abs(before - size.w) > 2 || Math.abs(beforeH - size.full) > 120)) {
      const at = index;
      retire(page);
      page = null;
      index = at - 1;
      go(at);
    }
  });

  const previousFocus = document.activeElement;
  open = {
    destroy() {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('popstate', onPop);
      document.removeEventListener('visibilitychange', onVisible);
      wakeLock?.release().catch(() => {});
      music.stop();
      document.documentElement.classList.remove('wr-open');
      document.querySelector('main')?.removeAttribute('inert');
      const gone = () => {
        [page, ...leaving].filter(Boolean).forEach(p => p.cleanup.forEach(fn => fn()));
        root.remove();
      };
      if (still) gone();
      else root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'both' }).onfinish = gone;
      previousFocus?.focus?.({ preventScroll: true });
      onClose?.();
    },
  };

  document.documentElement.classList.add('wr-open');
  document.body.append(root);
  document.querySelector('main')?.setAttribute('inert', '');
  root.classList.add('loading');
  history.pushState({ ...history.state, wrappedPlayer: true }, '');  // Wstecz zamyka odtwarzacz, nie apkę
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('popstate', onPop);
  document.addEventListener('visibilitychange', onVisible);
  music.start();
  syncSound();
  measure();
  const mine = open;
  await preload(d);
  if (open !== mine) return;  // zamknięte w trakcie wczytywania
  root.classList.remove('loading');
  observer.observe(stage);
  root.focus({ preventScroll: true });
  lockScreen();
  go(startAt);
  last = performance.now();
  raf = requestAnimationFrame(frameTick);
  open.go = go;
}
