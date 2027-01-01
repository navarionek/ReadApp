import { openColorPicker } from './colorpicker.js';
import { fit, fitAll, h, nameColor, PERSON_COLORS } from './cover.js';
import { supabaseClient } from './supabase.js';
import { currentYear, friendlyError } from './ui.js';
import { paletteOf } from './wrapped/palette.js';

/* ----------------- Powitanie po pierwszym logowaniu ----------------- */
// Ta sama książka co na zaproszeniu, tylko teraz podpisuje ją właściciel: nick i kolor widać od razu na okładce.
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

export async function openWelcome({ name, color, save }) {
  if (document.getElementById('welcome')) return;
  const [taken] = await Promise.all([takenColors(name).catch(() => []), loadStyles()]);
  if (document.getElementById('welcome')) return;
  const free = CHOICES.filter(c => !taken.some(t => similar(c, t)));
  const choices = free.length >= 4 ? free : CHOICES;
  const first = nameColor(name);
  let current = color || (choices.includes(first) ? first : choices[0]);

  const coverName = h('span', 'wl-name');
  const book = h('div', 'wl-book', h('span', 'wl-sun'), coverName, h('span', 'wl-year', fit(String(currentYear()), { max: 0.5, maxVh: 1 })));
  book.setAttribute('aria-hidden', 'true');

  const input = h('input', 'wl-input');
  Object.assign(input, { id: 'wl-nick', type: 'text', maxLength: 30, required: true, autocomplete: 'nickname', value: name.slice(0, 30) });
  const label = h('label', '', 'Nick w rankingu');
  label.htmlFor = 'wl-nick';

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

  const error = h('p', 'wl-error');
  error.hidden = true;
  error.setAttribute('role', 'alert');
  const submit = h('button', 'wl-submit', 'Zaczynam');
  const title = h('h2', '', 'Podpisz swoją książkę');
  title.id = 'wl-title';
  title.tabIndex = -1;
  const legend = h('legend', '', 'Twój kolor');
  const form = h('form', 'wl-form',
    title, label, input,
    h('fieldset', '', legend, swatches),
    error, submit,
    h('p', 'wl-note', save ? 'Nick i kolor zmienisz potem w ustawieniach.' : 'To podgląd. Nic się nie zapisze.'));
  const overlay = h('div', 'welcome', book, form);
  overlay.id = 'welcome';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'wl-title');

  const drawName = () => {
    const words = input.value.trim().split(/\s+/).filter(Boolean).slice(0, 3);
    coverName.replaceChildren(...words.map(w => fit(w, { max: 0.5, maxVh: 1 })));
    fitAll(book);
  };
  function draw() {
    const { themes, colors } = paletteOf(current);
    const vars = { '--bg': themes.main.bg, '--fg': themes.main.fg, '--a': themes.main.a, '--desk': colors.light };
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
  const onResize = () => fitAll(book);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const nick = input.value.trim();
    error.hidden = true;
    if (!nick) {
      error.textContent = 'Wpisz nick.';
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
  fitAll(book);
}
