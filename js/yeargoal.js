import { viewerId } from './admin.js';
import { closeOnBack } from './back.js';
import { state } from './state.js';
import { supabaseClient } from './supabase.js';
import { currentYear, DAY_MS, el, friendlyError, icon, refreshIcons, showToast } from './ui.js';

/* ----------------- Cel roku: ile książek chcę przeczytać ----------------- */
// Każdy rok ma osobny cel (tabela year_goals). Liczą się skończone książki z tego roku, bez niedokończonych.
const MAX = 365;        // tyle samo pilnuje baza
const SEGMENTS = 52;    // do tylu książek pasek ma osobny kawałek na każdą, powyżej jest ciągły
const PRESETS = [10, 20, 30, 50];

const plural = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);
const ofBooks = n => `${n} ${n === 1 ? 'książki' : 'książek'}`;  // dopełniacz: „z 24 książek”, „brakuje 1 książki”

const finished = (readers, who) => (readers.find(r => r.key === who)?.books ?? []).filter(b => !b.unfinished).length;

// Ile dni zostaje na jedną książkę, licząc z dzisiejszym
function rate(left, now) {
  const days = Math.ceil((new Date(now.getFullYear() + 1, 0, 1) - now) / DAY_MS);
  const every = Math.floor(days / left);
  if (left === 1) return `Została jedna książka i ${days} ${days === 1 ? 'dzień' : 'dni'}.`;
  if (every < 1) return `${plural(left, 'Została', 'Zostały', 'Zostało')} ${left} ${plural(left, 'książka', 'książki', 'książek')} i ${days} ${days === 1 ? 'dzień' : 'dni'}.`;
  return every === 1 ? 'Wystarczy jedna książka dziennie.' : `Wystarczy jedna książka co ${every} dni.`;
}

// Porównanie z równym tempem przez cały rok
export function yearGoalView(read, goal, now = new Date()) {
  const start = new Date(now.getFullYear(), 0, 1);
  const elapsed = (now - start) / (new Date(now.getFullYear() + 1, 0, 1) - start);
  const title = [`${read}`, ` z\u00a0${ofBooks(goal)}`];
  if (read >= goal) {
    const extra = read - goal;
    return { title, elapsed, done: true, sub: extra ? `Cel zrobiony, i to ${extra} ${plural(extra, 'książkę', 'książki', 'książek')} ponad plan.` : 'Cel zrobiony! Teraz czytasz już tylko dla siebie.' };
  }
  const behind = Math.floor(goal * elapsed) - read;
  const ahead = read - Math.ceil(goal * elapsed);
  const plan = behind > 0 ? `Do planu brakuje ${ofBooks(behind)}. `
    : ahead > 0 ? `Masz ${ahead} ${plural(ahead, 'książkę', 'książki', 'książek')} zapasu. `
    : read ? 'Idziesz zgodnie z planem. ' : '';
  return { title, elapsed, done: false, sub: plan + rate(goal - read, now) };
}

function bar(read, goal, { elapsed, done }) {
  const parts = goal <= SEGMENTS
    ? Array.from({ length: goal }, (_, i) => el('b', i < read ? { class: 'on' } : {}))
    : [el('b', { class: 'on', style: `flex:${Math.min(read, goal)}` }), el('b', { style: `flex:${Math.max(0, goal - read)}` })];
  const box = el('div', { class: `year-goal-bar${goal > 30 ? ' tight' : ''}${done ? '' : ' with-today'}`, 'aria-hidden': 'true' }, [el('div', { class: 'year-goal-parts' }, parts)]);
  // Kreska „dziś”: dokąd sięgałby pasek przy równym tempie
  if (!done) {
    const side = elapsed < 0.06 ? ' first' : elapsed > 0.94 ? ' last' : '';
    box.append(el('span', { class: `year-goal-today${side}`, style: `left:${(elapsed * 100).toFixed(1)}%` }, [el('span', { text: 'dziś' })]));
  }
  return box;
}

let lastReaders = [];

export function renderYearGoal(readers = lastReaders) {
  lastReaders = readers;
  const card = document.getElementById('year-goal-card');
  const goal = state.yearGoal;
  const mine = viewerId() === state.currentUser?.id;
  // undefined: nie udało się wczytać. W podglądzie innej osoby pusta karta też niczego nie daje
  card.hidden = goal === undefined || (!goal && !mine);
  if (card.hidden) return;

  if (!goal) {
    const set = el('button', { type: 'button', class: 'btn btn-primary' }, [icon('target'), el('span', { text: 'Ustaw cel' })]);
    set.addEventListener('click', () => openYearGoalDialog(finished(readers, viewerId())));
    card.replaceChildren(
      el('h2', { text: `Ile książek w ${currentYear()}?` }),
      el('p', { class: 'goal-sub', text: 'Ustaw sobie cel, a tu zobaczysz, czy idziesz zgodnie z planem.' }),
      set,
    );
  } else {
    const read = finished(readers, viewerId());
    const view = yearGoalView(read, goal);
    const heading = el('h2', {}, [el('em', { text: view.title[0] }), document.createTextNode(view.title[1])]);
    const head = el('div', { class: 'year-goal-head' }, [heading]);
    if (mine) {
      const edit = el('button', { type: 'button', class: 'year-goal-edit', 'aria-label': 'Zmień cel', title: 'Zmień cel' }, [icon('pencil')]);
      edit.addEventListener('click', () => openYearGoalDialog(read));
      head.append(edit);
    }
    card.replaceChildren(
      el('p', { class: 'year-goal-kicker', text: `Cel na ${currentYear()}` }),
      head,
      bar(read, goal, view),
      el('p', { class: 'goal-sub', text: view.sub }),
    );
  }
  refreshIcons();
}

// Błąd nie blokuje reszty Startu: karta się wtedy nie pokazuje
export async function loadYearGoal() {
  const who = viewerId();
  const { data, error } = await supabaseClient.from('year_goals').select('books').eq('user_id', who).eq('year', currentYear()).maybeSingle();
  if (error) console.error('Error loading year goal:', error);
  if (who === viewerId()) state.yearGoal = error ? undefined : data?.books ?? null;
}

/* ----- Okno z celem ----- */
function openYearGoalDialog(read) {
  const before = state.yearGoal;
  const input = el('input', { type: 'number', class: 'plain-input year-goal-input', min: '1', max: String(MAX), inputmode: 'numeric', required: '', 'aria-labelledby': 'year-goal-title', 'aria-describedby': 'year-goal-rate' });
  input.value = String(before || PRESETS[0]);
  const step = (by, iconName, label) => {
    const button = el('button', { type: 'button', class: 'btn btn-outline btn-icon year-goal-step', 'aria-label': label }, [icon(iconName)]);
    button.addEventListener('click', () => set(Math.round(Number(input.value) || 0) + by));
    return button;
  };
  const presets = PRESETS.map(n => {
    const button = el('button', { type: 'button', class: 'year-goal-preset', text: String(n) });
    button.addEventListener('click', () => set(n));
    return button;
  });
  const hint = el('p', { id: 'year-goal-rate', 'aria-live': 'polite' });
  const error = el('p', { class: 'feedback-error', role: 'alert', hidden: '' });
  const close = el('button', { type: 'button', class: 'btn btn-outline', text: 'Anuluj' });
  const save = el('button', { type: 'submit', class: 'btn btn-primary', text: 'Zapisz' });
  const drop = el('button', { type: 'button', class: 'year-goal-drop', text: 'Usuń cel' });
  const form = el('form', { class: 'modal-content feedback-form', novalidate: '' }, [
    el('h2', { id: 'year-goal-title', class: 'modal-title', text: `Ile książek w ${currentYear()}?` }),
    el('div', { class: 'year-goal-stepper' }, [step(-1, 'minus', 'Mniej'), input, step(1, 'plus', 'Więcej')]),
    el('div', { class: 'year-goal-presets', role: 'group', 'aria-label': 'Szybki wybór' }, presets),
    hint,
    error,
    el('div', { class: 'feedback-actions' }, [close, save]),
    ...(before ? [drop] : []),
  ]);
  const overlay = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'year-goal-title' }, [form]);

  const value = () => {
    const n = Number(input.value);
    return Number.isInteger(n) && n >= 1 && n <= MAX ? n : null;
  };
  const sync = () => {
    const n = value();
    save.disabled = !n;
    presets.forEach((button, i) => button.setAttribute('aria-pressed', String(PRESETS[i] === n)));
    hint.textContent = !n ? `Wpisz liczbę od 1 do ${MAX}.`
      : n <= read ? `Masz już ${read}, więc ten cel będzie od razu zrobiony.`
      : `${rate(n - read, new Date())} Niedokończone się nie liczą.`;
  };
  const set = n => {
    input.value = String(Math.min(MAX, Math.max(1, n)));
    sync();
  };
  const finish = () => {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    released();
  };
  const onKey = e => { if (e.key === 'Escape') finish(); };

  const store = async (query, books, done) => {
    error.hidden = true;
    save.disabled = drop.disabled = true;
    const { error: failed } = await query;
    if (failed) {
      sync();
      drop.disabled = false;
      error.textContent = 'Nie udało się zapisać. ' + friendlyError(failed);
      error.hidden = false;
      return;
    }
    state.yearGoal = books;
    finish();
    renderYearGoal();
    showToast(done);
  };

  input.addEventListener('input', sync);
  input.addEventListener('focus', () => input.select());
  close.addEventListener('click', finish);
  drop.addEventListener('click', () => store(
    supabaseClient.from('year_goals').delete().eq('user_id', state.currentUser.id).eq('year', currentYear()), null, 'Cel usunięty.',
  ));
  overlay.addEventListener('click', e => { if (e.target === overlay) finish(); });
  document.addEventListener('keydown', onKey);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const books = value();
    if (!books || save.disabled) return;
    store(supabaseClient.from('year_goals').upsert({ year: currentYear(), books }, { onConflict: 'user_id,year' }), books, before ? 'Cel zmieniony.' : 'Cel ustawiony. Powodzenia!');
  });

  document.body.appendChild(overlay);
  const released = closeOnBack(finish);
  sync();
  refreshIcons();
  // Na telefonie bez fokusu w polu: klawiatura zasłoniłaby przyciski
  (window.matchMedia('(hover: hover)').matches ? input : save).focus({ preventScroll: true });
}
