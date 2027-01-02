import { resetArchive } from './archive.js';
import { resetForm } from './form.js';
import { disablePush } from './push.js';
import { invalidateReads } from './data.js';
import { closeBookModal, resetShelfCaches } from './shelf.js';
import { AUTH_ONLY_SECTIONS, goTo } from './shell.js';
import { state } from './state.js';
import { resetStats } from './statsview.js';
import { supabaseClient } from './supabase.js';
import { displayNameOf, friendlyError, setHeaderName, showToast } from './ui.js';

/* ----------------- Auth & User handling ----------------- */
export async function handleGoogleLogin() {
  const redirectUrl = window.location.origin + window.location.pathname;
  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: redirectUrl },
  });
  if (error) {
    showToast('Błąd logowania: ' + friendlyError(error));
  }
}

// Odrzucone nowe konto: baza rzuca wyjątek, a Supabase wraca na stronę z błędem w adresie
export function showLoginRejection() {
  const params = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const description = params.get('error_description') || hash.get('error_description');
  if (!description) return;

  const box = document.getElementById('login-error');
  box.textContent = /Database error saving new user|nie ma dostępu/i.test(description)
    ? 'Ten adres nie ma dostępu do Czytanka. Poproś admina o dodanie Cię do listy.'
    : 'Nie udało się zalogować: ' + description;
  box.hidden = false;
  history.replaceState(null, '', window.location.pathname);
}

export async function handleLogout() {
  // Po wylogowaniu to urządzenie nie powinno dostawać powiadomień dla tego konta
  await disablePush({ quiet: true });
  const { error } = await supabaseClient.auth.signOut();
  if (error) {
    showToast('Błąd wylogowania: ' + friendlyError(error));
    return;
  }
  goTo('start');  // następne logowanie nie zaczyna się od ustawień
}

export function updateUI(user) {
  state.currentUser = user;
  document.getElementById('login-modal').hidden = !!user;
  AUTH_ONLY_SECTIONS.forEach(id => {
    document.getElementById(id).hidden = !user;
  });
  // Nazwa z Google tylko do czasu wczytania profilu (nie nadpisuj jej przy odświeżeniu tokenu)
  const header = document.getElementById('display-name');
  if (!user) setHeaderName('');
  else if (!header.textContent) setHeaderName(displayNameOf(user));

  if (!user) {
    state.hasData = false;
    state.isAdmin = false;
    state.viewAs = null;
    state.shelfUserId = null;
    state.shelfRows = [];
    state.shelfQueue = [];
    state.shelfPast = [];
    state.myQueue = [];
    state.startingFromQueue = null;
    state.readingNow = [];
    state.multipliers = [];
    invalidateReads();
    resetShelfCaches();
    closeBookModal();
    ['settings-admin', 'prize-banner', 'goal-card', 'view-as-banner', 'comment-news', 'wrapped-link'].forEach(id => {
      document.getElementById(id).hidden = true;
    });
    resetForm();
    document.getElementById('ranking-viz').replaceChildren();
    resetArchive();
    resetStats();
    document.querySelector('.nav-item[data-screen="statystyki"]').hidden = true;
  }
}
