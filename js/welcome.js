import { openColorPicker } from './colorpicker.js';
import { fit, fitAll, h, nameColor, PERSON_COLORS } from './cover.js';
import { supabaseClient } from './supabase.js';
import { friendlyError } from './ui.js';
import { paletteOf } from './wrapped/palette.js';

/* ----------------- Powitanie po pierwszym logowaniu ----------------- */
// Nowa osoba wymyśla sobie nick i kolor: cały ekran przyjmuje ten kolor, a nick rośnie wielkimi literami.
// save({ name, color }) zapisuje i rzuca błąd, gdy się nie uda; bez save to sam podgląd.
const CHOICES = [...PERSON_COLORS, '#0e8fa3', '#8a5a34', '#4a5568'];

function loadStyles() {
  return new Promise(resolve => {
    const link = h('link');
    link.rel = 'stylesheet';
    link.href = 'welcome.css';
    link.onload = resolve;
    link.onerror = resolve;
    document.head.append(link);
  });
}

// Kolory podobne do czyjegoś mieszałyby się na wykresach, więc ich nie proponujemy
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const similar = (a, b) => Math.hypot(...rgb(a).map((x, i) => x - rgb(b)[i])) < 75;
async function takenColors(name) {
  const { data } = await supabaseClient.from('profiles').select('display_name, color');
  return (data || []).filter(p => p.color && p.display_name !== name).map(p => p.color);
}

// stake > 0: najpierw trzeba zaakceptować, że przegrani płacą zwycięzcy tyle złotych
export async function openWelcome({ name, color, stake = 0, save }) {
  if (document.getElementById('welcome')) return;
  const [taken] = await Promise.all([takenColors(name).catch(() => []), loadStyles()]);
  if (document.getElementById('welcome')) return;
  const free = CHOICES.filter(c => !taken.some(t => similar(c, t)));
  const choices = free.length >= 4 ? free : CHOICES;
  const first = nameColor(name);
  let current = color || (choices.includes(first) ? first : choices[0]);

  const big = h('div', 'wl-big');
  big.setAttribute('aria-hidden', 'true');

  const input = h('input', 'wl-input');
  Object.assign(input, { id: 'wl-nick', type: 'text', maxLength: 30, required: true, autocomplete: 'nickname' });
  input.setAttribute('aria-labelledby', 'wl-title');

  const swatches = h('div', 'wl-swatches');
  const own = h('button', 'wl-own', 'Inny');
  own.type = 'button';
  const radios = choices.map((c, i) => {
    const radio = h('input');
    Object.assign(radio, { type: 'radio', name: 'wl-color', value: c });
    radio.setAttribute('aria-label', `Kolor ${i + 1}`);
    radio.style.setProperty('--c', c);
    radio.addEventListener('change', () => { current = c; draw(); });
    return radio;
  });
  swatches.append(...radios, own);

  const agree = h('input');
  Object.assign(agree, { type: 'checkbox', required: true });
  const terms = stake ? [h('label', 'wl-agree', agree, h('span', '', `Gramy o pieniądze. Akceptuję: jeśli nie wygram, płacę zwycięzcy ${stake} zł.`))] : [];

  const error = h('p', 'wl-error');
  error.hidden = true;
  error.setAttribute('role', 'alert');
  const submit = h('button', 'wl-submit', 'Zaczynam');
  const title = h('h2', '', 'Podaj swój pseudonim');
  title.id = 'wl-title';
  title.tabIndex = -1;
  const legend = h('legend', '', 'Twój kolor');
  const form = h('form', 'wl-form',
    title, input,
    h('fieldset', '', legend, swatches),
    ...terms,
    error, submit,
    h('p', 'wl-note', save ? 'Pseudonim i kolor zmienisz potem w ustawieniach.' : 'To podgląd. Nic się nie zapisze.'));
  const overlay = h('div', 'welcome', big, form);
  overlay.id = 'welcome';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'wl-title');

  const drawName = () => {
    const words = input.value.trim().split(/\s+/).filter(Boolean).slice(0, 3);
    big.classList.toggle('empty', !words.length);
    big.replaceChildren(...(words.length ? words : ['pseudonim']).map(w => fit(w, { max: 0.5, maxVh: 0.13 })));
    fitAll(big);
  };
  function draw() {
    const { themes } = paletteOf(current);
    const vars = { '--bg': themes.main.bg, '--fg': themes.main.fg };
    Object.entries(vars).forEach(([k, v]) => overlay.style.setProperty(k, v));
    radios.forEach(r => { r.checked = r.value === current; });
    const custom = !choices.includes(current);
    own.classList.toggle('on', custom);
    own.style.setProperty('--c', current);
  }

  input.addEventListener('input', drawName);
  own.addEventListener('click', async () => {
    const picked = await openColorPicker(current);
    if (picked) { current = picked; draw(); }
    own.focus();
  });
  const onResize = () => fitAll(big);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const nick = input.value.trim();
    error.hidden = true;
    if (!nick) {
      error.textContent = 'Podaj pseudonim.';
      error.hidden = false;
      input.focus();
      return;
    }
    submit.disabled = true;
    try {
      await save?.({ name: nick, color: current });
    } catch (err) {
      error.textContent = 'Nie udało się zapisać. ' + friendlyError(err);
      error.hidden = false;
      submit.disabled = false;
      return;
    }
    window.removeEventListener('resize', onResize);
    document.body.classList.remove('wl-lock');
    overlay.classList.add('leaving');
    setTimeout(() => overlay.remove(), 450);
  });

  document.body.classList.add('wl-lock');
  document.body.append(overlay);
  draw();
  drawName();
  title.focus({ preventScroll: true });
  window.addEventListener('resize', onResize);
  await document.fonts.load('900 40px Anybody', 'Ażół2').catch(() => {});
  fitAll(big);
}
