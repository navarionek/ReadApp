import { saveMyColor, saveMyPop, saveName, viewerId } from './admin.js';
import { openColorPicker } from './colorpicker.js';
import { fit, fitAll, nameColor } from './cover.js';
import { paintLook } from './look.js';
import { currentScreen } from './shell.js';
import { state } from './state.js';
import { el, friendlyError, showToast } from './ui.js';
import { freeColors } from './welcome.js';
import { paletteOf, popOf } from './wrapped/palette.js';

/* ----------------- Ekran ustawień ----------------- */
// Góra to karta osoby: nick wielkimi literami na tle jej koloru. Kafle niżej biorą odcienie tego samego koloru
// (motywy z palety Wrapped), a ich rysunki pokazują, co robi przełącznik (settings.css, po aria-checked).
const $ = id => document.getElementById(id);
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const myName = () => $('display-name').textContent;
const myColor = () => state.viewAs?.color || $('color-swatch').dataset.color || nameColor(myName());
const myPop = () => (state.viewAs ? state.viewAs.pop : state.myPop);
const still = () => calm || document.documentElement.classList.contains('eink');

const POP_TURNS = [130, 230, 90, 280];  // o ile stopni od mojego koloru leżą propozycje kontrastowego
let choices = [];
let choicesFor = null;  // dla kogo pobrane; zajęte kolory innych osób sprawdzamy raz na sesję

function drawName(text) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  // Jedna linia, a długi pseudonim w dwóch: podział jak najbliżej środka
  const whole = words.join(' ');
  const cuts = words.slice(1).map((_, i) => words.slice(0, i + 1).join(' ').length);
  const cut = cuts.sort((a, b) => Math.abs(a - whole.length / 2) - Math.abs(b - whole.length / 2))[0];
  const lines = whole.length > 14 && cut ? [whole.slice(0, cut), whole.slice(cut + 1)] : [whole];
  $('set-name').classList.toggle('empty', !words.length);
  $('set-name').replaceChildren(...(words.length ? lines : ['pseudonim']).map(line => fit(line, { max: lines.length > 1 ? 0.17 : 0.24, maxVh: 0.11 })));
  fitAll($('set-name'));
}

function paint(color) {
  const { themes } = paletteOf(color);
  const set = (node, theme) => Object.entries(theme).forEach(([k, v]) => node.style.setProperty(`--${k}`, v));
  set($('set-hero'), themes.main);
  document.querySelectorAll('.set-tile').forEach(tile => set(tile, themes[tile.dataset.theme] || {}));
}

function swatches(box, name, colors, current, pick) {
  box.replaceChildren(...colors.map((color, i) => {
    const radio = el('input', { type: 'radio', name, value: color, 'aria-label': `Kolor ${i + 1}` });
    radio.checked = color === current;
    radio.style.setProperty('--c', color);
    radio.addEventListener('change', () => pick(color, radio));
    return radio;
  }));
}

function drawColors() {
  const current = myColor().toLowerCase();
  swatches($('set-swatches'), 'set-color', choices, current, changeColor);
  $('color-btn').classList.toggle('on', !choices.includes(current));

  // Kontrastowy: domyślnie z naprzeciwka kręgu barw, obok inne pasujące do mojego koloru
  const pops = POP_TURNS.map(turn => popOf(current, turn));
  const auto = !myPop();
  swatches($('pop-swatches'), 'set-pop', pops, myPop(), color => saveMyPop(color));
  $('pop-auto').classList.toggle('on', auto);
  $('pop-auto').setAttribute('aria-pressed', String(auto));
  $('pop-auto').style.setProperty('--c', popOf(current));
  $('pop-btn').classList.toggle('on', !auto && !pops.includes(myPop()));
  $('pop-swatch').style.background = myPop() || '';
}

// Nowy kolor rozlewa się kołem od klikniętego miejsca
async function changeColor(color, from) {
  if (color.toLowerCase() === myColor().toLowerCase()) return;
  const hero = $('set-hero');
  if (!still()) {
    const box = hero.getBoundingClientRect();
    const dot = from.getBoundingClientRect();
    const at = `${dot.left + dot.width / 2 - box.left}px ${dot.top + dot.height / 2 - box.top}px`;
    const wipe = el('span', { class: 'set-wipe', 'aria-hidden': 'true' });
    wipe.style.background = color;
    hero.prepend(wipe);
    await wipe.animate([{ clipPath: `circle(0 at ${at})` }, { clipPath: `circle(${Math.hypot(box.width, box.height)}px at ${at})` }],
      { duration: 480, easing: 'cubic-bezier(.4,0,.2,1)' }).finished.catch(() => {});
    wipe.remove();
  }
  saveMyColor(color);  // od razu pokazuje kolor (renderSettings), a przy błędzie zapisu wraca do poprzedniego
}

// Ołówek otwiera i zamyka edycję. Nie ma „Zapisz”: kolor zapisuje się po stuknięciu, pseudonim po chwili bez pisania.

// Karta rozwija się i zwija płynnie. Układ zmienia się raz, a ruch to przycięcie karty i przesunięcie tego,
// co pod nią: animowanie samej wysokości liczyłoby układ całej strony co klatkę.
let moving = [];

async function unfold(open) {
  const form = $('rename-form');
  const hero = $('set-hero');
  moving.forEach(a => a.cancel());
  moving = [];
  const was = form.hidden;
  form.hidden = true;
  const small = hero.offsetHeight;
  form.hidden = false;
  const gap = hero.offsetHeight - small;
  form.inert = !open;
  if (still() || was === !open) {
    form.hidden = !open;
    return;
  }
  const timing = { duration: open ? 460 : 400, easing: 'cubic-bezier(0.3, 0.9, 0.25, 1)', fill: 'both', direction: open ? 'normal' : 'reverse' };
  if (!open) timing.easing = 'cubic-bezier(0.75, 0, 0.7, 0.1)';  // odtwarzane od tyłu
  const below = [];
  for (let node = hero.nextElementSibling; node; node = node.nextElementSibling) below.push(node);
  moving = [
    hero.animate([{ clipPath: `inset(0 0 ${gap}px 0 round 1.5rem)` }, { clipPath: 'inset(0 0 0 0 round 1.5rem)' }], timing),
    // Środek promieni leży przy dolnej krawędzi karty (settings.css), więc jedzie razem z nią
    hero.querySelector('.set-rays').animate([{ translate: `0 ${-gap * 1.05}px` }, { translate: '0 0' }], timing),
    ...below.map(node => node.animate([{ translate: `0 ${-gap}px` }, { translate: '0 0' }], timing)),
  ];
  const main = moving[0];
  if (open) {
    // Pola i kolory wskakują jedno po drugim
    const parts = [$('rename-input'), ...$('set-swatches').children, $('color-btn'), $('pop-auto'), ...$('pop-swatches').children, $('pop-btn')];
    parts.forEach((node, i) => moving.push(node.animate(
      [{ opacity: 0, translate: '0 0.9rem', scale: '0.8' }, { opacity: 1, translate: '0 0', scale: '1' }],
      { duration: 380, delay: 60 + i * 22, easing: 'cubic-bezier(0.3, 1.5, 0.5, 1)', fill: 'backwards' },
    )));
  } else moving.push(form.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }));
  try {
    await main.finished;
  } catch {
    return;  // ktoś kliknął w trakcie: dalej prowadzi nowsza animacja
  }
  form.hidden = !open;
  if (!open) moving.forEach(a => a.cancel());
  else moving.slice(0, 2 + below.length).forEach(a => a.cancel());
}

function edit(on) {
  unfold(on);
  const button = $('rename-btn');
  button.setAttribute('aria-expanded', String(on));
  button.title = on ? 'Zwiń' : 'Edytuj pseudonim i kolor';
  button.setAttribute('aria-label', button.title);
  $('rename-error').hidden = true;
  $('rename-status').textContent = '';
  if (on) {
    $('rename-input').value = myName();
    // Na telefonie bez fokusu: klawiatura zasłoniłaby kolory
    if (window.matchMedia('(hover: hover)').matches) $('rename-input').focus({ preventScroll: true });
  } else drawName(myName());  // pusty albo niezapisany pseudonim wraca do poprzedniego
}

const NAME_WAIT = 1200;  // tyle bez pisania, żeby nie zapisywać w pół słowa
let nameTimer = null;
let nameSaving = null;

// Zapisuje to, co jest w polu. Kolejne zapisy czekają na siebie, żeby starszy nie nadpisał nowszego.
function submitName() {
  clearTimeout(nameTimer);
  nameSaving = (nameSaving || Promise.resolve()).then(storeName);
  return nameSaving;
}

async function storeName() {
  const name = $('rename-input').value.trim();
  const error = $('rename-error');
  if ($('rename-form').hidden || name === myName()) return;
  if (!name) {
    error.textContent = 'Podaj pseudonim.';
    error.hidden = false;
    return;
  }
  error.hidden = true;
  $('rename-status').textContent = 'zapisuję…';
  try {
    await saveName(name);
    $('rename-status').textContent = 'zapisany';
  } catch (err) {
    $('rename-status').textContent = '';
    error.textContent = 'Nie udało się zapisać pseudonimu. ' + friendlyError(err);
    error.hidden = false;
  }
}

async function toggleEdit() {
  const open = $('rename-btn').getAttribute('aria-expanded') === 'true';
  if (open) {
    await submitName();
    // Nieudany zapis zostaje na ekranie z błędem; drugie stuknięcie zwija mimo to
    if (!$('rename-error').hidden && $('rename-input').value.trim() && !$('rename-btn').dataset.failed) {
      $('rename-btn').dataset.failed = '1';
      return;
    }
  }
  delete $('rename-btn').dataset.failed;
  edit(!open);
}

// Wołane przy wejściu na ekran i po każdej zmianie nicku albo koloru; poza tym ekranem tylko przemalowuje apkę
export async function renderSettings() {
  if (!state.currentUser || !myName()) return;
  // Reszta apki; w podglądzie w kolorach tej osoby, ale bez zapamiętywania ich na następne uruchomienie
  paintLook(myColor(), !state.viewAs, myPop());
  if (currentScreen() !== 'ustawienia') return;
  paint(myColor());
  drawColors();
  if ($('rename-form').hidden) drawName(myName());
  const user = viewerId();
  if (choicesFor !== user) {
    choicesFor = user;
    choices = await freeColors(myName());
    drawColors();
  }
  await document.fonts.load('900 40px Anybody', 'Ażół2').catch(() => {});
  fitAll($('set-name'));
}

// Bez zapisywania (js/admin.js przy zmianie osoby w podglądzie)
export function closeRename() {
  clearTimeout(nameTimer);
  $('rename-form').hidden = true;
  $('rename-btn').setAttribute('aria-expanded', 'false');
}

// Te przyciski działają na moje konto i na ten telefon (klucz, link, wylogowanie), więc w podglądzie tylko są
const NOT_IN_PREVIEW = '#rename-btn, #notify-toggle, #team-toggle, #bulk-btn, #tv-link-btn, #feedback-btn, #logout-btn';

export function initSettings() {
  $('set-hero').closest('.screen').addEventListener('click', e => {
    if (!state.viewAs || !e.target.closest(NOT_IN_PREVIEW)) return;
    e.stopPropagation();
    showToast('To tylko podgląd. Wróć do siebie, żeby tego użyć.');
  }, true);
  const input = $('rename-input');
  $('rename-btn').addEventListener('click', toggleEdit);
  // Enter (na telefonie „Gotowe”) chowa klawiaturę, a wyjście z pola zapisuje
  $('rename-form').addEventListener('submit', e => {
    e.preventDefault();
    input.blur();
  });
  $('rename-form').addEventListener('keydown', e => { if (e.key === 'Escape' && !document.querySelector('.color-modal')) toggleEdit(); });
  input.addEventListener('input', () => {
    drawName(input.value);
    $('rename-status').textContent = '';
    clearTimeout(nameTimer);
    nameTimer = setTimeout(submitName, NAME_WAIT);
  });
  input.addEventListener('blur', submitName);
  document.addEventListener('visibilitychange', () => { if (document.hidden && !$('rename-form').hidden) submitName(); });
  // Własny wybierak koloru (systemowy na iPhonie się nie otwierał, na Androidzie dawał gotowe kolory)
  $('color-btn').addEventListener('click', async () => {
    const color = await openColorPicker(myColor());
    if (color) changeColor(color, $('color-btn'));
  });
  $('pop-auto').addEventListener('click', () => { if (state.myPop) saveMyPop(null); });
  $('pop-btn').addEventListener('click', async () => {
    const color = await openColorPicker(state.myPop || popOf(myColor()), { title: 'Kolor kontrastowy', sample: 'Przyciski i dodatki', copy: myColor() });
    if (color) saveMyPop(color);
  });
  let width = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === width) return;  // telefon chowa pasek adresu albo otwiera klawiaturę
    width = window.innerWidth;
    fitAll($('set-name'));
  });
}
