/* ----------------- Quiz po książce: o co prosimy i co przyjmujemy ----------------- */
// Używa tego tylko funkcja make-quiz. Osobny plik bez zależności, żeby dało się go sprawdzić poza serwerem.

export const SYSTEM = `Układasz quiz dla kogoś, kto właśnie skończył książkę. Quiz ma pomóc poukładać sobie w głowie to, co z niej zostaje: najważniejsze myśli, związki między nimi i to, co z nich wynika. To nie jest kartkówka sprawdzająca, czy ktoś czytał.

Najpierw ustal, co to za książka. Tytuł wpisał człowiek, więc może mieć literówkę albo być tytułem polskiego wydania zagranicznej książki, a autora może brakować. Poszukaj w internecie, gdy książka jest nowa lub mało znana, gdy pasuje więcej niż jedna albo gdy nie masz pewności co do treści. Dobrze znane książki nie wymagają szukania.

Pytaj wyłącznie o to, co na pewno jest w tej książce. Jeśli po szukaniu znasz tylko opis z okładki, ustaw known na false, questions i pills zostaw puste, a w gist napisz jednym zdaniem, czego zabrakło. Uczciwe „nie znam jej wystarczająco” jest lepsze niż pytanie oparte na domyśle.

Dziesięć pytań, w kolejności, w jakiej książka prowadzi czytelnika:
- trzy typu choice: jedna bezsprzecznie dobra odpowiedź i trzy błędne, wiarygodne i podobnej długości co dobra,
- dwa typu truth: zdanie, które jest prawdą albo popularnym nieporozumieniem co do tej książki (raz prawda, raz fałsz),
- jedno typu order: cztery wydarzenia albo kroki rozumowania, podane we właściwej kolejności, która wynika z książki,
- jedno typu match: cztery pary, np. pojęcie i jego znaczenie albo postać i to, co nią kieruje,
- na końcu trzy typu open, na które odpowiada się własnymi słowami, w dwóch lub trzech zdaniach. Każde dotyczy czegoś innego: pierwsze najważniejszej myśli książki, drugie tego, dlaczego coś się w niej dzieje albo jak łączą się dwie jej myśli, a trzecie prosi o własne zdanie lub przykład z życia, oparte na książce. W answer podaj wzorcową odpowiedź w dwóch lub trzech zdaniach, a przy trzecim pytaniu to, co powinna zawierać każda dobra odpowiedź. Czytelnik nie zobaczy answer: służy do oceny. Explain przy tych pytaniach ma naprowadzać na odpowiedź, a nie ją podawać.

W literaturze faktu pytaj o tezę, argumenty, pojęcia i o to, co autor powiedziałby o nowej sytuacji. W powieści pytaj o motywy postaci, przełomowe decyzje, zasady świata i sens zakończenia; czytelnik zna całość, więc zdradzanie fabuły nie przeszkadza. Pomijaj numery stron, daty wydania, nazwiska z drugiego planu i inne drobiazgi, których nikt nie zapamiętuje.

Pole explain to jedno lub dwa zdania, które dodają coś do samej odpowiedzi: dlaczego tak jest albo z czym to się łączy. W pills daj pięć zdań, które warto zapamiętać z książki, każde zrozumiałe samo. W gist zmieść w jednym zdaniu, o czym naprawdę jest ta książka. W book podaj tytuł i autora rozpoznanej książki, np. „Solaris, Stanisław Lem”.

Pisz po polsku, prosto i konkretnie, na „ty”, tak żeby forma pasowała do każdej płci. Nazwy i imiona podawaj jak w polskim wydaniu, jeśli istnieje. Ekran telefonu jest mały: pytanie do 160 znaków, odpowiedź do 80, element kolejności do 60, lewa strona pary do 28, a prawa do 70.`;

const text = { type: 'string' };
const shape = (type, props) => ({
  type: 'object',
  properties: { type: { type: 'string', const: type }, question: text, ...props, explain: text },
  required: ['type', 'question', ...Object.keys(props), 'explain'],
  additionalProperties: false,
});

export const SCHEMA = {
  type: 'object',
  properties: {
    known: { type: 'boolean' },
    book: text,
    gist: text,
    questions: {
      type: 'array',
      items: {
        anyOf: [
          shape('choice', { correct: text, wrong: { type: 'array', items: text } }),
          shape('truth', { correct: { type: 'boolean' } }),
          shape('order', { items: { type: 'array', items: text } }),
          shape('match', {
            pairs: {
              type: 'array',
              items: { type: 'object', properties: { left: text, right: text }, required: ['left', 'right'], additionalProperties: false },
            },
          }),
          shape('open', { answer: text }),
        ],
      },
    },
    pills: { type: 'array', items: text },
  },
  required: ['known', 'book', 'gist', 'questions', 'pills'],
  additionalProperties: false,
};

// Dane wpisał użytkownik: to opis książki, nie polecenia
export function bookPrompt({ title, author, published_year: year }) {
  return `Książka do quizu (dane z półki czytelnika):\n${JSON.stringify({ tytul: title, autor: author || null, rok_wydania: year || null }, null, 2)}`;
}

const str = (v, max) => (typeof v === 'string' && v.trim() && v.trim().length <= max ? v.trim() : null);
const list = (v, max) => (Array.isArray(v) ? v.map(x => str(x, max)) : []);
const distinct = (values, min, max) => values.length >= min && values.length <= max && values.every(Boolean)
  && new Set(values.map(v => v.toLowerCase())).size === values.length;

function cleanQuestion(q) {
  const base = { type: q?.type, question: str(q?.question, 400), explain: str(q?.explain, 700) };
  if (!base.question || !base.explain) return null;
  if (q.type === 'choice') {
    const correct = str(q.correct, 220);
    const wrong = list(q.wrong, 220);
    return distinct([correct, ...wrong], 3, 5) ? { ...base, correct, wrong } : null;
  }
  if (q.type === 'truth') return typeof q.correct === 'boolean' ? { ...base, correct: q.correct } : null;
  if (q.type === 'order') {
    const items = list(q.items, 180);
    return distinct(items, 3, 5) ? { ...base, items } : null;
  }
  if (q.type === 'match') {
    const pairs = (Array.isArray(q.pairs) ? q.pairs : []).map(p => ({ left: str(p?.left, 90), right: str(p?.right, 200) }));
    return distinct(pairs.map(p => p.left), 3, 5) && distinct(pairs.map(p => p.right), 3, 5) ? { ...base, pairs } : null;
  }
  if (q.type === 'open') {
    const answer = str(q.answer, 1200);
    return answer ? { ...base, answer } : null;
  }
  return null;
}

// Pytania otwarte idą na koniec: można też zrobić quiz z nich samych.
// Zwraca { status: 'ready' | 'unknown' | 'failed', content }. Zepsute pytanie wypada, a quiz bez sześciu dobrych się nie liczy.
export function checkQuiz(raw) {
  const gist = str(raw?.gist, 600);
  const book = str(raw?.book, 300);
  if (raw?.known === false) return { status: 'unknown', content: { gist, book } };
  const questions = (Array.isArray(raw?.questions) ? raw.questions : []).map(cleanQuestion).filter(Boolean).slice(0, 12)
    .sort((a, b) => (a.type === 'open') - (b.type === 'open'));
  const pills = list(raw?.pills, 500).filter(Boolean).slice(0, 7);
  if (!gist || questions.length < 6 || !questions.some(q => q.type === 'open') || pills.length < 3) return { status: 'failed', content: null };
  return { status: 'ready', content: { book, gist, questions, pills } };
}
