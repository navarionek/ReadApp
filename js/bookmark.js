import { renderReadingNow } from './data.js';
import { renderSpecial } from './special.js';
import { state } from './state.js';
import { supabaseClient } from './supabase.js';
import { el, friendlyError } from './ui.js';

/* ----------------- Strona, na której jestem (okno czytanej książki) ----------------- */
// Zapisuje się samo, chwilę po wpisaniu albo po stuknięciu „+10”. Z tego liczą się „Punkty w drodze” (js/special.js).
const WAIT = 700;
const MAX = 20000;  // ten sam limit co w bazie

export function pageField(item) {
  const number = (value, label) => el('input', { type: 'text', inputmode: 'numeric', maxlength: '5', autocomplete: 'off', enterkeyhint: 'done', value: value ?? '', 'aria-label': label });
  const page = number(item.current_page, 'Strona, na której jestem');
  const total = number(item.page_count, 'Liczba stron w książce');
  const status = el('span', { class: 'bs-page-status', role: 'status' });
  const read = input => {
    const n = parseInt(input.value.replace(/\D/g, ''), 10);
    return Number.isNaN(n) ? null : Math.min(n, MAX);
  };
  const saved = { current_page: item.current_page ?? null, page_count: item.page_count ?? null };
  let timer = null;
  let queue = Promise.resolve();

  const store = async () => {
    const values = { current_page: read(page), page_count: read(total) || null };
    // Dalej niż ostatnia strona się nie da. Liczbę w polu poprawiamy dopiero po wyjściu z niego, nie pod palcem.
    if (values.page_count && values.current_page > values.page_count) {
      values.current_page = values.page_count;
      if (![page, total].includes(document.activeElement)) page.value = values.page_count;
    }
    const changed = Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== saved[key]));
    if (!Object.keys(changed).length) return;
    status.textContent = 'zapisuję…';
    const { data, error } = await supabaseClient.from('reading_now').update(changed).eq('id', item.id).select('id');
    if (error || !data?.length) {
      status.textContent = `Nie udało się zapisać${error ? `: ${friendlyError(error)}` : '.'}`;
      return;
    }
    Object.assign(saved, changed);
    status.textContent = 'zapisane';
    const row = state.readingNow.find(i => i.id === item.id);
    if (row) Object.assign(row, changed);
    renderReadingNow();
    renderSpecial();
  };
  const save = () => {
    clearTimeout(timer);
    queue = queue.then(store);
  };
  [page, total].forEach(input => {
    input.addEventListener('input', () => {
      status.textContent = '';
      clearTimeout(timer);
      timer = setTimeout(save, WAIT);
    });
    input.addEventListener('change', save);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
  });
  const step = n => {
    const button = el('button', { type: 'button', class: 'btn btn-outline btn-sm', text: `+${n}` });
    button.addEventListener('click', () => {
      page.value = Math.min((read(page) || 0) + n, read(total) || MAX);
      status.textContent = '';
      clearTimeout(timer);
      timer = setTimeout(save, WAIT);  // kilka szybkich stuknięć to jeden zapis
    });
    return button;
  };
  return el('div', { class: 'bs-page' }, [
    el('div', { class: 'bs-page-row' }, [el('span', { text: 'Strona' }), page, el('span', { text: 'z' }), total]),
    el('div', { class: 'bs-page-row' }, [step(10), step(20), status]),
  ]);
}
