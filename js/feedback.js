import { ask } from './ask.js';
import { closeOnBack } from './back.js';
import { actionButton } from './data.js';
import { supabaseClient } from './supabase.js';
import { el, friendlyError, icon, refreshIcons, showToast } from './ui.js';

/* ----------------- Uwagi do apki ----------------- */
// Każdy: okno z ustawień, tekst wpisany albo podyktowany. Admin: powiadomienie (funkcja notify-feedback)
// i lista w panelu, skąd uwaga jednym stuknięciem trafia do nowej sesji Claude Code z tym repo.
const MAX = 1500;  // tyle samo pilnuje baza
const REPO = 'navarionek/ReadApp';
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;

let draft = '';  // zamknięcie okna przypadkiem nie kasuje tekstu

/* ----- Dyktowanie ----- */
// Telefon kończy nasłuch po każdej pauzie, więc wznawiamy go sami, aż ktoś stuknie „Stop” albo zapadnie cisza.
// Tryb continuous odpada: Chrome na Androidzie powtarza w nim te same słowa.
function dictation(area, onState) {
  let active = false;
  let session = null;

  const listen = () => {
    let heard = false;
    const before = area.value.trimEnd();
    session = new Speech();
    session.lang = 'pl-PL';
    session.interimResults = true;
    session.onresult = e => {
      const said = Array.from(e.results, r => r[0].transcript).join('').trim();
      if (!said) return;
      heard = true;
      area.value = `${before}${before ? ' ' : ''}${said}`.slice(0, MAX);
      area.dispatchEvent(new Event('input'));
      area.scrollTop = area.scrollHeight;
    };
    session.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') onState(false, 'Brak zgody na mikrofon. Włącz ją w ustawieniach przeglądarki albo użyj mikrofonu na klawiaturze.');
      else if (e.error === 'network') onState(false, 'Dyktowanie wymaga internetu.');
      else return;  // cisza albo nasze zatrzymanie: resztę załatwia onend
      active = false;
    };
    session.onend = () => {
      if (active && heard && area.value.length < MAX) {
        listen();
        return;
      }
      if (active) onState(false);
      active = false;
    };
    session.start();
  };

  return {
    toggle() {
      if (active) this.stop();
      else {
        active = true;
        onState(true);
        listen();
      }
    },
    stop() {
      if (!active) return;
      active = false;
      onState(false);
      session.stop();  // ostatnie słowa jeszcze dojdą
    },
    drop() {
      active = false;
      session?.abort();
    },
  };
}

export function openFeedbackDialog() {
  const area = el('textarea', { class: 'plain-input feedback-text', rows: '6', maxlength: String(MAX), 'aria-labelledby': 'feedback-title', placeholder: 'Co zmienić, dodać albo naprawić?' });
  area.value = draft;
  const micLabel = el('span', { text: 'Podyktuj' });
  const mic = el('button', { type: 'button', class: 'btn btn-outline feedback-mic', 'aria-pressed': 'false' }, [icon('mic'), micLabel]);
  const error = el('p', { class: 'feedback-error', role: 'alert', hidden: '' });
  const send = el('button', { type: 'submit', class: 'btn btn-primary' }, [icon('send'), el('span', { text: 'Wyślij' })]);
  const close = el('button', { type: 'button', class: 'btn btn-outline', text: 'Zamknij' });
  const form = el('form', { class: 'modal-content feedback-form' }, [
    el('h2', { id: 'feedback-title', class: 'modal-title', text: 'Dodaj uwagę' }),
    area,
    ...(Speech ? [mic] : []),
    error,
    el('div', { class: 'feedback-actions' }, [close, send]),
  ]);
  const overlay = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'feedback-title' }, [form]);

  const say = text => {
    error.textContent = text || '';
    error.hidden = !text;
  };
  const sync = () => {
    draft = area.value;
    send.disabled = area.value.trim().length < 3;
  };
  const voice = Speech && dictation(area, (on, problem) => {
    mic.classList.toggle('listening', on);
    mic.setAttribute('aria-pressed', String(on));
    micLabel.textContent = on ? 'Słucham, stuknij, żeby skończyć' : 'Podyktuj';
    say(problem);
  });

  const finish = () => {
    voice?.drop();
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    released();
  };
  const onKey = e => { if (e.key === 'Escape') finish(); };

  area.addEventListener('input', sync);
  mic.addEventListener('click', () => voice.toggle());
  close.addEventListener('click', finish);
  overlay.addEventListener('click', e => { if (e.target === overlay) finish(); });
  document.addEventListener('keydown', onKey);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const body = area.value.trim();
    voice?.drop();
    mic.classList.remove('listening');
    micLabel.textContent = 'Podyktuj';
    say('');
    send.disabled = mic.disabled = area.disabled = true;
    const { error: failed } = await supabaseClient.from('feedback').insert({ body });
    mic.disabled = area.disabled = false;
    if (failed) {
      sync();
      say('Nie udało się wysłać. ' + friendlyError(failed));
      return;
    }
    draft = '';
    finish();
    showToast('Uwaga wysłana. Dzięki!');
  });

  document.body.appendChild(overlay);
  const released = closeOnBack(finish);
  sync();
  refreshIcons();
  area.focus({ preventScroll: true });
}

/* ----- Panel admina ----- */
const when = iso => new Date(iso).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const authorOf = note => note.profiles?.display_name || 'Ktoś';

function claudePrompt(note) {
  return `Uwaga do Czytanka od: ${authorOf(note)} (${when(note.created_at)})\n\n${note.body.trim()}\n\nZobacz w kodzie, jak to teraz działa, i zrób tę zmianę.`;
}

// Oficjalny link z wypełnionym poleceniem (code.claude.com/docs/en/web-quickstart, „Pre-fill sessions”). Tylko wkleja:
// wysyła dopiero admin. Treść idzie też do schowka, na wypadek gdyby aplikacja otworzyła się bez niej.
function claudeLink(note) {
  const text = claudePrompt(note);
  const link = el('a', {
    class: 'btn btn-primary btn-sm',
    href: `https://claude.ai/code?prompt=${encodeURIComponent(text)}&repositories=${encodeURIComponent(REPO)}`,
    target: '_blank',
    rel: 'noopener',
  }, [icon('sparkles'), el('span', { text: 'Do Claude’a' })]);
  link.addEventListener('click', () => {
    navigator.clipboard?.writeText(text).then(() => showToast('Treść jest też w schowku.'), () => {});
  });
  return link;
}

async function change(query, problem) {
  const { data, error } = await query.select('id');
  if (error || !data?.length) showToast(`${problem} ${error ? friendlyError(error) : 'Brak uprawnień admina.'}`);
  await loadFeedback();
}

function feedbackRow(note) {
  const done = !!note.done_at;
  const table = () => supabaseClient.from('feedback');
  return el('article', { class: 'feedback-row' }, [
    el('p', { class: 'feedback-meta' }, [el('strong', { text: authorOf(note) }), el('span', { text: when(note.created_at) })]),
    el('p', { class: 'feedback-body', text: note.body.trim() }),
    el('div', { class: 'feedback-tools' }, [
      ...(done ? [] : [claudeLink(note)]),
      actionButton(done ? 'undo-2' : 'check', done ? 'Przywróć' : 'Oznacz jako zrobione', () =>
        change(table().update({ done_at: done ? null : new Date().toISOString() }).eq('id', note.id), 'Nie udało się zapisać.')),
      actionButton('trash-2', 'Usuń uwagę', async () => {
        if (await ask({ title: 'Usunąć uwagę?' })) change(table().delete().eq('id', note.id), 'Nie udało się usunąć.');
      }),
    ]),
  ]);
}

export async function loadFeedback() {
  const list = document.getElementById('feedback-list');
  const { data, error } = await supabaseClient.from('feedback').select('id, body, created_at, done_at, profiles(display_name)').order('created_at', { ascending: false });
  if (error) {
    list.replaceChildren(el('div', { class: 'status-box', text: 'Nie udało się wczytać uwag. ' + friendlyError(error) }));
    return;
  }
  const open = data.filter(n => !n.done_at);
  const done = data.filter(n => n.done_at);
  const wasOpen = list.querySelector('details')?.open;
  const archive = done.length ? [el('details', { class: 'feedback-done', ...(wasOpen ? { open: '' } : {}) }, [
    el('summary', { text: `Zrobione (${done.length})` }), ...done.map(feedbackRow),
  ])] : [];
  list.replaceChildren(...(open.length ? open.map(feedbackRow) : [el('p', { class: 'card-intro', text: 'Nie ma nowych uwag.' })]), ...archive);
  refreshIcons();
}
