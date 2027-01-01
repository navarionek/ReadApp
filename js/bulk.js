import { closeOnBack } from './back.js';
import { supabaseClient } from './supabase.js';
import { el, friendlyError, icon, refreshIcons, showToast } from './ui.js';

/* ----------------- Ustawienia: „Dodaj wiele książek” (Claude albo terminal) ----------------- */
// Klucz to zwykły token zalogowanej osoby: baza pozwala z nim na to samo co w aplikacji, a wygasa sam
// (najpóźniej po godzinie). Narzędzie i opis API: cli/.
const MIN_LEFT = 50 * 60;  // świeży klucz, gdy obecnemu zostało mniej niż 50 minut

async function freshKey() {
  let { data: { session }, error } = await supabaseClient.auth.getSession();
  if (!error && session && session.expires_at - Date.now() / 1000 < MIN_LEFT) {
    ({ data: { session }, error } = await supabaseClient.auth.refreshSession());
  }
  if (error) throw error;
  if (!session) throw new Error('Zaloguj się jeszcze raz.');
  return { key: session.access_token, until: new Date(session.expires_at * 1000) };
}

const claudePrompt = (key, until, guide) => `Dodaj moje przeczytane książki do Czytanka.

Najpierw przeczytaj instrukcję i trzymaj się jej: ${guide}
Klucz (CZYTANKO_KLUCZ, działa do ${until}): ${key}

Nie zgaduj dat, mnożników ani ocen. Przed dodaniem pokaż mi całą listę i poczekaj na moją zgodę.

Moje książki (tytuł, autor, liczba stron, data skończenia):
`;

export async function openBulkDialog() {
  let access;
  try {
    access = await freshKey();  // przed otwarciem okna: iPhone pozwala kopiować tylko bezpośrednio po stuknięciu
  } catch (err) {
    showToast('Nie udało się przygotować klucza: ' + friendlyError(err));
    return;
  }
  const until = access.until.toLocaleTimeString('pl', { hour: '2-digit', minute: '2-digit' });
  const guide = new URL('cli/instrukcja.txt', document.baseURI).href;

  const copyButton = (cls, iconName, label, text, done) => {
    const button = el('button', { type: 'button', class: `btn ${cls}` }, [icon(iconName), el('span', { text: label })]);
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(text);
        showToast(done);
      } catch {
        showToast('Przeglądarka nie pozwoliła skopiować.');
      }
    });
    return button;
  };
  const close = el('button', { type: 'button', class: 'btn btn-outline', text: 'Zamknij' });
  const overlay = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'bulk-title' }, [
    el('div', { class: 'modal-content tv-link-modal' }, [
      el('div', { class: 'modal-icon' }, [icon('library-big')]),
      el('h2', { id: 'bulk-title', class: 'modal-title', text: 'Dodaj wiele książek' }),
      el('p', { text: 'Skopiuj polecenie, wklej je do Claude Code na komputerze i dopisz pod nim swoje książki. Claude pokaże listę, a po Twojej zgodzie doda wszystko naraz.' }),
      el('p', { text: 'Wolisz bez Claude’a? W instrukcji jest program do terminala, który wczytuje plik CSV.' }),
      el('p', { class: 'hint', text: `Klucz działa do ${until}. Kto go ma, może do tego czasu zmieniać Twoje książki, więc nie wysyłaj go nikomu.` }),
      el('div', { class: 'tv-link-actions' }, [
        copyButton('btn-primary', 'sparkles', 'Kopiuj dla Claude’a', claudePrompt(access.key, until, guide), 'Skopiowano. Wklej w Claude Code i dopisz książki.'),
        copyButton('btn-outline', 'key-round', 'Kopiuj sam klucz', access.key, `Skopiowano klucz. Działa do ${until}.`),
        el('a', { class: 'btn btn-outline', href: guide, target: '_blank', rel: 'noopener' }, [icon('file-text'), el('span', { text: 'Instrukcja' })]),
        close,
      ]),
    ]),
  ]);

  const finish = () => {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    released();
  };
  const onKey = e => { if (e.key === 'Escape') finish(); };
  close.addEventListener('click', finish);
  overlay.addEventListener('click', e => { if (e.target === overlay) finish(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(overlay);
  const released = closeOnBack(finish);
  refreshIcons();
  close.focus({ preventScroll: true });
}
