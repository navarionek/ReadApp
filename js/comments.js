import { viewerId } from './admin.js';
import { ask } from './ask.js';
import { READ_FIELDS } from './data.js';
import { coverEl, openComments } from './shelf.js';
import { state } from './state.js';
import { supabaseClient } from './supabase.js';
import { el, friendlyError, icon, refreshIcons, showToast } from './ui.js';

/* ----------------- Komentarze pod książką ----------------- */
const MAX_LENGTH = 500;
const firstName = name => (name || '?').split(' ')[0];

function when(iso) {
  const d = new Date(iso);
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
  const time = d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
  if (days <= 0) return `dziś ${time}`;
  if (days === 1) return `wczoraj ${time}`;
  return d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' });
}

/* ----- Nowe komentarze: karta na Starcie ----- */
// Cudze komentarze z ostatnich 30 dni pod moimi książkami i w rozmowach, w których piszę. Co już widziane, pamięta
// telefon: ostatni komentarz obejrzany w oknie każdej książki. Powiadomienie push wysyła funkcja notify-comment.
const NEWS_DAYS = 30;
const seenKey = () => `comments-seen-${state.currentUser.id}`;

function readSeen() {
  try {
    return JSON.parse(localStorage.getItem(seenKey())) || {};
  } catch {
    return {};
  }
}

let news = [];  // [{ id, read_id, user_id, body, profiles, reads }] od najnowszego

function markSeen(bookId, comments) {
  if (state.viewAs) return;  // podgląd: ja tego nie czytam u siebie
  const last = Math.max(0, ...comments.map(c => c.id));
  const seen = readSeen();
  if (!last || seen[bookId] >= last) return;
  try { localStorage.setItem(seenKey(), JSON.stringify({ ...seen, [bookId]: last })); } catch { /* karta wróci przy następnym otwarciu */ }
  news = news.filter(c => c.read_id !== bookId || c.id > last);
  renderCommentNews();
}

function renderCommentNews() {
  const byBook = new Map();
  news.forEach(c => byBook.set(c.read_id, [...(byBook.get(c.read_id) || []), c]));
  document.getElementById('comment-news').hidden = !byBook.size;
  document.getElementById('comment-news-list').replaceChildren(...[...byBook.values()].map(list => {
    const [last] = list;
    const book = last.reads;
    const open = el('button', { type: 'button', class: 'reading-now-item' }, [
      coverEl(book, 'mini'),
      el('span', { class: 'reading-now-info' }, [
        el('span', { class: 'reading-now-title', text: book.title || 'bez tytułu' }),
        el('span', { class: 'reading-now-meta comment-news-text', text: `${firstName(last.profiles?.display_name)}: ${last.body}` }),
        ...(list.length > 1 ? [el('span', { class: 'reading-now-meta', text: `Nowych komentarzy: ${list.length}` })] : []),
      ]),
      el('span', { class: 'reading-now-chevron', 'aria-hidden': 'true' }, [icon('chevron-right')]),
    ]);
    open.addEventListener('click', () => openComments(book, open.querySelector('.book-cover')));
    return open;
  }));
  refreshIcons();
}

export async function loadCommentNews() {
  const me = state.currentUser?.id;
  if (!me) return;
  if (viewerId() !== me) {  // podgląd jako ktoś inny: to, co ta osoba widziała, wie tylko jej telefon
    news = [];
    renderCommentNews();
    return;
  }
  const { data, error } = await supabaseClient
    .from('book_comments')
    .select(`id, read_id, user_id, body, profiles(display_name), reads(${READ_FIELDS})`)
    .gte('created_at', new Date(Date.now() - NEWS_DAYS * 86400000).toISOString())
    .order('id', { ascending: false });
  if (error) {
    console.error('Error loading comment news:', error);
    return;
  }
  if (state.currentUser?.id !== me || viewerId() !== me) return;
  const seen = readSeen();
  const talking = new Set(data.filter(c => c.user_id === me).map(c => c.read_id));
  news = data.filter(c => c.reads && !c.reads.debug && c.user_id !== me && c.id > (seen[c.read_id] || 0) && (c.reads.user_id === me || talking.has(c.read_id)));
  renderCommentNews();
}

/* ----- Okno książki ----- */
// Sekcja komentarzy do jednej przeczytanej książki: lista i pole do dopisania własnego
export function commentsSection(book) {
  const me = viewerId();
  const title = el('h3', { class: 'bs-comments-title', text: 'Komentarze' });
  const list = el('ul', { class: 'bs-comments-list' });
  const section = el('section', { class: 'bs-comments', 'aria-label': 'Komentarze' }, [title, list]);
  if (!me || !book.id) return section;

  let comments = [];

  const render = () => {
    title.textContent = comments.length ? `Komentarze (${comments.length})` : 'Komentarze';
    list.replaceChildren(...(comments.length
      ? comments.map(c => {
          const canDelete = c.user_id === me || book.user_id === me;
          const remove = canDelete
            ? el('button', { type: 'button', class: 'bs-comment-del', 'aria-label': 'Usuń komentarz', title: 'Usuń komentarz' }, [icon('trash-2')])
            : null;
          remove?.addEventListener('click', () => removeComment(c));
          return el('li', { class: `bs-comment${c.user_id === me ? ' mine' : ''}` }, [
            el('div', { class: 'bs-comment-head' }, [
              el('strong', { text: c.user_id === me ? 'Ty' : firstName(c.profiles?.display_name) }),
              el('span', { class: 'bs-comment-when', text: when(c.created_at) }),
              ...(remove ? [remove] : []),
            ]),
            el('p', { class: 'bs-comment-body', text: c.body }),
          ]);
        })
      : [el('li', { class: 'bs-comments-empty', text: 'Jeszcze nikt nic nie napisał.' })]));
    refreshIcons();
  };

  async function removeComment(c) {
    if (!await ask({ title: 'Usunąć komentarz?', text: `„${c.body.length > 90 ? `${c.body.slice(0, 90).trim()}…` : c.body}”` })) return;
    const { data, error } = await supabaseClient.from('book_comments').delete().eq('id', c.id).select('id');
    if (error || !data?.length) {
      showToast('Nie udało się usunąć: ' + (error ? friendlyError(error) : 'brak uprawnień.'));
      return;
    }
    comments = comments.filter(x => x.id !== c.id);
    render();
  }

  async function load() {
    const { data, error } = await supabaseClient
      .from('book_comments')
      .select('id, user_id, body, created_at, profiles(display_name)')
      .eq('read_id', book.id)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true });
    if (error) {
      console.error('Error loading comments:', error);
      list.replaceChildren(el('li', { class: 'bs-comments-empty', text: 'Nie udało się wczytać komentarzy.' }));
      return;
    }
    comments = data || [];
    render();
    markSeen(book.id, comments);
  }

  const input = el('textarea', {
    class: 'plain-input bs-comment-input',
    rows: '2',
    maxlength: String(MAX_LENGTH),
    placeholder: 'Napisz komentarz…',
    'aria-label': 'Nowy komentarz',
  });
  const send = el('button', { type: 'submit', class: 'btn btn-primary btn-sm' }, [icon('send'), el('span', { text: 'Wyślij' })]);
  const form = el('form', { class: 'bs-comment-form' }, [input, send]);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const body = input.value.trim();
    if (!body) return;
    send.disabled = true;
    const { data, error } = await supabaseClient
      .from('book_comments')
      .insert({ read_id: book.id, body })
      .select('id, user_id, body, created_at, profiles(display_name)')
      .single();
    send.disabled = false;
    if (error) {
      showToast('Nie udało się dodać komentarza: ' + friendlyError(error));
      return;
    }
    input.value = '';
    comments.push(data);
    render();
  });
  section.appendChild(form);

  list.replaceChildren(el('li', { class: 'bs-comments-empty', text: 'Wczytuję…' }));
  load();
  return section;
}
