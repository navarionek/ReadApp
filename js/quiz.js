import { viewerId } from './admin.js';
import { closeOnBack } from './back.js';
import { confettiBurst, confettiRain } from './confetti.js';
import { einkEnabled } from './eink.js';
import { coverEl } from './shelf.js';
import { state } from './state.js';
import { supabaseClient } from './supabase.js';
import { normalizeTitle } from '../supabase/functions/_shared/logic.js';
import { el, friendlyError, icon, refreshIcons, showToast } from './ui.js';

/* ----------------- Quiz po przeczytanej książce ----------------- */
// Pytania układa Claude na serwerze (funkcja make-quiz), raz na książkę, i zostają w bazie dla każdego, kto ją
// skończył. Apka tylko zamawia quiz (request_quiz, tam są limity), czeka na niego i go pokazuje.
// Wynik nie daje punktów do rankingu.
const WAIT_MS = 4 * 60 * 1000;  // tyle samo czeka baza, zanim pozwoli zamówić jeszcze raz
const MAX_TRIES = 5;             // ile razy Claude sprawdzi jedną odpowiedź otwartą
const THEMES = ['t-main', 't-pale', 't-pop', 't-deep', 't-light'];
const KINDS = {
  choice: 'Wybierz odpowiedź',
  truth: 'Prawda czy mit?',
  order: 'Ułóż w kolejności',
  match: 'Połącz w pary',
  open: 'Własnymi słowami',
};
const WAITING = [
  'Przypominam sobie, o czym to było',
  'Wybieram to, co warto zapamiętać',
  'Wymyślam błędne odpowiedzi, które brzmią mądrze',
  'Sprawdzam, czy na pewno tak jest w książce',
  'Zbieram całość w pigułkę',
];

let quizzes = [];              // [{ id, title_key, author, status, requested_at }], bez treści
let results = [];              // [{ quiz_id, user_id, mode: 'all' | 'open', score, total, profiles }]
const contents = new Map();    // id → treść quizu (wczytywana przy otwarciu)
const sessions = new Map();    // `${id}:${mode}` → przerwane podejście; wraca się do tego samego pytania
const waiting = new Map();     // id → obietnica gotowego quizu

const changed = () => document.dispatchEvent(new Event('quizzes-changed'));
const firstName = name => (name || '?').split(' ')[0];
const stale = quiz => Date.now() - new Date(quiz.requested_at) > WAIT_MS;
const isMaking = quiz => ['pending', 'working'].includes(quiz?.status) && !stale(quiz);

export async function loadQuizzes() {
  const [list, scores] = await Promise.all([
    supabaseClient.from('book_quizzes').select('id, title_key, author, status, requested_at').order('id'),
    supabaseClient.from('quiz_results').select('quiz_id, user_id, mode, score, total, profiles(display_name)').order('id'),
  ]);
  if (list.error || scores.error) {
    console.error('Error loading quizzes:', list.error || scores.error);
    return;
  }
  quizzes = list.data || [];
  results = scores.data || [];
  changed();
}

// Ten sam wybór co w request_quiz: zgodny tytuł, a autor zgodny albo nieznany
function quizOf(book) {
  const title = normalizeTitle(book.title) || (book.title || '').trim().toLowerCase();
  const author = normalizeTitle(book.author);
  const found = quizzes.filter(q => {
    const other = normalizeTitle(q.author);
    return q.title_key === title && (!author || !other || author === other);
  });
  return found.find(q => q.status === 'ready') || found[0] || null;
}

const better = (a, b) => (!a || b.score / b.total > a.score / a.total ? b : a);
const bestOf = (id, who, mode) => results.filter(r => r.quiz_id === id && r.user_id === who && r.mode === mode).reduce(better, null);

function othersOf(id, mode) {
  const best = new Map();
  results.filter(r => r.quiz_id === id && r.mode === mode && r.user_id !== viewerId()).forEach(r => best.set(r.user_id, better(best.get(r.user_id), r)));
  return [...best.values()].sort((a, b) => b.score / b.total - a.score / a.total);
}

/* ----- Wejście: kafel w oknie książki i po jej dodaniu ----- */
const canQuiz = book => !!book?.id && !book.unfinished && !book.debug && book.user_id === viewerId();

function invitation(quiz) {
  if (isMaking(quiz)) return 'Pytania właśnie się układają…';
  if (quiz?.status === 'unknown') return 'Claude nie zna tej książki na tyle dobrze.';
  if (quiz?.status !== 'ready') return 'Claude ułoży 10 pytań, w tym 3 otwarte. Zajmie to około minuty.';
  if (sessions.has(`${quiz.id}:all`) || sessions.has(`${quiz.id}:open`)) return 'Masz zaczęty quiz. Dokończ go.';
  const mine = bestOf(quiz.id, viewerId(), 'all') || bestOf(quiz.id, viewerId(), 'open');
  if (mine) return `Twój najlepszy wynik: ${mine.score} z ${mine.total}`;
  const [rival] = othersOf(quiz.id, 'all');
  return rival ? `${firstName(rival.profiles?.display_name)} ma ${rival.score} z ${rival.total}. Przebijesz?` : 'Gotowy. Zajmie ci kilka minut.';
}

// table: 'reads' albo 'past_reads'. before: co zrobić, zanim quiz się otworzy (np. zamknąć okno pod spodem)
export function quizTile(book, table = 'reads', before = () => {}) {
  if (!canQuiz(book)) return null;
  const note = el('span', { class: 'quiz-tile-note' });
  const tile = el('button', { type: 'button', class: 'quiz-tile' }, [
    el('span', { class: 'quiz-tile-icon', 'aria-hidden': 'true' }, [icon('brain')]),
    el('span', { class: 'quiz-tile-text' }, [el('strong', { text: 'Quiz z tej książki' }), note]),
    icon('chevron-right'),
  ]);
  const update = () => { note.textContent = invitation(quizOf(book)); };
  const onChange = () => {
    update();
    if (!tile.isConnected) document.removeEventListener('quizzes-changed', onChange);
  };
  document.addEventListener('quizzes-changed', onChange);
  update();
  tile.addEventListener('click', () => {
    before();
    openQuiz(book, table);
  });
  return tile;
}

/* ----- Zamawianie i czekanie ----- */
async function fetchContent(id) {
  if (!contents.has(id)) {
    const { data, error } = await supabaseClient.from('book_quizzes').select('content').eq('id', id).single();
    if (error) throw error;
    contents.set(id, data.content);
  }
  return contents.get(id);
}

// Sprawdza co 3 s, także po zamknięciu quizu: wtedy o gotowym mówi powiadomienie na dole ekranu
function waitFor(id, title) {
  if (!waiting.has(id)) {
    waiting.set(id, (async () => {
      const until = Date.now() + WAIT_MS;
      while (Date.now() < until) {
        await new Promise(resolve => setTimeout(resolve, 3000));
        const { data } = await supabaseClient.from('book_quizzes').select('id, title_key, author, status, requested_at').eq('id', id).maybeSingle();
        if (!data || ['pending', 'working'].includes(data.status)) continue;
        quizzes = [...quizzes.filter(q => q.id !== id), data];
        if (data.status === 'ready' && !document.querySelector(`.quiz[data-quiz="${id}"]`)) showToast(`Quiz z „${title}” jest gotowy.`);
        return data.status;
      }
      return 'failed';
    })().finally(() => {
      waiting.delete(id);
      changed();
    }));
  }
  return waiting.get(id);
}

/* ----- Pytania: każde zwraca treść i mówi, kiedy jest odpowiedź ----- */
function shuffled(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Układanka nie może wyjść od razu ułożona
function mixed(list) {
  let out = shuffled(list);
  while (out.length > 1 && out.every((x, i) => x === list[i])) out = shuffled(list);
  return out;
}

const option = (text, mark = '') => el('button', { type: 'button', class: 'qz-option' }, [
  el('span', { class: 'qz-mark', text: mark, 'aria-hidden': 'true' }),
  el('span', { text }),
]);

function settle(node, good) {
  node.classList.add(good ? 'good' : 'bad');
  node.querySelector('.qz-mark').replaceChildren(icon(good ? 'check' : 'x'));
  node.appendChild(el('span', { class: 'sr-only', text: good ? '(dobra odpowiedź)' : '(błędna odpowiedź)' }));
}

function pickOne(labels, correct, done) {
  const nodes = labels.map((text, i) => option(text, labels.length > 2 ? 'ABCDE'[i] : ''));
  nodes.forEach((node, i) => node.addEventListener('click', () => {
    nodes.forEach(n => { n.disabled = true; });
    settle(nodes[correct], true);
    if (i !== correct) settle(node, false);
    nodes.forEach(n => { if (!n.matches('.good, .bad')) n.classList.add('faded'); });
    done(i === correct);
  }));
  return nodes;
}

const KIND_VIEWS = {
  choice(q, done) {
    const labels = shuffled([q.correct, ...q.wrong]);
    return [el('div', { class: 'qz-options' }, pickOne(labels, labels.indexOf(q.correct), done))];
  },

  truth(q, done) {
    return [el('div', { class: 'qz-options two' }, pickOne(['Prawda', 'Mit'], q.correct ? 0 : 1, done))];
  },

  order(q, done, check) {
    const picked = [];
    const nodes = new Map(mixed(q.items).map(text => [text, option(text)]));
    const draw = () => {
      nodes.forEach((node, text) => {
        const at = picked.indexOf(text);
        node.querySelector('.qz-mark').textContent = at < 0 ? '' : String(at + 1);
        node.classList.toggle('picked', at >= 0);
        node.setAttribute('aria-pressed', String(at >= 0));
      });
      check.disabled = picked.length < q.items.length;
    };
    nodes.forEach((node, text) => node.addEventListener('click', () => {
      const at = picked.indexOf(text);
      if (at < 0) picked.push(text);
      else picked.splice(at, 1);
      draw();
    }));
    const box = el('div', { class: 'qz-options' }, [...nodes.values()]);
    draw();
    check.addEventListener('click', () => {
      // Po sprawdzeniu lista stoi we właściwej kolejności
      box.replaceChildren(...q.items.map((text, i) => {
        const node = option(`${i + 1}. ${text}`);
        node.disabled = true;
        settle(node, picked[i] === text);
        return node;
      }));
      done(q.items.every((text, i) => picked[i] === text));
    });
    return [el('p', { class: 'qz-hint', text: 'Stukaj po kolei, od pierwszego do ostatniego.' }), box];
  },

  match(q, done, check) {
    const given = new Map();  // lewa strona → wybrana prawa
    let active = q.pairs[0].left;
    const lefts = new Map(q.pairs.map((p, i) => [p.left, el('button', { type: 'button', class: 'qz-left' }, [el('b', { text: String(i + 1) }), el('span', { text: p.left })])]));
    const rights = new Map(mixed(q.pairs.map(p => p.right)).map(text => [text, option(text)]));
    const ownerOf = right => [...given.keys()].find(left => given.get(left) === right);
    const draw = () => {
      q.pairs.forEach(p => {
        lefts.get(p.left).classList.toggle('active', p.left === active);
        lefts.get(p.left).classList.toggle('picked', given.has(p.left));
        lefts.get(p.left).setAttribute('aria-pressed', String(p.left === active));
      });
      rights.forEach((node, text) => {
        const owner = ownerOf(text);
        node.querySelector('.qz-mark').textContent = owner ? String(q.pairs.findIndex(p => p.left === owner) + 1) : '';
        node.classList.toggle('picked', !!owner);
      });
      check.disabled = given.size < q.pairs.length;
    };
    lefts.forEach((node, left) => node.addEventListener('click', () => {
      active = left;
      draw();
    }));
    rights.forEach((node, text) => node.addEventListener('click', () => {
      const owner = ownerOf(text);
      if (owner) {
        given.delete(owner);
        active = owner;
      } else if (active) {
        given.set(active, text);
        active = q.pairs.map(p => p.left).find(left => !given.has(left)) ?? null;
      }
      draw();
    }));
    const box = el('div', { class: 'qz-match' }, [
      el('div', { class: 'qz-lefts' }, [...lefts.values()]),
      el('div', { class: 'qz-options' }, [...rights.values()]),
    ]);
    draw();
    check.addEventListener('click', () => {
      box.replaceChildren(el('div', { class: 'qz-options' }, q.pairs.map(p => {
        const node = el('div', { class: 'qz-option' }, [
          el('span', { class: 'qz-mark', 'aria-hidden': 'true' }),
          el('span', {}, [el('strong', { text: p.left }), el('span', { text: p.right })]),
        ]);
        settle(node, given.get(p.left) === p.right);
        return node;
      })));
      done(q.pairs.every(p => given.get(p.left) === p.right));
    });
    return [el('p', { class: 'qz-hint', text: 'Stuknij opis, który pasuje do zaznaczonego hasła.' }), box];
  },

  // Odpowiedź ocenia Claude (funkcja grade-answer). Po ocenie można pisać dalej i sprawdzić jeszcze raz, do MAX_TRIES
  // prób; raz zdobyty punkt zostaje. Gdy Claude nie może ocenić (limit, brak internetu, podgląd jako inna osoba),
  // pytanie da się pominąć i nie liczy się do wyniku. draft żyje w podejściu, więc przetrwa zamknięcie quizu.
  open(q, done, check, { skip, grade, draft, last }) {
    const input = el('textarea', { class: 'qz-input', rows: '5', maxlength: '1500', placeholder: 'Napisz własnymi słowami…', 'aria-label': 'Twoja odpowiedź' });
    const verdict = el('div', { role: 'status' });
    const box = el('div', { class: 'qz-open' }, [input, verdict]);
    let busy = false;
    let failed = null;  // powód, dla którego ostatniej oceny nie ma
    input.value = draft.text;

    const buttons = () => {
      const left = MAX_TRIES - draft.tries;
      const text = input.value.trim();
      input.readOnly = busy || left <= 0;
      check.hidden = left <= 0 || failed === 'limit';
      check.disabled = busy || !text || text === draft.checked;
      check.textContent = busy ? 'Claude czyta…' : failed ? 'Spróbuj jeszcze raz' : draft.tries ? 'Sprawdź ponownie' : 'Sprawdź';
      skip.disabled = busy;
      skip.textContent = draft.tries ? (last ? 'Zobacz wynik' : 'Dalej') : failed ? 'Pomiń' : 'Nie wiem';
      // Wyróżniony jest przycisk, który teraz ma największy sens
      const goOn = draft.earned || check.hidden;
      skip.classList.toggle('plain', !goOn);
      check.classList.toggle('plain', !!goOn);
    };
    const draw = () => {
      const left = MAX_TRIES - draft.tries;
      const parts = [];
      if (draft.tries) {
        const title = draft.good ? 'Dobrze!' : draft.earned ? 'Punkt już masz' : 'Jeszcze nie to';
        const tries = left > 1 ? `Możesz pisać dalej. Zostały ${left} próby.` : left ? 'Możesz pisać dalej. Została 1 próba.' : 'To była ostatnia próba.';
        parts.push(el('div', { class: `qz-feedback ${draft.earned ? 'good' : 'bad'}` }, [
          el('strong', {}, [icon(draft.earned ? 'check' : 'pencil'), el('span', { text: title })]),
          el('p', { text: draft.comment }),
          el('p', { class: 'qz-small', text: tries }),
        ]));
      }
      if (failed) {
        parts.push(el('p', { class: 'qz-note', text: (failed === 'limit' ? 'Limit ocen na dziś się skończył.' : 'Claude nie może teraz tego ocenić.') + (draft.tries ? '' : ' Pominięte pytanie nie liczy się do wyniku.') }));
      }
      verdict.replaceChildren(...parts);
      refreshIcons();
      buttons();
    };

    input.addEventListener('input', () => {
      draft.text = input.value;
      buttons();
    });
    skip.addEventListener('click', () => {
      if (draft.tries) done(draft.earned, draft.comment, true);
      else done(failed ? null : false);
    });
    check.addEventListener('click', async () => {
      const text = input.value.trim();
      busy = true;
      buttons();
      const result = await grade(text, draft.comment);
      busy = false;
      if (typeof result?.good === 'boolean') {
        failed = null;
        Object.assign(draft, { tries: draft.tries + 1, checked: text, good: result.good, earned: draft.earned || result.good, comment: result.comment });
      } else {
        failed = result?.reason === 'limit' ? 'limit' : 'error';
      }
      if (!box.isConnected) return;  // quiz zamknięty w trakcie: ocena czeka w draft
      draw();
      verdict.scrollIntoView({ block: 'nearest' });
    });
    draw();
    return [box];
  },
};

async function gradeAnswer(id, question, answer, previous) {
  const { data, error } = await supabaseClient.functions.invoke('grade-answer', { body: { quiz_id: id, question, answer, previous } });
  if (error) console.error('Grading failed:', error);
  return data;
}

// Dobra odpowiedź słowami, na liście do powtórki
function answerOf(q) {
  if (q.type === 'choice') return q.correct;
  if (q.type === 'truth') return q.correct ? 'Prawda' : 'Mit';
  if (q.type === 'order') return q.items.map((text, i) => `${i + 1}. ${text}`).join('\n');
  if (q.type === 'match') return q.pairs.map(p => `${p.left}: ${p.right}`).join('\n');
  return '';
}

/* ----- Ekran quizu ----- */
export async function openQuiz(book, table = 'reads') {
  if (document.querySelector('.quiz')) return;
  const closeBtn = el('button', { type: 'button', class: 'qz-close', 'aria-label': 'Zamknij quiz', title: 'Zamknij quiz' }, [icon('x')]);
  const progress = el('div', { class: 'qz-progress', 'aria-hidden': 'true' });
  const main = el('div', { class: 'qz-main' });
  const foot = el('div', { class: 'qz-foot' });
  const overlay = el('div', { class: 'quiz t-main', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Quiz: ${book.title}` }, [
    el('div', { class: 'qz-top' }, [progress, closeBtn]), main, foot,
  ]);
  const opener = document.activeElement;

  const close = () => {
    document.removeEventListener('keydown', onKey, true);
    document.body.classList.remove('qz-lock');
    overlay.remove();
    released();
    opener?.focus?.({ preventScroll: true });
    changed();
  };
  const onKey = e => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();  // okno książki pod spodem zostaje
    close();
  };
  closeBtn.addEventListener('click', close);
  document.addEventListener('keydown', onKey, true);
  document.body.appendChild(overlay);
  document.body.classList.add('qz-lock');
  const released = closeOnBack(close);

  // Nowa plansza: motyw, treść, dół; fokus na nagłówku, żeby czytnik ekranu przeczytał pytanie
  function show(theme, children, footer = [], rays = false) {
    overlay.className = `quiz ${theme}${rays ? ' rays' : ''}`;
    main.replaceChildren(el('div', { class: 'qz-page' }, children));
    foot.replaceChildren(...footer);
    main.scrollTop = 0;
    refreshIcons();
    main.querySelector('h2')?.focus({ preventScroll: true });
  }
  const heading = (text, cls = 'qz-question') => el('h2', { class: cls, tabindex: '-1', text });
  const button = (text, onClick, cls = '') => {
    const node = el('button', { type: 'button', class: `qz-btn ${cls}`.trim(), text });
    node.addEventListener('click', onClick);
    return node;
  };

  function showMessage(title, text, again) {
    progress.replaceChildren();
    show('t-pale', [el('div', { class: 'qz-wait' }, [el('div', { class: 'qz-wait-cover' }, [coverEl(book, 'large')]), heading(title, 'qz-title'), el('p', { class: 'qz-lead', text })])],
      again ? [button('Spróbuj jeszcze raz', again)] : [button('Zamknij', close)]);
  }

  function showWaiting() {
    const line = el('p', { class: 'qz-lead', text: WAITING[0] });
    const marks = ['?', '!', '?'].map(mark => el('span', { class: 'qz-sticker', 'aria-hidden': 'true', text: mark }));
    show('t-main', [el('div', { class: 'qz-wait' }, [
      el('div', { class: 'qz-wait-cover busy' }, [coverEl(book, 'large'), ...marks]),
      heading('Układam pytania', 'qz-title'),
      line,
      el('p', { class: 'qz-small', text: 'To zajmuje około minuty. Możesz zamknąć, dam znać, gdy quiz będzie gotowy.' }),
    ])], [], true);
    let at = 0;
    const timer = setInterval(() => {
      if (!line.isConnected) {
        clearInterval(timer);
        return;
      }
      at = (at + 1) % WAITING.length;
      line.textContent = WAITING[at];
    }, 6000);
  }

  async function start() {
    try {
      let quiz = quizOf(book);
      let id = quiz?.id;
      let status = quiz?.status;
      if (!['ready', 'unknown'].includes(status)) {
        showWaiting();
        if (!isMaking(quiz)) {
          const { data, error } = await supabaseClient.rpc('request_quiz', { p_table: table, p_id: book.id });
          if (error) throw error;
          id = data;
          const { data: fresh } = await supabaseClient.from('book_quizzes').select('id, title_key, author, status, requested_at').eq('id', id).single();
          if (fresh) quizzes = [...quizzes.filter(q => q.id !== id), fresh];
          status = fresh?.status;
        }
        overlay.dataset.quiz = id;
        if (!['ready', 'unknown'].includes(status)) status = await waitFor(id, book.title);
      }
      if (!overlay.isConnected) return;
      overlay.dataset.quiz = id;
      if (status === 'failed') {
        showMessage('Nie wyszło', 'Nie udało się ułożyć pytań. Spróbuj za chwilę jeszcze raz.', start);
        return;
      }
      const content = await fetchContent(id);
      if (!overlay.isConnected) return;
      if (status === 'unknown') {
        showMessage('Tej nie znam', `Claude nie zna tej książki na tyle, żeby uczciwie o nią pytać. ${content?.gist || ''}`.trim());
        return;
      }
      choose(id, content);
    } catch (err) {
      console.error('Quiz failed:', err);
      // P0001: odmowa z request_quiz (limit, nie ta książka), więc ponawianie nic nie da; w podglądzie tak samo
      const refused = err?.code === 'P0001' || state.viewAs;
      if (overlay.isConnected) showMessage(refused ? 'Nie teraz' : 'Nie wyszło', friendlyError(err), refused ? null : start);
    }
  }

  // Wybór: cały quiz albo same pytania otwarte. Każdy tryb pamięta swoje przerwane podejście i swój wynik.
  function choose(id, content) {
    progress.replaceChildren();
    const all = content.questions.map((_, i) => i);
    const open = all.filter(i => content.questions[i].type === 'open');
    const option = (mode, ids, mark, name, about) => {
      const begun = sessions.get(`${id}:${mode}`);
      const best = bestOf(id, viewerId(), mode);
      const status = begun ? `Dokończ: ${begun.at + 1} z ${begun.ids.length}` : best ? `Twój najlepszy wynik: ${best.score} z ${best.total}` : '';
      const node = el('button', { type: 'button', class: 'qz-pick' }, [
        el('span', { class: 'quiz-tile-icon', 'aria-hidden': 'true' }, [icon(mark)]),
        el('span', { class: 'quiz-tile-text' }, [el('strong', { text: name }), el('span', { class: 'quiz-tile-note', text: about }), status && el('b', { text: status })].filter(Boolean)),
        icon('chevron-right'),
      ]);
      node.addEventListener('click', () => play(id, content, begun || newSession(mode, ids)));
      return node;
    };
    show('t-main', [el('div', { class: 'qz-wait' }, [
      el('div', { class: 'qz-wait-cover' }, [coverEl(book, 'large')]),
      heading('Jak gramy?', 'qz-title'),
      el('div', { class: 'qz-picks' }, [
        option('all', all, 'list-checks', 'Cały quiz', `${all.length} pytań, w tym otwarte: ${open.length}`),
        option('open', open, 'pencil', 'Tylko otwarte', `Pytania: ${open.length}. Piszesz własnymi słowami, a Claude ocenia.`),
      ]),
    ])], [], true);
  }

  // good: true, false albo null (pominięte, poza wynikiem). notes: komentarze Claude do odpowiedzi otwartych.
  // repeat: powtórka błędnych, bez zapisu wyniku.
  const newSession = (mode, ids, repeat = false) => ({ mode, ids, at: 0, good: [], notes: [], drafts: {}, repeat });

  function play(id, content, session) {
    sessions.set(`${id}:${session.mode}`, session);
    if (session.at >= session.ids.length) {
      finish(id, content, session);
      return;
    }
    const markOf = good => (good === null ? 'skipped' : good ? 'good' : 'bad');
    const index = session.ids[session.at];
    const q = content.questions[index];
    progress.replaceChildren(...session.ids.map((_, i) => el('i', { class: i < session.at ? markOf(session.good[i]) : i === session.at ? 'now' : '' })));
    const check = el('button', { type: 'button', class: 'qz-btn', text: 'Sprawdź' });
    check.disabled = true;
    const skip = el('button', { type: 'button', class: 'qz-btn plain', text: 'Nie wiem' });

    const last = session.at + 1 >= session.ids.length;
    // comment: co Claude napisał o odpowiedzi otwartej; seen: już to widać, więc od razu następne pytanie
    const done = (good, comment, seen = false) => {
      session.good[session.at] = good;
      session.notes[session.at] = comment;
      main.querySelector('.qz-hint')?.remove();
      main.querySelector('.qz-input')?.setAttribute('readonly', '');
      session.at += 1;  // zamknięcie po odpowiedzi nie pozwala poprawić tego samego pytania
      if (seen) {
        play(id, content, session);
        return;
      }
      progress.children[session.at - 1].className = markOf(good);
      const next = button(last ? 'Zobacz wynik' : 'Dalej', () => play(id, content, session));
      foot.replaceChildren(el('div', { class: `qz-feedback ${markOf(good)}` }, [
        el('div', { role: 'status' }, [
          el('strong', {}, [icon(good === null ? 'skip-forward' : good ? 'check' : 'x'), el('span', { text: good === null ? 'Pominięte' : good ? 'Dobrze!' : q.type === 'open' ? 'Jeszcze nie to' : 'Nie tym razem' })]),
          el('p', { text: good === null ? 'To pytanie nie liczy się do wyniku.' : comment || q.explain }),
        ]),
        next,
      ]));
      refreshIcons();
      next.focus({ preventScroll: true });
      main.querySelector(good ? '.good' : '.bad')?.scrollIntoView({ block: 'nearest' });
    };

    show(THEMES[session.at % THEMES.length], [
      el('p', { class: 'qz-kind' }, [el('span', { text: KINDS[q.type] }), el('span', { class: 'qz-count', text: `${session.at + 1} z ${session.ids.length}` })]),
      heading(q.question),
      ...KIND_VIEWS[q.type](q, done, check, {
        skip,
        last,
        grade: (answer, previous) => gradeAnswer(id, index, answer, previous),
        draft: session.drafts[session.at] ??= { text: '', tries: 0, checked: '', good: false, earned: false, comment: '' },
      }),
    ], q.type === 'open' ? [check, skip] : ['order', 'match'].includes(q.type) ? [check] : []);
  }

  async function finish(id, content, session) {
    const { mode } = session;
    sessions.delete(`${id}:${mode}`);
    progress.replaceChildren();
    const total = session.good.filter(g => g !== null).length;
    if (!total) {
      showMessage('Bez wyniku', 'Tym razem żadna odpowiedź nie została oceniona.');
      return;
    }
    const score = session.good.filter(Boolean).length;
    const share = score / total;
    const before = bestOf(id, viewerId(), mode);
    const record = !session.repeat && before && share > before.score / before.total;
    const title = share === 1 ? 'Komplet!' : record ? 'Nowy rekord!' : share >= 0.8 ? 'Świetnie!' : share >= 0.5 ? 'Nieźle!' : 'Jest co odświeżyć';
    const wrong = session.ids.filter((_, i) => session.good[i] === false);
    // Przy pytaniu otwartym to, co napisał Claude: wzorcowej odpowiedzi nie pokazujemy
    const review = i => (content.questions[i].type === 'open' ? session.notes[session.ids.indexOf(i)] || content.questions[i].explain : answerOf(content.questions[i]));

    const friends = el('div', { class: 'qz-friends' });
    const drawFriends = () => {
      const list = othersOf(id, mode);
      friends.hidden = !list.length;
      friends.replaceChildren(el('h3', { text: 'Inni, którzy to czytali' }), ...list.map(r => el('p', {}, [
        el('span', { text: firstName(r.profiles?.display_name) }), el('b', { text: `${r.score} z ${r.total}` }),
      ])));
    };
    drawFriends();

    const number = el('p', { class: 'qz-score' }, [el('b', { text: String(score) }), el('span', { text: ` z ${total}` })]);
    show(share >= 0.8 ? 't-pop' : 't-main', [
      el('div', { class: 'qz-result' }, [el('p', { class: 'qz-kind' }, [el('span', { text: session.repeat ? 'Powtórka' : mode === 'open' ? 'Pytania otwarte' : 'Twój wynik' })]), number, heading(title, 'qz-title')]),
      el('section', { class: 'qz-card' }, [
        el('h3', { text: 'Książka w pigułce' }),
        el('p', { class: 'qz-gist', text: content.gist }),
        el('ol', { class: 'qz-pills' }, content.pills.map(text => el('li', { text }))),
      ]),
      ...(wrong.length ? [el('section', { class: 'qz-card' }, [
        el('h3', { text: 'Warto wrócić do' }),
        ...wrong.map(i => el('div', { class: 'qz-review' }, [
          el('p', { text: content.questions[i].question }),
          el('p', { class: 'qz-review-answer', text: review(i) }),
        ])),
      ])] : []),
      friends,
      el('p', { class: 'qz-small', text: `Pytania do „${content.book || book.title}” ułożyła AI, więc mogą trafić się pomyłki. Quiz nie daje punktów w rankingu.` }),
    ], [
      ...(wrong.length ? [button('Powtórz błędne', () => play(id, content, newSession(mode, wrong, true)))] : []),
      button('Zagraj znowu', () => choose(id, content), wrong.length ? 'plain' : ''),
      button('Gotowe', close, 'plain'),
    ], true);

    if (share >= 0.8 && !einkEnabled()) {
      const box = number.getBoundingClientRect();
      confettiBurst(box.left + box.width / 2, box.top + box.height / 2, { count: 120, speed: 900, spread: Math.PI });
      if (share === 1) confettiRain(2500);
    }
    if (session.repeat || state.viewAs) return;
    const { error } = await supabaseClient.from('quiz_results').insert({ quiz_id: id, score, total, mode });
    if (error) {
      showToast('Nie udało się zapisać wyniku. ' + friendlyError(error));
      return;
    }
    await loadQuizzes();
    drawFriends();
  }

  start();
}

// Po wylogowaniu i przy zmianie osoby w podglądzie
export function resetQuizzes() {
  sessions.clear();
}
