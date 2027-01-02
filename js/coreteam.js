import { viewerId } from './admin.js';
import { loadReads } from './data.js';
import { loadShelf } from './shelf.js';
import { currentScreen } from './shell.js';
import { state } from './state.js';
import { supabaseClient } from './supabase.js';
import { friendlyError, showToast } from './ui.js';

/* ----------------- Core team ----------------- */
// Osoby z core_team w profilu mogą schować u siebie tych, którzy nie grają o pieniądze: w Rankingu i na Półce.
// To tylko widok: schowane osoby dalej mają swoje książki, punkty i odznaki.
export const TEAM_FIELDS = 'id, in_money_prize, core_team, hides_outsiders';
let team = new Map();  // id osoby → jej wiersz z profiles

export function rememberTeam(profiles) {
  team = new Map(profiles.map(p => [p.id, p]));
  syncTile();
}

// Błąd nie jest krytyczny: najwyżej widać wszystkich
export async function loadTeam() {
  const { data, error } = await supabaseClient.from('profiles').select(TEAM_FIELDS);
  if (error) console.error('Error loading team:', error);
  else rememberTeam(data);
}

// Liczy się osoba, która patrzy (w podglądzie admina: podglądana). Siebie widać zawsze.
export function isHidden(userId) {
  const viewer = team.get(viewerId());
  const person = team.get(userId);
  return !!(viewer?.core_team && viewer.hides_outsiders && person && !person.in_money_prize && userId !== viewerId());
}

/* ----- Kafel w ustawieniach ----- */
function syncTile() {
  const me = team.get(viewerId());
  const tile = document.getElementById('team-toggle');
  tile.hidden = !me?.core_team;
  tile.setAttribute('aria-checked', String(!!me?.hides_outsiders));
  document.getElementById('team-switch').classList.toggle('on', !!me?.hides_outsiders);
}

export async function toggleTeam() {
  const me = team.get(viewerId());
  const tile = document.getElementById('team-toggle');
  if (!me || tile.disabled) return;
  tile.disabled = true;
  me.hides_outsiders = !me.hides_outsiders;
  syncTile();
  const shelfUser = state.shelfUserId;
  if (isHidden(shelfUser)) state.shelfUserId = null;  // Półka wraca na moją; od razu, bo można na nią wejść przed zapisem
  const { error } = await supabaseClient.from('profiles').update({ hides_outsiders: me.hides_outsiders }).eq('id', me.id);
  tile.disabled = false;
  if (error) {
    me.hides_outsiders = !me.hides_outsiders;
    syncTile();
    state.shelfUserId = shelfUser;
    if (currentScreen() === 'polka') loadShelf();
    showToast('Nie udało się zapisać: ' + friendlyError(error));
    return;
  }
  if (currentScreen() === 'polka') loadShelf();
  await loadReads();
}
