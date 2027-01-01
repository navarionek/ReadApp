/* ----------------- Wstecz zamyka okno, a nie ekran pod nim ----------------- */
// Otwarte okno dokłada do historii jeden wpis z tym samym adresem. Wstecz go zdejmuje i zamyka okno; gdy okno
// zamknie przycisk, wpis cofamy sami (chwilę później, bo zaraz po jednym oknie często otwiera się następne).
// main.js importuje ten plik jako pierwszy: nasz popstate ma ruszyć przed innymi i ich nie budzić.
const open = [];        // funkcje zamykające, na końcu okno z wierzchu
let returning = false;  // history.back() w drodze, a to działa z opóźnieniem

function sync() {
  if (returning) return;
  const marked = !!history.state?.dialog;
  if (open.length && !marked) history.pushState({ ...history.state, dialog: true }, '');
  else if (!open.length && marked) {
    returning = true;
    history.back();
  }
}

window.addEventListener('popstate', e => {
  if (returning) {
    returning = false;
    e.stopImmediatePropagation();
    sync();  // w międzyczasie mogło się otworzyć kolejne okno
    return;
  }
  if (!open.length) return;
  e.stopImmediatePropagation();
  open.pop()();
  setTimeout(sync, 0);
}, true);

// Kończy się, gdy wpis po zamkniętym oknie jest już zdjęty z historii (albo po 0,4 s)
export async function settled() {
  for (let i = 0; i < 40; i++) {
    await new Promise(resolve => setTimeout(resolve, 10));
    if (!returning && (open.length || !history.state?.dialog)) return;
  }
}

// Woła się przy otwarciu okna z funkcją, która je zamyka. Zwraca funkcję do wywołania, gdy okno się zamknęło.
export function closeOnBack(close) {
  open.push(close);
  sync();
  return () => {
    const at = open.indexOf(close);
    if (at < 0) return;
    open.splice(at, 1);
    setTimeout(sync, 0);
  };
}
