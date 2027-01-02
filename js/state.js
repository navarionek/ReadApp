// Wspólny stan aplikacji. Moduły zmieniają go przez `state.pole = …`, bo zaimportowanych
// zmiennych nie da się przypisywać z innych plików.
export const state = {
  currentUser: null,
  hasData: false,          // czy coś już jest pokazane (wtedy błąd odświeżenia nie czyści tabel)
  isAdmin: false,

  // Formularz
  multipliers: [],         // [{ id, label, value }]
  entryMode: 'finished',   // 'finished' albo 'started' (dodaj do „Teraz czytam”)
  finishing: null,         // { id, title, startedAt } gdy kończymy książkę z „Teraz czytam”
  finishPickedNew: false,  // ktoś świadomie wybrał „Inna książka” zamiast zaczętej

  badges: new Map(),       // zapisane odznaki bieżącego roku: userId → Set(badge_id)
  readingNow: [],          // zaczęte książki wszystkich: [{ id, user_id, title, started_at, page_count, profiles }]
  myQueue: [],             // moja lista „Do przeczytania”: [{ id, title, author }]
  startingFromQueue: null, // { id, title, author } gdy zaczynamy książkę z listy „Do przeczytania”
  yearGoals: null,         // mój cel na bieżący rok: userId → { books, set_at }; null = niewczytane
  myPop: null,             // mój kolor kontrastowy; null = dobierany automatycznie
  viewAs: null,            // { id, name, color, pop } albo null (podgląd jako inna osoba, admin)

  // Półka
  shelfUserId: null,       // czyja półka; null = moja (albo podglądanej osoby)
  shelfRows: [],
  shelfQueue: [],          // „Do przeczytania” osoby, której półkę oglądamy
  shelfPast: [],           // historyczna półka (past_reads) osoby, której półkę oglądamy

  // Statystyki i wyścig
  statsReaders: [],
  statsRows: [],
  statsView: null,         // rok pokazywany na Statystykach (js/statsview.js): { year, rows, readers, reading, t0, t1 }
  lastRanked: [],          // ostatni ranking: [{ key, name, points }] (do podsumowania po dodaniu książki)
  race: null,              // narysowany wykres: skale, elementy, serie
  raceFrame: null,         // id requestAnimationFrame
  raceProgress: 1,         // 0..1, jak daleko w roku jest animacja
  racePending: false,      // wejście na Statystyki przed wczytaniem danych
};

// Czy pokazywać rzeczy tylko dla admina. W podglądzie jako inna osoba nie, bo ona ich nie widzi.
export const adminView = () => state.isAdmin && !state.viewAs;
