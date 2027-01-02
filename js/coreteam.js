import { viewerId } from './admin.js';
import { loadReads } from './data.js';
import { loadShelf } from './shelf.js';
import { currentScreen } from './shell.js';
import { state } from './state.js';
import { supabaseClient } from './supabase.js';
import { friendlyError, showToast } from './ui.js';

/* ----------------- Core team ----------------- */
// Osoby z tabeli core_team mogą schować u siebie tych, którzy nie grają o pieniądze: w Rankingu i na Półce.
// To tylko widok: schowane osoby dalej mają swoje książki, punkty i odznaki.
// Kto jest w core teamie, to sprawa tej osoby: baza oddaje każdemu tylko jego wiersz, także adminowi.
export const TEAM_FIELDS = 'id, in_money_prize';
let players = new Map();  // id osoby → czy gra o pieniądze
let mine = null;          // mój wiersz z core_team; null = nie jestem w core teamie

export function rememberTeam(profiles) {
  players = new Map(profiles.map(p => [p.id, p.in_money_prize]));
}

// Błąd nie jest krytyczny: najwyżej widać wszystkich
export async function loadMyTeam() {
  const { data, error } = await supabaseClient.from('core_team').select('user_id, hides_outsiders').eq('user_id', state.currentUser.id).maybeSingle();
  if (error) console.error('Error loading my team:', error);
  else mine = data;
  syncTile();
}

export async function loadTeam() {
  const [{ data, error }] = await Promise.all([supabaseClient.from('profiles').select(TEAM_FIELDS), loadMyTeam()]);
  if (error) console.error('Error loading team:', error);
  else rememberTeam(data);
}

// Mój wiersz, gdy patrzę jako ja. W podglądzie innej osoby nie wiemy, kogo ona chowa, więc widać wszystkich
const myTeam = () => (mine && mine.user_id === state.currentUser?.id && viewerId() === mine.user_id ? mine : null);

// Siebie widać zawsze
export function isHidden(userId) {
  const me = myTeam();
  return !!me?.hides_outsiders && players.get(userId) === false && userId !== me.user_id;
}

/* ----- Kafel w ustawieniach ----- */
function syncTile() {
  const me = myTeam();
  const tile = document.getElementById('team-toggle');
  tile.hidden = !me;
  tile.setAttribute('aria-checked', String(!!me?.hides_outsiders));
  document.getElementById('team-switch').classList.toggle('on', !!me?.hides_outsiders);
}

export async function toggleTeam() {
  const me = myTeam();
  const tile = document.getElementById('team-toggle');
  if (!me || tile.disabled) return;
  tile.disabled = true;
  me.hides_outsiders = !me.hides_outsiders;
  syncTile();
  const shelfUser = state.shelfUserId;
  if (isHidden(shelfUser)) state.shelfUserId = null;  // Półka wraca na moją; od razu, bo można na nią wejść przed zapisem
  const { error } = await supabaseClient.from('core_team').update({ hides_outsiders: me.hides_outsiders }).eq('user_id', me.user_id);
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
