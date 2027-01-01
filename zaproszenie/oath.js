import { fit, fitAll, h } from '../js/cover.js';
import { calm } from './fx.js';

/* ----------------- Przysięga nowej osoby ----------------- */
// Wersja na telefony bez WebGL2 i przy ograniczonym ruchu; pozostali mają pióro i krew (rite.js).
// Ostatnia bramka przed logowaniem: trzeba się podpisać palcem albo myszą, a potem spada pieczęć z inicjałem.
// „Podpisz za mnie” jest dla klawiatury i czytników ekranu. Sam podpis nigdzie nie trafia, zapisujemy tylko fakt.
export const RULES = [
  'Nie oszukuję. Dodaję tylko książki, które naprawdę czytam.',
  'Strony, daty i wszystkie inne informacje podaję zgodnie z prawdą.',
  'Audiobook to nie książka.',
];
const ENOUGH = 90;  // tyle pikseli kreski to już podpis, a nie przypadkowe dotknięcie
const UNDO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.700L3 8M3 3v5h5"/></svg>';

/* ----- Kartka do podpisu ----- */
// Kreska jak z pióra: im szybszy ruch, tym cieńsza. Punkty pamiętamy, żeby po obróceniu telefonu narysować je od nowa.
function signaturePad(name, onChange) {
  const canvas = h('canvas', 'oa-canvas');
  canvas.setAttribute('role', 'img');
  const ctx = canvas.getContext('2d');
  let strokes = [];
  let length = 0;
  let written = 0;  // ile podpisu „za mnie” już widać (0–1)
  let stroke = null;
  let run = 0;

  const changed = () => {
    const signed = length >= ENOUGH || written > 0;
    canvas.setAttribute('aria-label', signed ? 'Podpis złożony' : 'Miejsce na podpis');
    onChange({ empty: !strokes.length && !written, signed });
  };
  const dot = p => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.w / 2, 0, Math.PI * 2);
    ctx.fill();
  };
  // Odcinek między środkami sąsiednich punktów, wygładzony przez punkt b
  const piece = (a, b, c) => {
    ctx.beginPath();
    ctx.lineWidth = b.w;
    ctx.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
    ctx.quadraticCurveTo(b.x, b.y, (b.x + c.x) / 2, (b.y + c.y) / 2);
    ctx.stroke();
  };
  const drawStroke = points => {
    dot(points[0]);
    for (let i = 1; i < points.length; i++) piece(points[Math.max(0, i - 2)], points[i - 1], points[i]);
  };
  function drawName() {
    const { clientWidth: width, clientHeight: height } = canvas;
    let size = height * 0.62;
    const use = () => { ctx.font = `${size}px Sacramento, cursive`; return ctx.measureText(name).width; };
    size *= Math.min(1, (width * 0.8) / use());
    const line = use();
    const left = (width - line) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, left - size * 0.3 + (line + size * 0.6) * written, height);
    ctx.clip();
    ctx.lineWidth = size * 0.018;
    ctx.fillText(name, left, height * 0.72);
    ctx.strokeText(name, left, height * 0.72);
    ctx.restore();
  }
  function redraw() {
    if (!canvas.clientWidth) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    ctx.scale(dpr, dpr);
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = ctx.fillStyle = '#15110e';
    strokes.forEach(drawStroke);
    if (written) drawName();
  }
  function clear() {
    run++;
    stroke = null;
    strokes = [];
    length = written = 0;
    redraw();
    changed();
  }

  const point = e => {
    const box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top, t: e.timeStamp, w: 3.2 };
  };
  canvas.addEventListener('pointerdown', e => {
    if (e.button || !e.isPrimary) return;
    e.preventDefault();
    if (written) clear();  // własny podpis zastępuje ten „za mnie”
    canvas.setPointerCapture(e.pointerId);
    stroke = [point(e)];
    strokes.push(stroke);
    dot(stroke[0]);
    changed();
  });
  canvas.addEventListener('pointermove', e => {
    if (!stroke || !e.isPrimary) return;
    e.stopPropagation();  // bez iskier za kursorem, gdy ktoś pisze myszą
    const events = e.getCoalescedEvents?.() || [];
    for (const event of events.length ? events : [e]) {
      const prev = stroke.at(-1);
      const next = point(event);
      const step = Math.hypot(next.x - prev.x, next.y - prev.y);
      if (step < 1.5) continue;
      const speed = step / Math.max(1, next.t - prev.t);
      next.w = prev.w * 0.7 + Math.max(1.6, 5 - speed * 2.2) * 0.3;
      length += step;
      stroke.push(next);
      piece(stroke[Math.max(0, stroke.length - 3)], prev, next);
    }
    changed();
  });
  ['pointerup', 'pointercancel'].forEach(type => canvas.addEventListener(type, () => { stroke = null; }));
  // Podczas pisania strona ma się nie przewijać także tam, gdzie touch-action nie wystarcza
  canvas.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

  async function write() {
    clear();
    const mine = run;
    await document.fonts.load('40px Sacramento', name).catch(() => {});
    if (mine !== run) return;
    written = calm ? 1 : 0.01;
    redraw();
    changed();
    if (calm) return;
    const from = performance.now();
    const duration = 500 + Math.min(900, name.length * 70);
    const frame = now => {
      if (mine !== run) return;
      written = Math.min(1, Math.max(0.01, (now - from) / duration));
      redraw();
      if (written < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  // Ekran bywa ukryty do zgody na stawkę: rysujemy, gdy kartka dostanie rozmiar
  new ResizeObserver(redraw).observe(canvas);
  changed();
  return { canvas, clear, write };
}

/* ----- Pieczęć ----- */
// Nierówny brzeg jak u rozlanego laku
function sealOf(name) {
  const edge = Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2;
    const r = 91 + 4.5 * Math.sin(a * 5 + 1) + 3 * Math.sin(a * 9) + 2 * Math.sin(a * 13 + 2);
    return `${(100 + r * Math.cos(a)).toFixed(1)} ${(100 + r * Math.sin(a)).toFixed(1)}`;
  });
  const seal = h('div', 'oa-seal');
  seal.setAttribute('aria-hidden', 'true');
  seal.innerHTML = `<svg viewBox="0 0 200 200"><path class="oa-wax" d="M${edge.join('L')}Z"/><circle class="oa-ring" cx="100" cy="100" r="78"/>
    <path id="oa-arc" d="M100 42a58 58 0 1 1-.01 0" fill="none"/><text class="oa-motto"><textPath href="#oa-arc" textLength="360">SŁOWO DANE · SŁOWO DANE · </textPath></text>
    <text class="oa-initial" x="100" y="102" text-anchor="middle" dominant-baseline="central"></text></svg>`;
  [seal.querySelector('.oa-initial').textContent] = [...name.toUpperCase()];
  return seal;
}

// Buduje ekran w sekcji. save() zapisuje (rzuca błąd, gdy się nie uda), sealed(pieczęć) rusza w chwili jej przybicia.
export function renderOath(section, { name, save, sealed, letters }) {
  const title = text => {
    const line = fit(text, { max: 0.3, maxVh: 0.12 });
    const heading = section.querySelector('h2');
    heading.replaceChildren(line);
    letters(heading);
    return line;
  };
  const button = (cls, text, onClick) => {
    const node = h('button', cls, text);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  };
  const error = h('p', 'cta-error');
  error.hidden = true;
  error.setAttribute('role', 'alert');
  const say = text => {
    error.textContent = text;
    error.hidden = !text;
  };

  let signed = false;
  const hint = h('span', 'oa-hint', window.matchMedia('(pointer: coarse)').matches ? 'Podpisz się palcem' : 'Podpisz się tutaj');
  hint.setAttribute('aria-hidden', 'true');
  const box = h('div', 'oa-pad', hint);
  const clear = button('oa-clear', '', () => { pad.clear(); auto.focus({ preventScroll: true }); });
  clear.innerHTML = UNDO;  // stały rysunek z kodu
  clear.title = 'Wyczyść podpis';
  clear.setAttribute('aria-label', clear.title);
  const auto = button('oa-auto', 'Podpisz za mnie', () => pad.write());
  const swear = button('login oa-swear', 'Przysięgam', async () => {
    if (!signed) {
      say('Najpierw się podpisz.');
      if (!calm) box.animate([0, -9, 8, -5, 3, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 380 });
      return;
    }
    say('');
    swear.disabled = true;
    box.inert = auto.inert = true;
    try {
      await save();
    } catch {
      say('Nie udało się zapisać. Sprawdź internet i spróbuj ponownie.');
      swear.disabled = false;
      box.inert = auto.inert = false;
      return;
    }
    stamp();
  });
  const pad = signaturePad(name, state => {
    signed = state.signed;
    box.classList.toggle('empty', state.empty);
    clear.hidden = state.empty;
    swear.classList.toggle('ready', signed);
    if (signed) say('');
  });
  box.append(pad.canvas, clear);

  const date = new Date().toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
  const sheet = h('div', 'oa-sheet',
    h('p', 'oa-lead', 'Ja, ', h('strong', '', name), ', przysięgam:'),
    h('ol', 'oa-rules', ...RULES.map(rule => h('li', '', rule))),
    box,
    h('p', 'oa-under', date));
  const actions = h('div', 'oa-actions', error, swear, auto);

  async function stamp() {
    const seal = sealOf(name);
    clear.hidden = true;
    sheet.append(seal);
    if (!calm) {
      await seal.animate([
        { opacity: 0, transform: 'translateY(-60vh) scale(3.4) rotate(40deg)' },
        { opacity: 1, offset: 0.35 },
        { opacity: 1, transform: 'none' },
      ], { duration: 420, easing: 'cubic-bezier(0.7, 0, 1, 0.6)' }).finished.catch(() => {});
      seal.animate([{ scale: '1.18 0.86' }, { scale: '0.95 1.06', offset: 0.45 }, { scale: '1' }], { duration: 420, easing: 'ease-out' });
      sheet.animate([[0, 0], [-7, 9], [6, -6], [-4, 4], [2, -2], [0, 0]].map(([x, y]) => ({ translate: `${x}px ${y}px` })), { duration: 360 });
    }
    actions.inert = true;
    actions.classList.add('gone');
    title('przyjęta!');
    fitAll(section);
    const status = h('p', 'oa-status', 'Przysięga przyjęta');
    status.setAttribute('role', 'status');
    section.append(status);
    sealed(seal);
  }

  title('przysięga');
  section.append(sheet, actions);
}
