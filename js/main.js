import './back.js';  // pierwszy: jego popstate ma ruszyć przed innymi
import { handleAllowedEmailAdd, handleMultiplierAdd, handlePrizeSubmit, loadPrizeIntoForm, loadProfile, setViewAs, updatePrizeSum } from './admin.js';
import { handleGoogleLogin, handleLogout, showLoginRejection, updateUI } from './auth.js';
import { toggleTeam } from './coreteam.js';
import { openFeedbackDialog } from './feedback.js';
import { initSettings } from './settings.js';
import { playStartIntro, renderStartWall } from './coverwall.js';
import { loadReads } from './data.js';
import { syncCoverDither } from './dither.js';
import { syncEinkToggle, toggleEink } from './eink.js';
import { flickerLogoSoon } from './logo.js';
import { initLook } from './look.js';
import { initNavIndicator } from './navbar.js';
import { initPageKeys } from './pagekeys.js';
import { handleFinishPick, handleQueuePick, loadMultipliers, resetForm, setEntryMode, setFormStep, todayInputValue } from './form.js';
import { openInstall } from './install.js';
import { handleNotifyToggle, syncPushSubscription } from './push.js';
import { initRipple } from './ripple.js';
import { closeBookModal, initShelfSearch, loadShelf, openLinkedBook, openPastEditor } from './shelf.js';
import { swipeDown } from './swipedown.js';
import { initSwipeTabs } from './swipetabs.js';
import { currentScreen, goTo, setTheme, showScreen, toggleSettings, toggleTheme } from './shell.js';
import { state } from './state.js';
import { playRace } from './stats.js';
import { initStatsTips } from './statsview.js';
import { supabaseClient } from './supabase.js';
import { openBulkDialog } from './bulk.js';
import { openTvLinkDialog, startTv } from './tv.js';
import { currentYear } from './ui.js';
import { initViewAs } from './viewas.js';
import { initWrappedLink } from './wrapped.js';

/* ----------------- Init ----------------- */
window.addEventListener('DOMContentLoaded', () => {
  // Telewizor z prywatnym linkiem: sam widok TV, bez logowania i reszty apki
  const tvToken = new URLSearchParams(window.location.search).get('tv');
  if (tvToken) {
    startTv(tvToken);
    return;
  }

  // Podgląd rankingu na zmyślonych danych: też bez logowania i bazy
  if (new URLSearchParams(window.location.search).get('podglad') === 'ranking') {
    import('./sample.js').then(m => m.showSampleRanking());
    return;
  }

  // Podgląd powitania nowej osoby (z podglądu zaproszenia): niczego nie zapisuje
  const sampleName = new URLSearchParams(window.location.search).get('powitanie');
  if (sampleName) {
    history.replaceState(null, '', window.location.pathname);
    import('./welcome.js').then(m => m.openWelcome({ name: sampleName.slice(0, 30), done: color => openInstall({ color, preview: true }) }));
  }

  // Powiadomienie o komentarzu otwiera konkretną książkę, ale dopiero po wczytaniu logowania (niżej)
  let linkedBook = Number(new URLSearchParams(window.location.search).get('ksiazka')) || null;
  if (linkedBook) history.replaceState(null, '', window.location.pathname + window.location.hash);

  document.getElementById('google-login-btn').addEventListener('click', handleGoogleLogin);
  document.getElementById('logout-btn').addEventListener('click', handleLogout);
  document.getElementById('theme-toggle').addEventListener('click', toggleTheme);
  initSettings();
  document.getElementById('feedback-btn').addEventListener('click', openFeedbackDialog);
  document.getElementById('bulk-btn').addEventListener('click', openBulkDialog);
  document.getElementById('tv-link-btn').addEventListener('click', openTvLinkDialog);
  document.getElementById('settings-admin').addEventListener('click', () => goTo('admin'));
  document.getElementById('settings-btn').addEventListener('click', toggleSettings);
  document.querySelectorAll('.type-card').forEach(btn => btn.addEventListener('click', () => {
    if (btn.dataset.mode === 'past') {
      openPastEditor();  // własny ekran edytora, formularz zostaje na wyborze rodzaju
      return;
    }
    setEntryMode(btn.dataset.mode);
    setFormStep('fields');
    document.getElementById(document.getElementById('title-group').hidden ? 'pages' : 'title').focus({ preventScroll: true });
  }));
  document.getElementById('type-back').addEventListener('click', () => {
    if (history.state?.step === 'fields') history.back();
    else if (state.finishing) resetForm();
    else setFormStep('type');
  });
  document.getElementById('finish-pick').addEventListener('change', handleFinishPick);
  document.getElementById('queue-pick').addEventListener('change', handleQueuePick);
  document.getElementById('book-modal-close').addEventListener('click', closeBookModal);
  const bookModal = document.getElementById('book-modal');
  swipeDown(bookModal, bookModal.querySelector('.book-modal-content'), swipe => closeBookModal({ swipe }));
  bookModal.addEventListener('click', e => {
    if (e.target.id === 'book-modal') closeBookModal();  // kliknięcie w tło
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || document.querySelector('.book-editor')) return;  // edycja nad oknem zamyka się pierwsza
    closeBookModal();
  });
  document.getElementById('started-date').value = todayInputValue();
  document.getElementById('started-date').max = todayInputValue();
  window.addEventListener('hashchange', () => showScreen(currentScreen()));
  // Kliknięcie „Dodaj” w menu zawsze otwiera pusty formularz, także w trakcie kończenia książki
  document.querySelector('.nav-item[data-screen="dodaj"]').addEventListener('click', () => {
    if (state.finishing) resetForm();
  });
  initRipple();
  initNavIndicator();
  initSwipeTabs();
  flickerLogoSoon();
  initLook();
  showScreen(currentScreen());
  document.getElementById('prize-form').addEventListener('submit', handlePrizeSubmit);
  document.getElementById('prize-stake').addEventListener('input', updatePrizeSum);
  document.getElementById('prize-year').addEventListener('change', loadPrizeIntoForm);
  document.getElementById('multiplier-add-form').addEventListener('submit', handleMultiplierAdd);
  document.getElementById('allowed-email-form').addEventListener('submit', handleAllowedEmailAdd);
  showLoginRejection();
  document.getElementById('race-play').addEventListener('click', playRace);
  document.getElementById('notify-toggle').addEventListener('click', handleNotifyToggle);
  document.getElementById('eink-toggle').addEventListener('click', () => toggleEink(() => {
    renderStartWall();
    syncCoverDither();
  }));
  document.getElementById('team-toggle').addEventListener('click', toggleTeam);
  syncEinkToggle();
  syncCoverDither();
  initPageKeys();
  initViewAs();
  initWrappedLink();
  initShelfSearch();
  initStatsTips();
  document.getElementById('view-as-exit').addEventListener('click', () => setViewAs(null));

  document.querySelectorAll('.current-year').forEach(span => { span.textContent = currentYear(); });

  // Klasę motywu ustawia już skrypt w <head>, tu tylko ikona
  setTheme(document.documentElement.classList.contains('dark-mode'));

  if ('serviceWorker' in navigator) {
    // Nowa wersja SW przejęła stronę: przeładuj, żeby wczytać nowy kod.
    // Przy pierwszej instalacji (brak poprzedniego SW) nie ma czego przeładowywać.
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      // Dopiero co otwarta apka ma już nowe pliki (sw.js zawsze pyta serwer): bez drugiego startu na oczach
      if (performance.now() < 15000) return;
      reloading = true;
      window.location.reload();
    });

    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js')
        .catch(err => console.warn('SW registration failed:', err));
    });
  }

  // PWA wznowione z tła nie przeładowuje strony: sprawdź nową wersję i odśwież wpisy
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    navigator.serviceWorker?.getRegistration().then(reg => reg?.update());
    if (state.currentUser) loadReads();
  });

  const onSession = session => {
    const user = session?.user || null;
    // Odświeżenie tokenu co godzinę też tu trafia, dane przeładowujemy tylko przy zmianie usera
    const userChanged = (user?.id || null) !== (state.currentUser?.id || null);
    // Po włączeniu apki na Starcie: intro ze ścianą okładek (karty chowa, zanim się pokażą)
    if (user && userChanged && currentScreen() === 'start') playStartIntro();
    document.documentElement.classList.remove('intro-pending');  // intro już schowało apkę albo nie rusza
    updateUI(user);
    // setTimeout: nie wołamy Supabase wewnątrz callbacka auth (zalecenie supabase-js, unika deadlocka)
    if (user && userChanged) {
      setTimeout(() => {
        loadMultipliers();
        loadProfile();
        loadReads();
        syncPushSubscription();
        if (linkedBook) openLinkedBook(linkedBook);
        else if (currentScreen() === 'polka') loadShelf();
        linkedBook = null;
      }, 0);
    }
  };

  // Zaraz po otwarciu apki na telefonie sieć bywa jeszcze nieczynna. Supabase nie może wtedy odświeżyć logowania
  // i zgłasza brak osoby, choć jej sesja dalej jest zapisana: próbujemy chwilę, zanim pokażemy okno logowania.
  const sessionSaved = () => {
    try {
      return Object.keys(localStorage).some(k => k.startsWith('sb-') && k.endsWith('-auth-token'));
    } catch {
      return false;
    }
  };
  const recover = async (tries = 4) => {
    await new Promise(resolve => setTimeout(resolve, 700));
    if (state.currentUser) return;  // w międzyczasie się udało
    const { data } = await supabaseClient.auth.getSession().catch(() => ({ data: null }));
    if (state.currentUser) return;
    if (data?.session || tries <= 1 || !sessionSaved()) onSession(data?.session);
    else recover(tries - 1);
  };

  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (event === 'INITIAL_SESSION' && !session && sessionSaved()) recover();
    else onSession(session);
  });
});
