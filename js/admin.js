import { ask } from './ask.js';
import { closeOnBack } from './back.js';
import { confettiRain } from './confetti.js';
import { openInstall, remindInstall, setInstallReminder } from './install.js';
import { maybeShowDiscouragement } from './discourage.js';
import { actionButton, loadReads } from './data.js';
import { formatMultiplier, loadMultipliers, resetForm } from './form.js';
import { moveNavIndicator } from './navbar.js';
import { currentScreen, goTo, showScreen } from './shell.js';
import { closeRename, renderSettings } from './settings.js';
import { resetShelfCaches } from './shelf.js';
import { adminView, state } from './state.js';
import { supabaseClient } from './supabase.js';
import { currentYear, el, friendlyError, icon, refreshIcons, setHeaderName, showToast } from './ui.js';
import { saveYearGoal } from './yeargoal.js';

/* ----------------- Profile ----------------- */
// Awatar z konta Google trafia do profilu (widać go w rankingu); odświeżamy go, gdy ktoś zmienił zdjęcie.
// Baza przyjmuje tylko adresy googleusercontent.com, a błąd tu nie jest krytyczny.
async function syncAvatar(saved) {
  const meta = state.currentUser.user_metadata || {};
  const fresh = meta.avatar_url || meta.picture || null;
  if (!fresh || fresh === saved) return;
  const { error } = await supabaseClient.from('profiles').update({ avatar_url: fresh }).eq('id', state.currentUser.id);
  if (error) console.error('Error syncing avatar:', error);
}

/* ----------------- Własny kolor ----------------- */
// Akcenty ze style.css; w podglądzie jako ktoś inny zostaje kolor tej osoby
function paintMe(mine) {
  const color = state.viewAs?.color || mine;
  if (color) document.documentElement.style.setProperty('--me', color);
  else document.documentElement.style.removeProperty('--me');
}

function showMyColor(color) {
  const swatch = document.getElementById('color-swatch');
  swatch.style.background = color || '';
  swatch.dataset.color = color || '';  // od tego koloru startuje wybierak
  // Kolor idzie też do reszty apki (--me w style.css) i do pamięci, żeby był od pierwszej klatki
  paintMe(color);
  try {
    if (color) localStorage.setItem('myColor', color);
    else localStorage.removeItem('myColor');
  } catch { /* bez pamięci przeglądarki kolor pojawi się po wczytaniu profilu */ }
  renderSettings();
}

// color = null wraca do koloru automatycznego z palety
export async function saveMyColor(color) {
  const before = document.getElementById('color-swatch').dataset.color || null;
  showMyColor(color);
  const { error } = await supabaseClient.from('profiles').update({ color }).eq('id', state.currentUser.id);
  if (error) {
    showMyColor(before);
    showToast('Nie udało się zapisać koloru: ' + friendlyError(error));
    return;
  }
  await loadReads();
}

// Kolor kontrastowy; null = dobierany automatycznie z naprzeciwka kręgu barw
export async function saveMyPop(pop) {
  const before = state.myPop;
  state.myPop = pop;
  renderSettings();
  const { error } = await supabaseClient.from('profiles').update({ pop_color: pop }).eq('id', state.currentUser.id);
  if (!error) return;
  state.myPop = before;
  renderSettings();
  showToast('Nie udało się zapisać koloru: ' + friendlyError(error));
}

// Stawka na ten rok, a 0 dla osoby zaproszonej bez gry o pieniądze (pole w panelu admina)
async function fetchStakeToAccept() {
  const { data, error } = await supabaseClient.rpc('stake_to_accept');
  if (error) throw error;
  return data || 0;
}

// Pierwsze logowanie: nick i kolor (js/welcome.js). Zapis w jednym zapytaniu, błąd zostaje na ekranie powitania.
async function welcome(profile) {
  const { openWelcome } = await import('./welcome.js');
  // Kto wszedł bez akceptacji stawki w zaproszeniu, akceptuje ją tutaj
  const stake = profile.in_money_prize ? 0 : await fetchStakeToAccept();
  openWelcome({
    name: profile.display_name,
    color: profile.color,
    stake,
    save: async ({ name, color }) => {
      if (stake) {
        const { data: joined, error: stakeError } = await supabaseClient.rpc('accept_money_prize', { p_stake: stake });
        if (stakeError) throw stakeError;
        if (!joined) throw new Error('Stawka zmieniła się w międzyczasie. Odśwież stronę.');
      }
      const { error } = await supabaseClient.from('profiles')
        .update({ display_name: name, color, welcomed: true }).eq('id', state.currentUser.id);
      if (error) throw error;
      setInstallReminder(new Date());  // gdyby ktoś zamknął apkę przed instrukcją, zobaczy ją następnym razem
      setHeaderName(name);
      showMyColor(color);
      loadReads();
    },
    saveGoal: saveYearGoal,
    done: color => openInstall({ color, done: confettiRain }),
  });
}

// Wejścia tylko dla admina: kafel w ustawieniach i zakładka Statystyki. true = zakładka właśnie się pojawiła
function syncAdminEntries() {
  const shown = adminView();
  const tab = document.querySelector('.nav-item[data-screen="statystyki"]');
  const changed = tab.hidden === shown;
  document.getElementById('settings-admin').hidden = !shown;
  tab.hidden = !shown;
  if (changed) moveNavIndicator();
  return changed && shown;
}

export async function loadProfile() {
  const { data, error } = await supabaseClient
    .from('profiles')
    .select('display_name, is_admin, avatar_url, color, pop_color, welcomed, in_money_prize')
    .eq('id', state.currentUser.id)
    .maybeSingle();

  if (error) {
    console.error('Error loading profile:', error);
    return;
  }
  if (!data) return;

  setHeaderName(data.display_name);
  maybeShowDiscouragement(data.display_name);
  syncAvatar(data.avatar_url);
  state.myPop = data.pop_color;
  showMyColor(data.color);
  state.isAdmin = data.is_admin;
  if (!data.welcomed) welcome(data);
  else remindInstall(data.color);
  // Wejście prosto na #admin albo #wrapped: ekran pokazujemy (albo odświeżamy) dopiero, gdy wiadomo, czy to admin
  const newTab = syncAdminEntries();
  if (['admin', 'wrapped'].includes(currentScreen()) || (newTab && currentScreen() === 'statystyki')) showScreen(currentScreen());
  if (state.isAdmin && !document.getElementById('prize-year').value) {
    document.getElementById('prize-year').value = currentYear();
    loadPrizeIntoForm();
  }
  if (state.isAdmin) {
    loadMoneyPrizeList();
    renderMultiplierAdmin();
    loadAllowedEmails();
    refreshIcons();
  }
}

/* ----------------- Nagroda pieniężna: uczestnicy ----------------- */
export function showMoneyPrizeMessage(text, isError = false) {
  const msg = document.getElementById('money-prize-message');
  msg.textContent = text;
  msg.classList.toggle('error-msg', isError);
  msg.hidden = false;
}

export async function loadMoneyPrizeList() {
  const list = document.getElementById('money-prize-list');
  const { data, error } = await supabaseClient
    .from('profiles')
    .select('id, display_name, in_money_prize')
    .order('display_name');

  if (error) {
    list.replaceChildren(el('div', { class: 'status-box', text: 'Nie udało się wczytać kont. ' + friendlyError(error) }));
    return;
  }

  list.replaceChildren(...data.map(profile => {
    const checkbox = el('input', { type: 'checkbox' });
    checkbox.checked = profile.in_money_prize;
    checkbox.addEventListener('change', () => handleMoneyPrizeToggle(profile, checkbox));
    return el('label', { class: 'checkbox-label' }, [checkbox, el('span', { text: profile.display_name })]);
  }));
  updatePrizeSum();
}

export async function handleMoneyPrizeToggle(profile, checkbox) {
  const participates = checkbox.checked;
  checkbox.disabled = true;
  document.getElementById('money-prize-message').hidden = true;

  // Zmiana tylko przez funkcję w bazie, która sprawdza, czy wołający jest adminem
  const { error } = await supabaseClient.rpc('set_money_prize', { target: profile.id, participates });
  checkbox.disabled = false;

  if (error) {
    checkbox.checked = !participates;
    showMoneyPrizeMessage('Nie udało się zapisać: ' + friendlyError(error), true);
    return;
  }
  showMoneyPrizeMessage(`${profile.display_name}: ${participates ? 'bierze udział' : 'nie bierze udziału'} w nagrodzie pieniężnej.`);
  updatePrizeSum();
  await loadReads();
}

/* ----------------- Admin: mnożniki ----------------- */
export function showMultiplierMessage(text, isError = false) {
  const msg = document.getElementById('multiplier-message');
  msg.textContent = text;
  msg.classList.toggle('error-msg', isError);
  msg.hidden = false;
}

// Wspólna walidacja dla dodawania i edycji; zwraca null, jeśli dane są złe
export function readMultiplierInputs(labelInput, valueInput) {
  const label = labelInput.value.trim();
  const value = Number(valueInput.value);
  if (!label || label.length > 40) {
    showMultiplierMessage('Nazwa musi mieć od 1 do 40 znaków.', true);
    return null;
  }
  if (!(value > 0 && value <= 10)) {
    showMultiplierMessage('Wartość musi być większa od 0 i najwyżej 10.', true);
    return null;
  }
  return { label, value };
}

export function renderMultiplierAdmin() {
  const list = document.getElementById('multiplier-admin-list');
  if (!state.multipliers.length) {
    list.replaceChildren(el('div', { class: 'status-box', text: 'Brak mnożników. Dodaj pierwszy poniżej.' }));
    return;
  }

  list.replaceChildren(...state.multipliers.map(m => {
    const labelInput = el('input', { type: 'text', class: 'plain-input', maxlength: '40', 'aria-label': 'Nazwa mnożnika' });
    labelInput.value = m.label;
    const valueInput = el('input', { type: 'number', class: 'plain-input', min: '0.01', max: '10', step: '0.01', 'aria-label': 'Wartość mnożnika' });
    valueInput.value = formatMultiplier(m.value);

    const row = el('form', { class: 'multiplier-row' }, [
      labelInput,
      valueInput,
      el('button', { type: 'submit', class: 'btn btn-outline btn-icon', 'aria-label': 'Zapisz mnożnik', title: 'Zapisz' }, [icon('check')]),
      actionButton('trash-2', 'Usuń mnożnik', () => handleMultiplierDelete(m)),
    ]);
    row.addEventListener('submit', e => {
      e.preventDefault();
      handleMultiplierSave(m, labelInput, valueInput);
    });
    return row;
  }));
}

export async function handleMultiplierSave(m, labelInput, valueInput) {
  const values = readMultiplierInputs(labelInput, valueInput);
  if (!values) return;

  const { data, error } = await supabaseClient.from('multipliers').update(values).eq('id', m.id).select('id');
  if (error || !data?.length) {
    showMultiplierMessage('Nie udało się zapisać: ' + (error ? friendlyError(error) : 'brak uprawnień admina.'), true);
    return;
  }
  showMultiplierMessage(`Zapisano: ${formatMultiplier(values.value)}x ${values.label}.`);
  await loadMultipliers();
}

export async function handleMultiplierDelete(m) {
  if (!await ask({ title: 'Usunąć mnożnik?', text: `„${m.label}” (${formatMultiplier(m.value)}x) zniknie z formularza. Stare wpisy zachowają swój wynik.` })) return;

  const { data, error } = await supabaseClient.from('multipliers').delete().eq('id', m.id).select('id');
  if (error || !data?.length) {
    showMultiplierMessage('Nie udało się usunąć: ' + (error ? friendlyError(error) : 'brak uprawnień admina.'), true);
    return;
  }
  showMultiplierMessage(`Usunięto mnożnik „${m.label}”.`);
  await loadMultipliers();
}

export async function handleMultiplierAdd(e) {
  e.preventDefault();
  const labelInput = document.getElementById('new-multiplier-label');
  const valueInput = document.getElementById('new-multiplier-value');
  const values = readMultiplierInputs(labelInput, valueInput);
  if (!values) return;

  const { data, error } = await supabaseClient.from('multipliers').insert(values).select('id');
  if (error || !data?.length) {
    showMultiplierMessage('Nie udało się dodać: ' + (error ? friendlyError(error) : 'brak uprawnień admina.'), true);
    return;
  }
  e.target.reset();
  showMultiplierMessage(`Dodano: ${formatMultiplier(values.value)}x ${values.label}.`);
  await loadMultipliers();
}

/* ----------------- Admin: kto może się zalogować ----------------- */
export function showAllowedEmailMessage(text, isError = false) {
  const msg = document.getElementById('allowed-email-message');
  msg.textContent = text;
  msg.classList.toggle('error-msg', isError);
  msg.hidden = false;
}

// Na jakim etapie jest osoba z listy: [klasa koloru, ikona, tekst]
const shortDate = iso => new Date(iso).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' });
function inviteStatus(row, account) {
  if (account) return ['joined', 'circle-check', `Ma konto: ${account.display_name}, od ${shortDate(account.joined_at)}`];
  if (row.invite_token && !row.plays_prize) return ['waiting', 'hourglass', `Nie gra o pieniądze, jeszcze bez konta, zaproszenie z ${shortDate(row.invited_at)}`];
  if (row.prize_accepted_stake) return ['agreed', 'handshake', `Zgoda na ${zl(row.prize_accepted_stake)} (${shortDate(row.prize_accepted_at)}), jeszcze bez konta`];
  if (row.invite_token) return ['waiting', 'hourglass', `Jeszcze nie zaakceptowane, zaproszenie z ${shortDate(row.invited_at)}`];
  return ['waiting', 'minus', 'Bez zaproszenia'];
}

export async function loadAllowedEmails() {
  const list = document.getElementById('allowed-email-list');
  const [{ data, error: listError }, { data: accounts, error: accountsError }] = await Promise.all([
    supabaseClient.from('allowed_emails').select('email, invite_name, invite_token, invited_at, plays_prize, prize_accepted_stake, prize_accepted_at').order('email'),
    supabaseClient.rpc('invite_accounts'),
  ]);
  const error = listError || accountsError;
  if (error) {
    list.replaceChildren(el('div', { class: 'status-box', text: 'Nie udało się wczytać listy. ' + friendlyError(error) }));
    return;
  }
  const byEmail = new Map(accounts.map(a => [a.email, a]));
  // Najpierw zaproszenia w toku, potem osoby, które już mają konto
  const rows = data.map(row => ({ row, account: byEmail.get(row.email) })).sort((a, b) => !!a.account - !!b.account);
  list.replaceChildren(...rows.map(({ row, account }) => {
    const [tone, mark, text] = inviteStatus(row, account);
    return el('div', { class: 'invite-row' }, [
      el('div', { class: 'invite-who' }, [
        ...(row.invite_name ? [el('strong', { text: row.invite_name })] : []),
        el('span', { text: row.email }),
        el('span', { class: `invite-status ${tone}` }, [icon(mark), el('span', { text })]),
      ]),
      ...(account ? [] : [actionButton('send', row.invite_token ? 'Pokaż zaproszenie' : 'Zrób zaproszenie', () => openInvite(row))]),
      actionButton('trash-2', 'Usuń adres', () => handleAllowedEmailDelete(row.email)),
    ]);
  }));
  refreshIcons();
}

// Dopisuje adres do listy i zwraca token linku; null = nie wyszło (komunikat już pokazany)
async function createInvite(email, name, plays) {
  const { data, error } = await supabaseClient.rpc('create_invite', { p_email: email, p_name: name, p_plays: plays });
  if (error || !data) {
    showAllowedEmailMessage('Nie udało się zrobić zaproszenia: ' + friendlyError(error), true);
    return null;
  }
  return data;
}

export async function handleAllowedEmailAdd(e) {
  e.preventDefault();
  const form = e.target;
  const email = document.getElementById('new-allowed-email').value.trim().toLowerCase();
  const name = document.getElementById('new-allowed-name').value.trim();
  const plays = document.getElementById('new-allowed-plays').checked;
  if (!email || !name) return;

  const button = form.querySelector('button');
  button.disabled = true;
  const token = await createInvite(email, name, plays);
  button.disabled = false;
  if (!token) return;
  form.reset();
  showAllowedEmailMessage(`Dodano ${email}. Wyślij tej osobie link z zaproszeniem.`);
  showInviteDialog({ email, name, token, plays });
  await loadAllowedEmails();
}

// Adresy dodane przed zaproszeniami nie mają imienia ani linku: pytamy o imię i robimy je teraz
async function openInvite({ email, invite_name: name, invite_token: token, plays_prize: plays }) {
  if (token) {
    showInviteDialog({ email, name, token, plays });
    return;
  }
  const entered = await ask({ title: 'Kogo zapraszasz?', text: `Imię na zaproszeniu dla ${email}.`, input: 'Imię', yes: 'Dalej', no: 'Anuluj', sign: 'mail', danger: false });
  if (!entered) return;
  const fresh = await createInvite(email, entered, plays);
  if (!fresh) return;
  showInviteDialog({ email, name: entered, token: fresh, plays });
  await loadAllowedEmails();
}

function showInviteDialog({ email, name, token, plays }) {
  const link = new URL(`zaproszenie/#${token}`, window.location.origin + window.location.pathname).href;
  const copy = el('button', { type: 'button', class: 'btn btn-primary' }, [icon('copy'), el('span', { text: 'Kopiuj link' })]);
  const share = el('button', { type: 'button', class: 'btn btn-outline' }, [icon('share-2'), el('span', { text: 'Wyślij' })]);
  const preview = el('a', { class: 'btn btn-outline', href: link.replace('#', '?podglad#'), target: '_blank', rel: 'noopener' }, [icon('eye'), el('span', { text: 'Podgląd' })]);
  const close = el('button', { type: 'button', class: 'btn btn-outline', text: 'Zamknij' });
  // Link zostaje ten sam; bez zaznaczenia zaproszenie nie wspomina o stawce, a konto powstaje poza pulą
  const prize = el('input', { type: 'checkbox' });
  prize.checked = plays;
  prize.addEventListener('change', async () => {
    prize.disabled = true;
    const { data, error } = await supabaseClient.rpc('set_invite_prize', { p_email: email, p_plays: prize.checked });
    prize.disabled = false;
    if (error || !data) {
      prize.checked = !prize.checked;
      showToast('Nie udało się zapisać: ' + (error ? friendlyError(error) : 'ta osoba ma już konto albo nie ma jej na liście.'));
    }
    await loadAllowedEmails();
  });

  const finish = () => {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    released();
  };
  const onKey = e => { if (e.key === 'Escape') finish(); };
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(link);
      showToast('Skopiowano link.');
    } catch {
      showToast('Nie udało się skopiować; zaznacz link w okienku.');
    }
  });
  share.hidden = !navigator.share;
  share.addEventListener('click', () => {
    navigator.share({ title: 'Zaproszenie do Czytanka', url: link }).catch(() => {});  // zamknięcie okna systemu też odrzuca
  });
  close.addEventListener('click', finish);

  const overlay = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'invite-title' }, [
    el('div', { class: 'modal-content tv-link-modal' }, [
      el('div', { class: 'modal-icon' }, [icon('send')]),
      el('h2', { id: 'invite-title', class: 'modal-title', text: `Zaproszenie: ${name}` }),
      el('p', { text: 'Wyślij ten link. Otworzy się książka z tym imieniem na okładce, a w środku przycisk do logowania.' }),
      el('code', { class: 'tv-link', text: link }),
      el('p', { class: 'hint', text: 'Zalogować się można tylko kontem Google z podanym adresem.' }),
      el('label', { class: 'checkbox-label' }, [prize, el('span', { text: 'Gra o nagrodę pieniężną' })]),
      el('div', { class: 'tv-link-actions' }, [copy, share, preview, close]),
    ]),
  ]);
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', e => { if (e.target === overlay) finish(); });
  document.body.appendChild(overlay);
  const released = closeOnBack(finish);
  refreshIcons();
  copy.focus();
}

export async function handleAllowedEmailDelete(email) {
  if (!await ask({ title: 'Usunąć z listy?', text: `Link z zaproszeniem dla ${email} przestanie działać. Istniejące konto zostanie, ale nowe nie powstanie.` })) return;

  const { data, error } = await supabaseClient.from('allowed_emails').delete().eq('email', email).select('email');
  if (error || !data?.length) {
    showAllowedEmailMessage('Nie udało się usunąć: ' + (error ? friendlyError(error) : 'brak uprawnień admina.'), true);
    return;
  }
  showAllowedEmailMessage(`Usunięto ${email}.`);
  await loadAllowedEmails();
}

/* ----------------- Prize (nagroda roku) ----------------- */
// Pula = stawka × wszyscy grający, razem ze stawką zwycięzcy (decyzja właściciela). Kto nie wygra, płaci mu swoją.
export async function fetchStake(year) {
  const { data, error } = await supabaseClient
    .from('prizes')
    .select('stake')
    .eq('year', year)
    .maybeSingle();
  if (error) throw error;
  return data?.stake || 0;
}

export async function fetchMoneyPrizeParticipants() {
  const { data, error } = await supabaseClient
    .from('profiles')
    .select('id, display_name')
    .eq('in_money_prize', true)
    .order('display_name');
  if (error) throw error;
  return data;
}

const poolOf = (stake, players) => stake * players;
const peoplePl = n => (n === 1 ? '1 osoba' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? `${n} osoby` : `${n} osób`);
const zl = n => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')}\u00a0zł`;

export async function loadPrize() {
  try {
    const [stake, participants] = await Promise.all([fetchStake(currentYear()), fetchMoneyPrizeParticipants()]);
    const pool = poolOf(stake, participants.length);
    document.getElementById('prize-text').textContent = zl(pool);
    document.getElementById('prize-players-count').textContent = participants.length;
    const players = document.getElementById('prize-players');
    players.title = `W grze: ${peoplePl(participants.length)}`;
    players.setAttribute('aria-label', players.title);
    // Baner tylko dla uczestników nagrody pieniężnej (w podglądzie: dla podglądanej osoby)
    const takesPart = participants.some(p => p.id === viewerId());
    document.getElementById('prize-banner').hidden = !pool || participants.length < 2 || !takesPart;
  } catch (err) {
    // Baner zostaje taki, jaki był; nagroda nie jest krytyczna
    console.error('Error loading prize:', err);
  }
}

// Podgląd puli pod polem ze stawką, przeliczany podczas pisania i po zmianie listy grających
export function updatePrizeSum() {
  const stake = parseInt(document.getElementById('prize-stake').value, 10) || 0;
  const players = document.querySelectorAll('#money-prize-list input:checked').length;
  document.getElementById('prize-sum').textContent = stake > 0
    ? `W grze: ${peoplePl(players)}. W puli ${zl(poolOf(stake, players))}.`
    : '';
}

export function showPrizeMessage(text, isError = false) {
  const msg = document.getElementById('prize-message');
  msg.textContent = text;
  msg.classList.toggle('error-msg', isError);
  msg.hidden = false;
}

export async function loadPrizeIntoForm() {
  const year = parseInt(document.getElementById('prize-year').value, 10);
  if (!year) return;
  document.getElementById('prize-message').hidden = true;
  try {
    document.getElementById('prize-stake').value = (await fetchStake(year)) || '';
    updatePrizeSum();
  } catch (err) {
    showPrizeMessage('Nie udało się wczytać nagrody: ' + friendlyError(err), true);
  }
}

export async function handlePrizeSubmit(e) {
  e.preventDefault();
  if (!state.isAdmin) return;

  const year = parseInt(document.getElementById('prize-year').value, 10);
  const stake = parseInt(document.getElementById('prize-stake').value, 10) || 0;
  const btn = document.getElementById('prize-submit-btn');

  btn.disabled = true;
  try {
    // Puste pole = brak nagrody na ten rok
    const { data, error } = stake
      ? await supabaseClient.from('prizes').upsert({ year, stake }, { onConflict: 'year' }).select('year')
      : await supabaseClient.from('prizes').delete().eq('year', year).select('year');
    if (error) throw error;
    if (stake && !data?.length) throw new Error('Brak uprawnień admina.');

    showPrizeMessage(stake ? `Zapisano stawkę na ${year}: ${zl(stake)}.` : `Usunięto nagrodę na ${year}.`);
    await loadPrize();
  } catch (err) {
    console.error('Error saving prize:', err);
    showPrizeMessage('Nie udało się zapisać: ' + friendlyError(err), true);
  } finally {
    btn.disabled = false;
  }
}

// Rzuca błąd, gdy zapis się nie uda (pokazuje go formularz w ustawieniach)
export async function saveName(name) {
  const { error } = await supabaseClient.from('profiles').update({ display_name: name }).eq('id', state.currentUser.id);
  if (error) throw error;
  setHeaderName(name);
  loadReads();
}

/* ----------------- Podgląd jako inna osoba (admin) ----------------- */
// Apka wygląda tak jak u wybranej osoby: jej dane, kolory, przyciski i bez rzeczy dla admina. Kto patrzy, mówi
// viewerId(), a zalogowanym zostaje admin, więc zapisy zatrzymuje js/supabase.js.
let ownName = '';

export function viewerId() {
  return state.viewAs?.id || state.currentUser?.id || null;
}

export function setViewAs(profile) {
  if (!state.viewAs) ownName = document.getElementById('display-name').textContent;
  state.viewAs = profile && profile.id !== state.currentUser?.id ? profile : null;
  setHeaderName(state.viewAs ? state.viewAs.name : ownName);
  // Nic zaczętego nie przechodzi z jednej osoby na drugą
  state.shelfUserId = null;
  closeRename();
  state.readingNow = [];
  state.myQueue = [];
  resetForm();
  resetShelfCaches();
  syncAdminEntries();
  const banner = document.getElementById('view-as-banner');
  banner.hidden = !state.viewAs;
  document.getElementById('view-as-name').textContent = state.viewAs ? state.viewAs.name : '';
  paintMe(document.getElementById('color-swatch').dataset.color);
  renderSettings();  // kolory całej apki
  loadReads();
  goTo('start');
}
