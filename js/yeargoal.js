import { viewerId } from './admin.js';
import { closeOnBack } from './back.js';
import { state } from './state.js';
import { supabaseClient } from './supabase.js';
import { currentYear, DAY_MS, el, friendlyError, icon, refreshIcons, showToast } from './ui.js';

/* ----------------- Cel roku: ile książek chcę przeczytać ----------------- */
// Każdy rok ma osobny cel (tabela year_goals). Liczą się skończone książki z tego roku, bez niedokończonych.
export const MAX = 365; // tyle samo pilnuje baza
const SEGMENTS = 52;    // do tylu książek pasek ma osobny kawałek na każdą, powyżej jest ciągły
const PRESETS = [12, 24, 36, 52];

const plural = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);
const ofBooks = n => `${n} ${n === 1 ? 'książki' : 'książek'}`;  // dopełniacz: „z 24 książek”, „brakuje 1 książki”

const finished = (readers, who) => (readers.find(r => r.key === who)?.books ?? []).filter(b => !b.unfinished).length;
const goalOf = who => state.yearGoals?.get(who)?.books ?? null;

// Ile dni zostaje na jedną książkę, licząc z dzisiejszym (a dla przyszłego roku od 1 stycznia)
export function rate(left, year = currentYear(), now = new Date()) {
  const from = Math.max(now, new Date(year, 0, 1));
  const days = Math.ceil((new Date(year + 1, 0, 1) - from) / DAY_MS);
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
  return { title, elapsed, done: false, sub: plan + rate(goal - read, now.getFullYear(), now) };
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
  const goal = goalOf(viewerId());
  const mine = viewerId() === state.currentUser?.id;
  // yearGoals = null: nie udało się wczytać. W podglądzie innej osoby pusta karta też niczego nie daje
  card.hidden = !state.yearGoals || (!goal && !mine);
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

// Cele wszystkich (odznaki w rankingu też z nich korzystają). Błąd nie blokuje reszty Startu: karta się wtedy nie pokazuje
export async function loadYearGoals() {
  const { data, error } = await supabaseClient.from('year_goals').select('user_id, books, set_at').eq('year', currentYear());
  if (error) console.error('Error loading year goals:', error);
  state.yearGoals = error ? null : new Map((data || []).map(({ user_id, books, set_at }) => [user_id, { books, set_at }]));
}

// Zapis celu zalogowanej osoby; books = null usuwa. Rzuca błąd, gdy się nie uda
export async function saveYearGoal(year, books) {
  const me = state.currentUser.id;
  const table = supabaseClient.from('year_goals');
  const { data, error } = books
    ? await table.upsert({ year, books }, { onConflict: 'user_id,year' }).select('books, set_at').single()
    : await table.delete().eq('user_id', me).eq('year', year);
  if (error) throw error;
  if (year !== currentYear()) return;
  state.yearGoals ??= new Map();
  if (books) state.yearGoals.set(me, data);
  else state.yearGoals.delete(me);
  renderYearGoal();
}

// Postęp zalogowanej osoby po dodaniu książki (js/summary.js); null = bez celu
export function myGoalProgress() {
  const me = state.currentUser.id;
  const goal = goalOf(me);
  return goal ? { goal, read: finished(lastReaders, me) } : null;
}

/* ----- Wybór liczby: okno celu, powitanie i Wrapped ----- */
// typed = false: sama liczba zamiast pola (we Wrapped klawiatura zmieniałaby rozmiar strony)
export function goalPicker({ start, typed = true, label, change }) {
  const clamp = n => Math.min(MAX, Math.max(1, n));
  const input = typed
    ? el('input', { type: 'number', class: 'plain-input year-goal-input', min: '1', max: String(MAX), inputmode: 'numeric', 'aria-label': label })
    : el('output', { class: 'year-goal-input', 'aria-label': label });
  const read = () => Number(typed ? input.value : input.textContent);
  const value = () => {
    const n = read();
    return Number.isInteger(n) && n >= 1 && n <= MAX ? n : null;
  };
  const sync = () => {
    presets.forEach((button, i) => button.setAttribute('aria-pressed', String(PRESETS[i] === value())));
    change(value());
  };
  const set = n => {
    if (typed) input.value = String(clamp(n));
    else input.textContent = String(clamp(n));
    sync();
  };
  const step = (by, sign, name) => {
    const button = el('button', { type: 'button', class: 'year-goal-step', 'aria-label': name, text: sign });
    button.addEventListener('click', () => set(Math.round(read() || 0) + by));
    return button;
  };
  const presets = PRESETS.map(n => {
    const button = el('button', { type: 'button', class: 'year-goal-preset', text: String(n) });
    button.addEventListener('click', () => set(n));
    return button;
  });
  if (typed) {
    input.addEventListener('input', sync);
    input.addEventListener('focus', () => input.select());
  }
  const node = el('div', { class: 'year-goal-picker' }, [
    el('div', { class: 'year-goal-stepper' }, [step(-1, '−', 'Mniej'), input, step(1, '+', 'Więcej')]),
    el('div', { class: 'year-goal-presets', role: 'group', 'aria-label': 'Szybki wybór' }, presets),
  ]);
  return { node, input, value, init: () => set(start) };
}

/* ----- Okno z celem ----- */
function openYearGoalDialog(read) {
  const before = goalOf(state.currentUser.id);
  const hint = el('p', { class: 'year-goal-rate', 'aria-live': 'polite' });
  const error = el('p', { class: 'feedback-error', role: 'alert', hidden: '' });
  const close = el('button', { type: 'button', class: 'btn btn-outline', text: 'Anuluj' });
  const save = el('button', { type: 'submit', class: 'btn btn-primary', text: 'Zapisz' });
  const drop = el('button', { type: 'button', class: 'year-goal-drop', text: 'Usuń cel' });
  const picker = goalPicker({ start: before || 12, label: 'Liczba książek', change: n => {
    save.disabled = !n;
    hint.textContent = !n ? `Wpisz liczbę od 1 do ${MAX}.`
      : n <= read ? `Masz już ${read}, więc ten cel będzie od razu zrobiony.`
      : `${rate(n - read)} Niedokończone się nie liczą.`;
  } });
  const form = el('form', { class: 'modal-content feedback-form', novalidate: '' }, [
    el('h2', { id: 'year-goal-title', class: 'modal-title', text: `Ile książek w ${currentYear()}?` }),
    picker.node,
    hint,
    error,
    el('div', { class: 'feedback-actions' }, [close, save]),
    ...(before ? [drop] : []),
  ]);
  const overlay = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'year-goal-title' }, [form]);

  const finish = () => {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    released();
  };
  const onKey = e => { if (e.key === 'Escape') finish(); };

  const store = async (books, done) => {
    error.hidden = true;
    save.disabled = drop.disabled = true;
    try {
      await saveYearGoal(currentYear(), books);
    } catch (err) {
      save.disabled = drop.disabled = false;
      error.textContent = 'Nie udało się zapisać. ' + friendlyError(err);
      error.hidden = false;
      return;
    }
    finish();
    showToast(done);
  };

  close.addEventListener('click', finish);
  drop.addEventListener('click', () => store(null, 'Cel usunięty.'));
  overlay.addEventListener('click', e => { if (e.target === overlay) finish(); });
  document.addEventListener('keydown', onKey);
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (picker.value() && !save.disabled) store(picker.value(), before ? 'Cel zmieniony.' : 'Cel ustawiony. Powodzenia!');
  });

  document.body.appendChild(overlay);
  const released = closeOnBack(finish);
  picker.init();
  // Na telefonie bez fokusu w polu: klawiatura zasłoniłaby przyciski
  (window.matchMedia('(hover: hover)').matches ? picker.input : save).focus({ preventScroll: true });
}
