import { setViewAs, viewerId } from './admin.js';
import { closeOnBack } from './back.js';
import { nameColor } from './cover.js';
import { tint } from './look.js';
import { avatar } from './ranking.js';
import { state } from './state.js';
import { supabaseClient } from './supabase.js';
import { el, friendlyError, refreshIcons, showToast } from './ui.js';

/* ----------------- Wybór osoby do podglądu (admin) ----------------- */
// Otwiera go przytrzymanie napisu „Czytanko”. Dla pozostałych napis zachowuje się jak zwykle.
const HOLD = 500;
const SLOP = 10;  // drżenie palca; większy ruch to przewijanie

export function initViewAs() {
  const title = document.querySelector('.app-title');
  let timer = null;
  let from = null;
  const drop = () => clearTimeout(timer);
  title.addEventListener('pointerdown', e => {
    drop();
    if (!state.isAdmin || e.button) return;
    from = e;
    timer = setTimeout(() => {
      navigator.vibrate?.(15);
      openViewAs();
    }, HOLD);
  });
  title.addEventListener('pointermove', e => { if (from && Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) > SLOP) drop(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(type => title.addEventListener(type, drop));
  title.addEventListener('contextmenu', e => { if (state.isAdmin) e.preventDefault(); });
}

async function openViewAs() {
  const { data, error } = await supabaseClient.from('profiles').select('id, display_name, color, pop_color, avatar_url').order('display_name');
  if (error) {
    showToast('Nie udało się wczytać osób. ' + friendlyError(error));
    return;
  }
  if (document.querySelector('.view-as-dialog')) return;
  const me = state.currentUser.id;
  const people = data.map(p => ({ key: p.id, name: p.display_name, avatarUrl: p.avatar_url, color: p.color || nameColor(p.display_name), pop: p.pop_color }))
    .sort((a, b) => (b.key === me) - (a.key === me));  // ja na początku
  const colors = new Map(people.map(p => [p.key, p.color]));
  const chips = people.map(p => {
    const active = p.key === viewerId();
    const chip = tint(el('button', { type: 'button', class: `shelf-person${active ? ' active' : ''}`, 'aria-pressed': String(active) }, [
      avatar(p, colors),
      el('span', { text: p.key === me ? 'Ja' : p.name }),
    ]), p.color);
    chip.addEventListener('click', () => {
      finish();
      if (!active) setViewAs({ id: p.key, name: p.name, color: p.color, pop: p.pop });
    });
    return chip;
  });
  const close = el('button', { type: 'button', class: 'btn btn-outline', text: 'Zamknij' });
  const overlay = el('div', { class: 'modal view-as-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'view-as-title' }, [
    el('div', { class: 'modal-content' }, [
      el('h2', { id: 'view-as-title', class: 'modal-title', text: 'Zobacz jako' }),
      el('div', { class: 'view-as-people' }, chips),
      close,
    ]),
  ]);
  const finish = () => {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    released();
  };
  const onKey = e => { if (e.key === 'Escape') finish(); };
  close.addEventListener('click', finish);
  // Puszczenie palca po przytrzymaniu też bywa kliknięciem; zamyka dopiero nowe dotknięcie tła
  overlay.addEventListener('pointerdown', e => { if (e.target === overlay) overlay.addEventListener('click', c => { if (c.target === overlay) finish(); }, { once: true }); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(overlay);
  const released = closeOnBack(finish);
  refreshIcons();
  chips.find(c => c.classList.contains('active'))?.focus({ preventScroll: true });
}
