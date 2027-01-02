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
let results = [];              // [{ quiz_id, user_id, score, total, profiles }]
const contents = new Map();    // id → treść quizu (wczytywana przy otwarciu)
const sessions = new Map();    // id → przerwane podejście; wraca się do tego samego pytania
const waiting = new Map();     // id → obietnica gotowego quizu

const changed = () => document.dispatchEvent(new Event('quizzes-changed'));
const firstName = name => (name || '?').split(' ')[0];
const stale = quiz => Date.now() - new Date(quiz.requested_at) > WAIT_MS;
const isMaking = quiz => ['pending', 'working'].includes(quiz?.status) && !stale(quiz);

export async function loadQuizzes() {
  const [list, scores] = await Promise.all([
    supabaseClient.from('book_quizzes').select('id, title_key, author, status, requested_at').order('id'),
    supabaseClient.from('quiz_results').select('quiz_id, user_id, score, total, profiles(display_name)').order('id'),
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
const bestOf = (id, who) => results.filter(r => r.quiz_id === id && r.user_id === who).reduce(better, null);

function othersOf(id) {
  const best = new Map();
  results.filter(r => r.quiz_id === id && r.user_id !== viewerId()).forEach(r => best.set(r.user_id, better(best.get(r.user_id), r)));
  return [...best.values()].sort((a, b) => b.score / b.total - a.score / a.total);
}

/* ----- Wejście: kafel w oknie książki i po jej dodaniu ----- */
const canQuiz = book => !!book?.id && !book.unfinished && !book.debug && book.user_id === viewerId();

function invitation(quiz) {
  if (isMaking(quiz)) return 'Pytania właśnie się układają…';
  if (quiz?.status === 'unknown') return 'Claude nie zna tej książki na tyle dobrze.';
  if (quiz?.status !== 'ready') return 'Claude ułoży 10 pytań. Zajmie to około minuty.';
  if (sessions.has(quiz.id)) return 'Masz zaczęty quiz. Dokończ go.';
  const mine = bestOf(quiz.id, viewerId());
  if (mine) return `Twój najlepszy wynik: ${mine.score} z ${mine.total}`;
  const [rival] = othersOf(quiz.id);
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

  // Napisaną odpowiedź ocenia Claude (funkcja grade-answer). Kto odpowiedział na głos, ocenia się sam; tak samo,
  // gdy oceny nie ma (limit, brak internetu, podgląd jako inna osoba).
  open(q, done, check, grade) {
    const input = el('textarea', { class: 'qz-input', rows: '4', maxlength: '1500', placeholder: 'Napisz albo powiedz na głos…', 'aria-label': 'Twoja odpowiedź' });
    const box = el('div', { class: 'qz-open' }, [input]);
    const label = () => { check.textContent = input.value.trim() ? 'Sprawdź' : 'Pokaż odpowiedź'; };
    input.addEventListener('input', label);
    check.disabled = false;
    label();
    const model = () => el('div', { class: 'qz-model' }, [el('strong', { text: 'Przykładowa odpowiedź' }), el('p', { text: q.answer })]);

    const rateSelf = note => {
      const yes = el('button', { type: 'button', class: 'qz-btn', text: 'Tak' });
      const no = el('button', { type: 'button', class: 'qz-btn plain', text: 'Nie do końca' });
      const rate = el('div', { class: 'qz-rate' }, [el('p', { text: `${note}Twoja odpowiedź była o tym samym?` }), yes, no]);
      box.append(model(), rate);
      check.hidden = true;
      const finish = good => {
        rate.remove();
        done(good);
      };
      yes.addEventListener('click', () => finish(true));
      no.addEventListener('click', () => finish(false));
      rate.scrollIntoView({ block: 'end' });
    };

    check.addEventListener('click', async () => {
      const answer = input.value.trim();
      input.readOnly = true;
      if (!answer) {
        input.remove();
        rateSelf('');
        return;
      }
      check.disabled = true;
      check.textContent = 'Claude czyta…';
      const result = await grade(answer);
      if (!box.isConnected) return;  // quiz zamknięty w trakcie: pytanie czeka na powrót
      if (typeof result?.good !== 'boolean') {
        rateSelf(result?.reason === 'limit' ? 'Limit ocen na dziś się skończył, więc oceń to po swojemu. ' : 'Claude nie może teraz tego ocenić. ');
        return;
      }
      box.append(model());
      done(result.good, result.comment);
    });
    return [box];
  },
};

async function gradeAnswer(id, question, answer) {
  const { data, error } = await supabaseClient.functions.invoke('grade-answer', { body: { quiz_id: id, question, answer } });
  if (error) console.error('Grading failed:', error);
  return data;
}

// Dobra odpowiedź słowami, na liście do powtórki
function answerOf(q) {
  if (q.type === 'choice') return q.correct;
  if (q.type === 'truth') return q.correct ? 'Prawda' : 'Mit';
  if (q.type === 'order') return q.items.map((text, i) => `${i + 1}. ${text}`).join('\n');
  if (q.type === 'match') return q.pairs.map(p => `${p.left}: ${p.right}`).join('\n');
  return q.answer;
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
      play(id, content, sessions.get(id));
    } catch (err) {
      console.error('Quiz failed:', err);
      // P0001: odmowa z request_quiz (limit, nie ta książka), więc ponawianie nic nie da; w podglądzie tak samo
      const refused = err?.code === 'P0001' || state.viewAs;
      if (overlay.isConnected) showMessage(refused ? 'Nie teraz' : 'Nie wyszło', friendlyError(err), refused ? null : start);
    }
  }

  // session: { ids: numery pytań, at, good: [], repeat: powtórka błędnych, bez zapisu wyniku }
  function play(id, content, session = { ids: content.questions.map((_, i) => i), at: 0, good: [], repeat: false }) {
    sessions.set(id, session);
    if (session.at >= session.ids.length) {
      finish(id, content, session);
      return;
    }
    const q = content.questions[session.ids[session.at]];
    progress.replaceChildren(...session.ids.map((_, i) => el('i', { class: i < session.at ? (session.good[i] ? 'good' : 'bad') : i === session.at ? 'now' : '' })));
    const check = el('button', { type: 'button', class: 'qz-btn', text: 'Sprawdź' });
    check.disabled = true;

    // comment: ocena własnej odpowiedzi, zamiast wyjaśnienia do pytania
    const done = (good, comment) => {
      session.good[session.at] = good;
      main.querySelector('.qz-hint')?.remove();
      session.at += 1;  // zamknięcie po odpowiedzi nie pozwala poprawić tego samego pytania
      progress.children[session.at - 1].className = good ? 'good' : 'bad';
      const last = session.at >= session.ids.length;
      const next = button(last ? 'Zobacz wynik' : 'Dalej', () => play(id, content, session));
      foot.replaceChildren(el('div', { class: `qz-feedback ${good ? 'good' : 'bad'}` }, [
        el('div', { role: 'status' }, [
          el('strong', {}, [icon(good ? 'check' : 'x'), el('span', { text: good ? 'Dobrze!' : q.type === 'open' ? 'Jeszcze nie to' : 'Nie tym razem' })]),
          el('p', { text: comment || q.explain }),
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
      ...KIND_VIEWS[q.type](q, done, check, answer => gradeAnswer(id, session.ids[session.at], answer)),
    ], ['order', 'match', 'open'].includes(q.type) ? [check] : []);
  }

  async function finish(id, content, session) {
    sessions.delete(id);
    progress.replaceChildren();
    const total = session.ids.length;
    const score = session.good.filter(Boolean).length;
    const share = score / total;
    const before = bestOf(id, viewerId());
    const record = !session.repeat && before && share > before.score / before.total;
    const title = share === 1 ? 'Komplet!' : record ? 'Nowy rekord!' : share >= 0.8 ? 'Świetnie!' : share >= 0.5 ? 'Nieźle!' : 'Jest co odświeżyć';
    const wrong = session.ids.filter((_, i) => !session.good[i]);

    const friends = el('div', { class: 'qz-friends' });
    const drawFriends = () => {
      const list = othersOf(id);
      friends.hidden = !list.length;
      friends.replaceChildren(el('h3', { text: 'Inni, którzy to czytali' }), ...list.map(r => el('p', {}, [
        el('span', { text: firstName(r.profiles?.display_name) }), el('b', { text: `${r.score} z ${r.total}` }),
      ])));
    };
    drawFriends();

    const number = el('p', { class: 'qz-score' }, [el('b', { text: String(score) }), el('span', { text: ` z ${total}` })]);
    show(share >= 0.8 ? 't-pop' : 't-main', [
      el('div', { class: 'qz-result' }, [el('p', { class: 'qz-kind' }, [el('span', { text: session.repeat ? 'Powtórka' : 'Twój wynik' })]), number, heading(title, 'qz-title')]),
      el('section', { class: 'qz-card' }, [
        el('h3', { text: 'Książka w pigułce' }),
        el('p', { class: 'qz-gist', text: content.gist }),
        el('ol', { class: 'qz-pills' }, content.pills.map(text => el('li', { text }))),
      ]),
      ...(wrong.length ? [el('section', { class: 'qz-card' }, [
        el('h3', { text: 'Warto wrócić do' }),
        ...wrong.map(i => el('div', { class: 'qz-review' }, [
          el('p', { text: content.questions[i].question }),
          el('p', { class: 'qz-review-answer', text: answerOf(content.questions[i]) }),
        ])),
      ])] : []),
      friends,
      el('p', { class: 'qz-small', text: `Pytania do „${content.book || book.title}” ułożyła AI, więc mogą trafić się pomyłki. Quiz nie daje punktów w rankingu.` }),
    ], [
      ...(wrong.length ? [button('Powtórz błędne', () => play(id, content, { ids: wrong, at: 0, good: [], repeat: true }))] : []),
      button('Od nowa', () => play(id, content), wrong.length ? 'plain' : ''),
      button('Gotowe', close, 'plain'),
    ], true);

    if (share >= 0.8 && !einkEnabled()) {
      const box = number.getBoundingClientRect();
      confettiBurst(box.left + box.width / 2, box.top + box.height / 2, { count: 120, speed: 900, spread: Math.PI });
      if (share === 1) confettiRain(2500);
    }
    if (session.repeat || state.viewAs) return;
    const { error } = await supabaseClient.from('quiz_results').insert({ quiz_id: id, score, total });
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
