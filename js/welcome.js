import { openColorPicker } from './colorpicker.js';
import { fit, fitAll, h, nameColor, PERSON_COLORS } from './cover.js';
import { supabaseClient } from './supabase.js';
import { currentYear, friendlyError } from './ui.js';
import { paletteOf, popOf } from './wrapped/palette.js';
import { goalPicker, rate } from './yeargoal.js';

/* ----------------- Powitanie po pierwszym logowaniu ----------------- */
// Nowa osoba wymyśla sobie nick i kolor: cały ekran przyjmuje ten kolor, a nick rośnie wielkimi literami.
// save({ name, color }) zapisuje i rzuca błąd, gdy się nie uda; bez save to sam podgląd.
// Potem ten sam ekran pyta o cel roku (można pominąć; zapisuje go saveGoal) i pokazuje funkcje Czytanka, a done(kolor) rusza po jego zamknięciu.
const CHOICES = [...PERSON_COLORS, '#0e8fa3', '#8a5a34', '#4a5568'];

// Nazwy jak w apce (krok „Dodaj”, Półka); demo = klasa animacji (welcome.css) i jej części
const THUMB = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10v12M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>';
const MEH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M8 15h8M9 9h.01M15 9h.01"/></svg>';
const FEATURES = [
  ['Skończona książka', 'Dodajesz przeczytaną i zgarniasz punkty.', 'points', ['+320']],
  ['Teraz czytam', 'Inni widzą, jaką książkę masz zaczętą.', 'pages', ['', '', '']],
  ['Do przeczytania', 'Lista książek na później.', 'queue', ['', '', '', '']],
  ['Z przeszłości', 'Dawne lektury też trafią na półkę, tylko bez punktów.', 'past', ['2024', '2015', '2008', '1999', '2024']],
  ['Półka', 'Wszystkie Twoje okładki, rok po roku.', 'shelf', ['', '', '', '', '', '']],
  ['Oceny i komentarze', 'Fajna, takie se albo słaba. Pod książką można pogadać.', 'rate', [THUMB, MEH, THUMB]],
  ['Odznaki', 'Za cegły, regularność, pierwsze miejsce i inne wyczyny.', 'badge', ['★']],
  ['Wrapped', 'Twój rok w książkach, strona po stronie.', 'wrapped', ['', '', '', '', '', '', '']],
];

function featureTiles(color) {
  const { themes, colors } = paletteOf(color);
  const pop = { bg: popOf(color), fg: colors.ink, a: colors.mid, b: colors.deep, c: colors.paper };
  const looks = [pop, themes.main, themes.light, themes.deep, themes.deep, themes.light, themes.main, pop];
  return h('ul', 'wl-feats', ...FEATURES.map(([name, text, kind, parts], i) => {
    const demo = h('div', `wl-demo wl-${kind}`, ...parts.map((part, n) => {
      const piece = h('span');
      if (part.startsWith('<svg')) piece.innerHTML = part;  // stały rysunek z kodu
      else piece.textContent = part;
      piece.style.setProperty('--n', n);
      return piece;
    }));
    demo.setAttribute('aria-hidden', 'true');
    const tile = h('li', 'wl-feat', demo, h('h3', '', name), h('p', '', text));
    Object.entries(looks[i]).forEach(([k, v]) => tile.style.setProperty(`--${k}`, v));
    tile.style.setProperty('--n', i);
    tile.style.setProperty('--pop', pop.bg);
    return tile;
  }));
}

let styles = null;
export function loadStyles() {
  styles ??= new Promise(resolve => {
    const link = h('link');
    link.rel = 'stylesheet';
    link.href = 'welcome.css';
    link.onload = resolve;
    link.onerror = resolve;
    document.head.append(link);
  });
  return styles;
}

// Kolory podobne do czyjegoś mieszałyby się na wykresach, więc ich nie proponujemy
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const similar = (a, b) => Math.hypot(...rgb(a).map((x, i) => x - rgb(b)[i])) < 75;
async function takenColors(name) {
  const { data } = await supabaseClient.from('profiles').select('display_name, color');
  return (data || []).filter(p => p.color && p.display_name !== name).map(p => p.color);
}

// Kolory do wyboru bez tych, które mają już inni
export async function freeColors(name) {
  const taken = await takenColors(name).catch(() => []);
  const free = CHOICES.filter(c => !taken.some(t => similar(c, t)));
  return free.length >= 4 ? free : CHOICES;
}

// stake > 0: najpierw trzeba zaakceptować, że przegrani płacą zwycięzcy tyle złotych
export async function openWelcome({ name, color, stake = 0, save, saveGoal, done }) {
  if (document.getElementById('welcome')) return;
  const [choices] = await Promise.all([freeColors(name), loadStyles()]);
  if (document.getElementById('welcome')) return;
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
  const onResize = () => fitAll(overlay);
  const close = () => {
    window.removeEventListener('resize', onResize);
    document.body.classList.remove('wl-lock');
    overlay.classList.add('leaving');
    setTimeout(() => overlay.remove(), 450);
    done?.(current);
  };
  const showFeatures = () => {
    const heading = h('h2', '', fit('co tu zrobisz?', { max: 0.24, maxVh: 0.2 }));
    heading.id = 'wl-title';
    heading.tabIndex = -1;
    const go = h('button', 'wl-submit', 'Wchodzę');
    go.type = 'button';
    go.addEventListener('click', close, { once: true });
    overlay.classList.add('wl-tour');
    overlay.replaceChildren(heading, featureTiles(current), h('div', 'wl-go', go));
    overlay.scrollTop = 0;
    fitAll(overlay);
    heading.focus({ preventScroll: true });
  };
  const showGoal = () => {
    const year = currentYear();
    const heading = h('h2', '', fit(`ile książek w ${year}?`, { max: 0.24, maxVh: 0.16 }));
    heading.id = 'wl-title';
    heading.tabIndex = -1;
    const pace = h('p', 'wl-pace');
    const problem = h('p', 'wl-error');
    problem.hidden = true;
    problem.setAttribute('role', 'alert');
    const set = h('button', 'wl-submit', 'Ustaw cel');
    const skip = h('button', 'wl-skip', 'Pomiń');
    set.type = skip.type = 'button';
    const picker = goalPicker({ start: 12, label: 'Liczba książek', change: n => {
      set.disabled = !n;
      pace.textContent = n ? rate(n, year) : 'Wpisz liczbę od 1 do 365.';
    } });
    skip.addEventListener('click', showFeatures, { once: true });
    set.addEventListener('click', async () => {
      set.disabled = skip.disabled = true;
      problem.hidden = true;
      try {
        await saveGoal?.(year, picker.value());
        showFeatures();
      } catch (err) {
        problem.textContent = 'Nie udało się zapisać. ' + friendlyError(err);
        problem.hidden = false;
        set.disabled = skip.disabled = false;
      }
    });
    overlay.classList.add('wl-tour');
    overlay.replaceChildren(heading,
      h('div', 'wl-goal', h('p', 'wl-lead', 'Ustaw sobie cel, a na Starcie zobaczysz, czy idziesz zgodnie z planem. Zmienisz go, kiedy chcesz.'), picker.node, pace, problem),
      h('div', 'wl-go wl-go-two', set, skip));
    picker.init();
    overlay.scrollTop = 0;
    fitAll(overlay);
    heading.focus({ preventScroll: true });
  };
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
    showGoal();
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
