import { bookPoints } from '../../supabase/functions/_shared/logic.js';
import { formatBookYear, friendlyError, icon } from '../ui.js';
import { goalPicker, rate, saveYearGoal } from '../yeargoal.js';
import { cardArt, faceArt, openBook, PALACE, PALACE_WINDOWS, things, turtle } from './art.js';
import { CARDS, firstName, plural, TRAITS } from './data.js';
import {
  b, canvas, COLORS as C, contrast, countTo, cover, dayLabel, dec, delay, ease, face, fit, h, inkOn, MONTHS, MONTHS_OF, num, paletteOf, say, seeded, short, small, STACK, style, svg, title,
} from './kit.js';
import * as music from './music.js';
import { sharePoster } from './share.js';

/* ----------------- Wrapped: strony ----------------- */
// Każda strona: { id, theme, title, dur, render(ctx) }. Strony, na które brakuje danych (np. nikt nie ocenia
// książek), po prostu się nie pojawiają. Teksty są bez form „czytałeś / czytałaś”, bo nie wiemy, do kogo mówimy.

const books = n => `${num(n)} ${plural(n, 'książka', 'książki', 'książek')}`;
const booksGen = n => `${num(n)} ${n === 1 ? 'książki' : 'książek'}`;  // „z zapasem 3 książek”
const pagesOf = n => `${num(n)} ${plural(Math.round(n), 'strona', 'strony', 'stron')}`;
const days = n => `${num(n)} ${plural(Math.round(n), 'dzień', 'dni', 'dni')}`;
const refreshIcons = root => window.lucide?.createIcons({ root });
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/* ===== 1. Okładka ===== */
function coverPage(d) {
  return {
    id: 'cover', theme: 'main', title: `Czytanko Wrapped ${d.year}`, dur: 5000,
    render() {
      return [
        fit('CZYTANKO', { max: 30, at: 100 }),
        fit('WRAPPED', { max: 30, at: 220 }),
        h('div', 'wr-cover-scene', svg('0 0 200 200', openBook(), 'pop')),
        h('div', 'wr-cover-foot',
          fit(String(d.year), { max: 34, at: 420 }),
          h('div', 'wr-cover-who', delay(h('span', 'rise', `Rok w książkach: ${d.name}`), 700))),
      ];
    },
  };
}

/* ===== 2. Cała ekipa i Twój kawałek ===== */
function crewPage(d) {
  const share = (d.pages / d.crew.pages) * 100;
  return {
    id: 'crew', theme: 'ink', title: 'Cała ekipa', dur: 8200,
    say: `Cała ekipa: ${books(d.crew.books)}, ${pagesOf(d.crew.pages)}. Twoje: ${books(d.books.length)}.`,
    render(ctx) {
      // Każda książka ekipy to jeden grzbiet w kolorze osoby; po chwili zostają zapalone tylko Twoje
      const rows = d.readers.flatMap(r => r.books).sort((x, y) => (x.created_at < y.created_at ? -1 : 1));
      const max = Math.max(...rows.map(r => r.pages));
      const colorOf = new Map(d.readers.map(r => [r.key, paletteOf(r.color).colors.glow]));
      const shelf = h('div', 'wr-crew-shelf', rows.map((r, i) => style(h('i', r.user_id === d.me.key ? 'mine' : ''), {
        height: `${35 + (r.pages / max) * 65}%`,
        background: colorOf.get(r.user_id),
        '--d': `${500 + (i / rows.length) * 1500}ms`,
      })));
      shelf.style.setProperty('--cols', String(clamp(Math.ceil(rows.length / 3), 12, 34)));
      ctx.at(4300, () => { ctx.root.classList.add('lit'); ctx.sfx('pop'); });
      return [
        say(100, 'Przez cały rok ekipa Czytanka ogarnęła razem'),
        fit(books(d.crew.books), { max: 26, at: 500 }),
        fit(pagesOf(d.crew.pages), { max: 26, at: 900 }),
        shelf,
        delay(h('p', 'wr-say rise wr-push', 'Podświetlone są Twoje. To ', b(`${dec(share, 0)}% wszystkich stron`), ', a w ekipie są ', b(`${d.crew.people} ${plural(d.crew.people, 'osoba', 'osoby', 'osób')}`), '.'), 4500),
      ];
    },
  };
}

/* ===== 3. Ile książek: okładki spadają na stos ===== */
function booksPage(d) {
  const n = d.books.length;
  const quits = n - d.finished.length;
  const every = (d.lastDay + 1) / n;
  const compare = d.others.length === 0 ? null
    : d.moreBooksThan === d.others.length ? 'Nikt w ekipie nie ma tylu.'
      : d.moreBooksThan > 0 ? `Więcej niż ${d.moreBooksThan} z ${d.others.length} pozostałych osób.` : null;
  return {
    id: 'books', theme: 'light', title: `${books(n)} w tym roku`, dur: 7600,
    render(ctx) {
      const shown = d.books.slice(-26);
      const w = shown.length <= 3 ? 48 - shown.length * 5 : clamp(36 - shown.length * 0.7, 19, 33);
      const perRow = Math.max(2, Math.floor(98 / (w * 0.74)));
      const rnd = seeded(d.me.key);
      const rows = Math.ceil(shown.length / perRow);
      // Na niskim ekranie rzędy bardziej na siebie nachodzą, żeby stos nie zasłonił tekstu
      const room = ctx.size.h / ctx.size.u - (quits ? 138 : 131);
      const step = rows > 1 ? clamp((room - w * 1.25) / (rows - 1), w * 0.22, w * 0.8) : 0;
      const pile = h('div', 'wr-pile', shown.map((book, i) => {
        const row = Math.floor(i / perRow);
        const inRow = Math.min(perRow, shown.length - row * perRow);
        const col = i % perRow;
        // Kolejność w rzędzie wymieszana, żeby stos nie rósł od lewej do prawej jak tabelka
        const slot = (col * 3 + row) % inRow;
        const free = [...Array(inRow).keys()];
        const x = 50 + ((free.includes(slot) && inRow % 3 ? slot : col) - (inRow - 1) / 2) * (92 / Math.max(inRow, 3)) - w / 2 + (rnd() - 0.5) * 5;
        return style(cover(book, 'drop'), {
          width: `calc(var(--u) * ${w})`,
          left: `calc(50% + var(--u) * ${x - 50})`,
          bottom: `calc(var(--u) * ${-w * 0.28 + row * step + rnd() * 3})`,
          '--r': `${(rnd() - 0.5) * 34}deg`,
          '--d': `${700 + i * Math.min(150, 3000 / shown.length)}ms`,
        });
      }));
      pile.style.height = `calc(var(--u) * ${(rows - 1) * step + w * 1.3})`;
      const big = fit(String(n), { max: n > 9 ? 74 : 84, at: 150, cls: 'wr-giant' });
      return [
        say(0, `W ${d.year} na Twoją półkę ${plural(n, 'trafiła', 'trafiły', 'trafiło')}`),
        big,
        fit(plural(n, 'książka', 'książki', 'książek'), { max: 26, at: 400 }),
        say(1900, n > 1 ? ['Kolejna średnio co ', b(days(every)), '. '] : 'Od czegoś trzeba zacząć. ', compare),
        quits > 0 && small(2300, `W tym ${quits} ${plural(quits, 'niedokończona', 'niedokończone', 'niedokończonych')}. Życie jest za krótkie.`),
        pile,
      ];
    },
  };
}

/* ===== 4. Strony jako stos w prawdziwej skali ===== */
const CM_PER_PAGE = 0.0065;  // 300 stron to ok. 2 cm grzbietu
function pagesPage(d) {
  const cm = d.pages * CM_PER_PAGE;
  const thing = things().sort((x, y) => Math.abs(Math.log(cm / x.cm)) - Math.abs(Math.log(cm / y.cm)))[0];
  const ratio = cm / thing.cm;
  const same = ratio > 0.93 && ratio < 1.07;
  return {
    id: 'pages', theme: 'deep', title: pagesOf(d.pages), dur: 8200,
    render(ctx) {
      const big = fit(num(d.pages), { max: 48, at: 100, cls: 'wr-giant' });
      const line = big.firstChild;
      const sceneH = clamp(ctx.size.h / ctx.size.u - 112, 52, 100);
      const scale = Math.min((sceneH - 7) / Math.max(cm, thing.cm), 44 / thing.w);
      let y = 0;
      const stackBooks = [...d.books].sort((a, z) => z.pages - a.pages);
      const stack = h('div', 'wr-stack', stackBooks.map((book, i) => {
        const high = book.pages * CM_PER_PAGE * scale;
        const rnd = seeded(title(book));
        const slab = style(h('span', 'slab', high > 4.2 ? short(title(book), 30) : ''), {
          height: `calc(var(--u) * ${Math.max(0.35, high - 0.25)})`,
          bottom: `calc(var(--u) * ${y})`,
          width: `${84 + rnd() * 16}%`,
          left: `${rnd() * 6}%`,
          background: STACK[i % STACK.length], color: inkOn(STACK[i % STACK.length]),
          '--d': `${900 + (i / stackBooks.length) * 2100}ms`,
          fontSize: `calc(var(--u) * ${Math.min(3.4, high * 0.6)})`,
        });
        y += high;
        return slab;
      }));
      const ref = svg(`0 0 ${thing.w} ${thing.cm}`, thing.art, 'wr-thing pop');
      style(ref, { height: `calc(var(--u) * ${thing.cm * scale})`, width: `calc(var(--u) * ${thing.w * scale})`, '--d': '3100ms' });
      const mark = delay(h('span', 'wr-mark fade', `${dec(cm, 0)} cm`), 3300);
      mark.style.bottom = `calc(var(--u) * ${y})`;
      countTo(ctx, line, d.pages, { at: 200, dur: 2200 });
      return [
        big,
        fit(plural(d.pages, 'strona', 'strony', 'stron'), { max: 24, at: 300 }),
        style(h('div', 'wr-scale-scene', stack, mark, ref), { height: `calc(var(--u) * ${sceneH})` }),
        say(3200, 'Ułożone w stos dają około ', b(`${dec(cm, 0)} cm`), '. To ',
          b(same ? `tyle co ${thing.one}` : `${dec(ratio)} ${thing.of}`), '.'),
      ];
    },
  };
}

/* ===== 5. Strony jedna za drugą ===== */
function distancePage(d) {
  const meters = d.pages * 0.2;  // strona ma ok. 20 cm wysokości
  const towers = meters / 237;
  const hours = (d.pages * 1.5) / 60;
  const shown = Math.min(24, Math.ceil(towers));
  return {
    id: 'distance', theme: 'pale', title: 'Strony jedna za drugą', dur: 8200,
    render(ctx) {
      const cols = shown <= 3 ? shown : shown <= 8 ? 4 : shown <= 15 ? 5 : 8;
      const city = h('div', 'wr-city', Array.from({ length: shown }, (_, i) => {
        const part = clamp(towers - i, 0, 1);
        const tower = h('div', 'wr-tower',
          svg('0 0 100 237', `<g fill="${C.ink}" opacity=".14">${PALACE}</g>`),
          svg('0 0 100 237', `<g fill="${[C.deep, C.mid, C.dark][i % 3]}">${PALACE}</g><g stroke="${C.light}">${PALACE_WINDOWS}</g>`, 'lit'));
        style(tower, { '--cut': `${(1 - part) * 100}%`, '--d': `${600 + i * Math.min(260, 2200 / shown)}ms` });
        return tower;
      }));
      city.style.setProperty('--cols', String(cols));
      return [
        say(0, 'Gdyby ułożyć te strony jedna za drugą, wyszłoby'),
        fit(meters >= 1000 ? `${dec(meters / 1000)} km` : `${num(meters)} m`, { max: 44, at: 300, cls: 'wr-giant' }),
        city,
        say(2700, 'Pionowo: ', b(`${dec(towers)} × Pałac Kultury`), '.'),
        h('div', 'wr-pair',
          delay(h('div', 'rise', fit(`${num(hours)} h`, { max: 15, still: true }), h('span', '', 'z nosem w książce, licząc 1,5 minuty na stronę')), 3300),
          delay(h('div', 'rise', fit(d.pages * 250 >= 1e6 ? `${dec(d.pages * 250 / 1e6)} mln` : `${num(d.pages * 0.25)} tys.`, { max: 15, still: true }), h('span', '', 'słów, mniej więcej 250 na stronę')), 3600)),
      ];
    },
  };
}

/* ===== 6. Rok w kropkach ===== */
function calendarPage(d) {
  const cal = d.calendar;
  const known = d.startedShare >= 0.35;
  return {
    id: 'calendar', theme: 'deep', title: known ? `${days(cal.readingDays)} z książką` : 'Rok w kropkach', dur: 8600,
    render(ctx) {
      const high = clamp(ctx.size.h / ctx.size.u - 92, 74, 122);
      const { node, g } = canvas(ctx, 88, high, 'wr-dots');
      const colW = 88 / 12;
      const rowH = (high - 6) / 31;
      const r = Math.min(colW, rowH) * 0.4;
      const cells = [];
      for (let day = 0; day < d.daysInYear; day++) {
        const date = new Date(d.year, 0, 1 + day);
        cells.push({ day, x: (date.getMonth() + 0.5) * colW, y: 6 + (date.getDate() - 0.5) * rowH });
      }
      ctx.tween({ at: 300, dur: 3400, ease: ease.linear, on: k => {
        g.clearRect(0, 0, 88, high);
        g.font = '800 3.4px "Instrument Sans"';
        g.textAlign = 'center';
        g.fillStyle = C.paper;
        MONTHS.forEach((m, i) => g.fillText(m[0].toUpperCase(), (i + 0.5) * colW, 3.4));
        cells.forEach(c => {
          const grown = clamp(k * 1.12 * d.daysInYear - c.day, 0, 40) / 40;
          const on = grown > 0 && cal.reading[c.day];
          const done = grown > 0 ? cal.finished[c.day] || 0 : 0;
          g.beginPath();
          g.fillStyle = done ? C.pale : on ? C.mid : 'rgb(255 246 228 / .16)';
          const size = done ? r * 1.35 : on ? r : r * 0.55;
          const pop = grown > 0 && (on || done) ? 1 + Math.sin(Math.PI * grown) * 0.8 : 1;
          g.arc(c.x, c.y, size * pop, 0, 7);
          g.fill();
          if (done > 1) {
            g.fillStyle = C.ink;
            g.font = `800 ${r * 1.9}px "Instrument Sans"`;
            g.fillText(String(done), c.x, c.y + r * 0.68);
          }
        });
      } });
      const facts = [];
      if (known) facts.push(['Najdłużej bez dnia przerwy: ', b(days(cal.streak)), '. ']);
      if (cal.gap && cal.gap.days >= 14) facts.push(['Najdłuższe czekanie na kolejną skończoną: ', b(days(cal.gap.days)), ` (${dayLabel(cal.gap.from, d.year)} – ${dayLabel(cal.gap.to, d.year)}).`]);
      return [
        known ? fit(days(cal.readingDays), { max: 26, at: 100 }) : fit('Rok w kropkach', { max: 24, at: 100 }),
        say(300, known ? 'z jakąś książką w toku' : 'Każda żółta kropka to skończona książka.'),
        node,
        h('div', 'wr-legend fade', known && h('span', '', style(h('i'), { background: C.mid }), 'książka w toku'), h('span', '', style(h('i'), { background: C.pale }), 'książka skończona')),
        facts.length ? delay(h('p', 'wr-small rise', facts), 3800) : null,
      ];
    },
  };
}

/* ===== 7. Miesiące jako regał ===== */
function monthsPage(d) {
  const best = d.bestMonth;
  return {
    id: 'months', theme: 'pale', title: `Najlepszy miesiąc: ${MONTHS[best.m]}`, dur: 7600,
    render(ctx) {
      const max = best.pages;
      const chart = h('div', 'wr-months', d.months.map(m => h('div', `wr-month${m === best ? ' best' : ''}`,
        h('div', 'wr-month-col', m.books.map((book, i) => style(h('i', 'grow'), {
          height: `${(book.pages / max) * 100}%`,
          background: m === best ? [C.deep, C.mid][i % 2] : [C.soft, C.light][i % 2],
          '--d': `${400 + m.m * 110 + i * 130}ms`,
        }))),
        h('span', '', MONTHS[m.m].slice(0, 3)))));
      chart.style.height = `calc(var(--u) * ${clamp(ctx.size.h / ctx.size.u - 90, 60, 128)})`;
      const empty = d.months.filter(m => m.m <= new Date(d.year, 0, 1 + d.lastDay).getMonth() && !m.books.length).length;
      return [
        say(0, 'Najwięcej działo się w miesiącu'),
        fit(MONTHS[best.m], { max: 40, at: 1500, cls: 'wr-caps' }),
        say(1900, b(books(best.books.length)), ' i ', b(pagesOf(best.pages)), `, czyli ${dec((best.pages / d.pages) * 100, 0)}% całego roku.`),
        chart,
        small(2600, empty === 0 ? 'I ani jednego miesiąca bez skończonej książki.' : `Miesiące bez skończonej książki: ${empty}. Każdemu się zdarza.`),
      ];
    },
  };
}

/* ===== 8. Dni tygodnia: kwiat ===== */
const WEEKDAYS = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'];
const WEEKDAY_NAMES = ['poniedziałek', 'wtorek', 'środę', 'czwartek', 'piątek', 'sobotę', 'niedzielę'];
function weekdayPage(d) {
  const max = Math.max(...d.weekdays);
  const best = d.weekdays.indexOf(max);
  const tied = d.weekdays.filter(n => n === max).length > 1;
  const night = d.hours.filter(x => x >= 22 || x < 5).length;
  const parts = [['rano', x => x >= 5 && x < 12], ['po południu', x => x >= 12 && x < 18], ['wieczorem', x => x >= 18 && x < 22], ['w nocy', x => x >= 22 || x < 5]]
    .map(([label, test]) => ({ label, n: d.hours.filter(test).length })).sort((x, y) => y.n - x.n);
  return {
    id: 'weekday', theme: 'light', title: `Dzień kończenia książek: ${WEEKDAY_NAMES[best]}`, dur: 6800,
    render() {
      const petals = d.weekdays.map((n, i) => {
        const len = 22 + (n / max) * 56;
        const angle = (i / 7) * 360;
        const color = i === best ? C.deep : [C.paper, C.pale][i % 2];
        const rad = ((angle - 90) * Math.PI) / 180;
        const lx = 100 + Math.cos(rad) * (len + 14);
        const ly = 100 + Math.sin(rad) * (len + 14);
        return `<g transform="rotate(${angle} 100 100)"><g class="art-petal" style="transform-origin:100px 100px;--d:${400 + i * 130}ms"><path d="M100 100C${100 - len * 0.38} ${100 - len * 0.5} ${100 - len * 0.26} ${100 - len} 100 ${100 - len}S${100 + len * 0.38} ${100 - len * 0.5} 100 100z" fill="${color}"/></g></g>
          <g class="art-fade" style="--d:${900 + i * 130}ms"><text x="${lx}" y="${ly + 1}" text-anchor="middle" class="wr-petal-day">${WEEKDAYS[i]}</text><text x="${lx}" y="${ly + 8}" text-anchor="middle" class="wr-petal-n">${n}</text></g>`;
      }).join('');
      return [
        say(0, `${tied ? 'Książki najchętniej kończą się' : 'Najwięcej książek kończy się'} u Ciebie ${best === 1 ? 'we' : 'w'}`),
        fit(WEEKDAY_NAMES[best], { max: 30, at: 300, cls: 'wr-caps' }),
        svg('12 8 176 184', `${petals}<circle cx="100" cy="100" r="15" fill="${C.mid}"/>`, 'wr-flower'),
        d.hours.length >= 4 && parts[0].n > 0
          ? say(1900, 'Wpisy lądują w Czytanku głównie ', b(parts[0].label), night > 0 && parts[0].label !== 'w nocy' ? `, ale ${night} ${plural(night, 'raz', 'razy', 'razy')} zdarzyło się po 22.` : '.')
          : say(1900, `${books(max)} na ${d.books.length}. Reszta tygodnia też się stara.`),
      ];
    },
  };
}

/* ===== 9. Zagadka ===== */
function quizPage(d) {
  const sorted = [...d.finished].sort((x, y) => y.pages - x.pages);
  const pick = sorted.filter((x, i) => i === 0 || (x.pages < sorted[0].pages)).slice(0, 3);
  const rnd = seeded(`${d.me.key}quiz`);
  const options = pick.map(x => ({ x, r: rnd() })).sort((p, q) => p.r - q.r).map(o => o.x);
  return {
    id: 'quiz', theme: 'ink', title: 'Zagadka: która książka miała najwięcej stron?', dur: 16000,
    render(ctx) {
      let answered = false;
      const verdict = h('p', 'wr-say wr-verdict', '\u00a0');
      const reveal = chosen => {
        if (answered) return;
        answered = true;
        buttons.forEach(({ node, book }) => {
          node.classList.add(book === pick[0] ? 'right' : 'wrong');
          if (book === chosen) node.classList.add('chosen');
          node.disabled = true;
        });
        ctx.root.classList.add('answered');
        verdict.textContent = !chosen ? 'Czas minął. To ta!' : chosen === pick[0] ? 'Tak! Pamięć jak u słonia.' : 'Pudło! Wygrywa ta druga.';
        if (chosen && chosen !== pick[0] && options.length > 2) verdict.textContent = 'Pudło! Najgrubsza jest inna.';
        ctx.sfx(chosen === pick[0] ? 'win' : 'miss');
        ctx.setDur(ctx.now() + 3000);
      };
      const buttons = options.map((book, i) => {
        const node = delay(h('button', 'wr-option rise', cover(book), h('span', 'wr-option-title', short(title(book), 38)), h('span', 'wr-option-pages', pagesOf(book.pages))), 500 + i * 160);
        node.type = 'button';
        node.addEventListener('click', () => reveal(book));
        return { node, book };
      });
      ctx.at(12500, () => reveal(null));
      return [
        small(0, 'Zagadka'),
        fit('Która miała', { max: 24, at: 100 }),
        fit('najwięcej stron?', { max: 24, at: 200 }),
        h('div', 'wr-options', buttons.map(x => x.node)),
        verdict,
      ];
    },
  };
}

/* ===== 10. Cegła i ulotka ===== */
function book3d(book, w, thick, cls) {
  const look = [C.deep, C.light, C.dark, C.pale][title(book).length % 4];
  const box = h('div', `wr-3d ${cls}`, h('div', 'wr-3d-in',
    h('div', 'f-front', cover(book)),
    h('div', 'f-spine', h('span', '', short(title(book), 34))),
    h('div', 'f-top'), h('div', 'f-side'), h('div', 'f-back')));
  return style(box, { '--w': w, '--t': thick, '--sp': look, '--spfg': inkOn(look) });
}
function brickPage(d) {
  const big = d.longest;
  const thin = d.shortest;
  const two = thin && thin !== big && thin.pages < big.pages * 0.8;
  return {
    id: 'brick', theme: 'main', title: `Cegła roku: ${title(big)}`, dur: 7800,
    render(ctx) {
      ctx.at(1050, () => { ctx.root.classList.add('thud'); ctx.sfx('thud'); });
      return [
        fit('Cegła roku', { max: 30, at: 100, cls: 'wr-caps' }),
        h('div', 'wr-brick-scene',
          delay(book3d(big, 46, clamp(big.pages * 0.0175, 2, 26), 'slam'), 500),
          h('i', 'wr-dust')),
        delay(h('p', 'wr-title rise', short(title(big), 60)), 1500),
        say(1650, b(pagesOf(big.pages)), big.author ? `, ${short(big.author, 40)}` : null, '. ',
          big.pages >= 800 ? 'Kwalifikuje się jako broń.' : big.pages >= 500 ? 'Można nią podeprzeć szafę.' : 'Solidna, choć do budowy domu za mało.'),
        two && delay(h('div', 'wr-thin rise', h('div', 'wr-thin-book', cover(thin)),
          h('p', '', 'A najcieńsza: ', b(short(title(thin), 44)), `, ${pagesOf(thin.pages)}. Zmieści się ich w cegle ${dec(big.pages / thin.pages)}.`)), 3000),
      ];
    },
  };
}

/* ===== 11. Tempo ===== */
function speedPage(d) {
  const { fastest, slowest, n, avgDays } = d.speed;
  const top = fastest.perDay;
  const limit = [50, 100, 150, 200, 300, 400, 600, 800, 1200].find(x => x >= top * 1.12) || top * 1.2;
  return {
    id: 'speed', theme: 'deep', title: `Najszybciej: ${title(fastest)}`, dur: 8000,
    render(ctx) {
      const arc = (from, to, r) => {
        const p = k => { const a = Math.PI * (1 - k); return `${100 + Math.cos(a) * r} ${100 - Math.sin(a) * r}`; };
        return `M${p(from)}A${r} ${r} 0 0 1 ${p(to)}`;
      };
      const ticks = Array.from({ length: 31 }, (_, i) => `<path d="M${i % 5 ? 14 : 8} 100h${i % 5 ? 5 : 11}" transform="rotate(${i * 6} 100 100)" stroke="${C.paper}" stroke-width="${i % 5 ? 1.2 : 2.4}"/>`).join('');
      const gauge = svg('0 0 200 112', `
        <path d="${arc(0, 0.6, 72)}" stroke="${C.mid}" stroke-width="13" fill="none"/><path d="${arc(0.61, 0.84, 72)}" stroke="${C.soft}" stroke-width="13" fill="none"/><path d="${arc(0.85, 1, 72)}" stroke="${C.pale}" stroke-width="13" fill="none"/>
        ${ticks}<g class="needle"><path d="M100 95L34 100l66 5z" fill="${C.light}"/></g><circle cx="100" cy="100" r="9" fill="${C.paper}"/>`, 'wr-gauge fade');
      const needle = gauge.querySelector('.needle');
      ctx.tween({ at: 700, dur: 2300, ease: ease.linear, on: k => {
        // Wskazówka przestrzeliwuje, drga i siada na wyniku
        const settle = k < 0.55 ? ease.inOut(k / 0.55) * 1.07 : 1 + 0.07 * Math.cos((k - 0.55) * 26) * (1 - (k - 0.55) / 0.45);
        needle.setAttribute('transform', `rotate(${clamp((top / limit) * settle, 0, 1) * 180} 100 100)`);
      } });
      const value = fit(dec(top, top < 10 ? 1 : 0), { max: 40, at: 700, cls: 'wr-giant wr-center' });
      countTo(ctx, value.firstChild, top, { at: 700, dur: 1500, format: x => dec(x, top < 10 ? 1 : 0) });
      const slow = slowest.id !== fastest.id && slowest.days >= 2;
      return [
        say(0, 'Rekord prędkości'),
        gauge,
        value,
        delay(h('p', 'wr-unit rise', 'stron dziennie'), 900),
        delay(h('div', 'wr-row rise', cover(fastest), h('p', '', b(short(title(fastest), 46)), h('br'), `${pagesOf(fastest.pages)} w ${days(fastest.days)}`)), 2200),
        slow && delay(h('div', 'wr-row rise', svg('8 18 76 34', turtle(), 'wr-turtle'), h('p', '', b(short(title(slowest), 46)), h('br'), `towarzyszy Ci najdłużej: ${days(slowest.days)}`)), 3000),
        n >= 3 && small(3600, `Średnio ${days(avgDays)} na książkę (tam, gdzie znamy datę rozpoczęcia).`),
      ];
    },
  };
}

/* ===== 12. Wehikuł czasu ===== */
function timePage(d) {
  const old = d.dated[0];
  const fresh = d.dated.at(-1);
  const mean = d.dated[Math.floor(d.dated.length / 2)].published_year;
  const age = d.year - old.published_year;
  const before = d.dated.filter(x => x.published_year < 1950).length;
  return {
    id: 'time', theme: 'ink', title: `Najstarsza książka: ${title(old)}, ${formatBookYear(old.published_year)}`, dur: 8600,
    render(ctx) {
      const high = ctx.size.full / ctx.size.u;
      const wide = ctx.size.w / ctx.size.u;
      const { node, g } = canvas(ctx, wide, high, 'wr-warp');
      const rnd = seeded('gwiazdy');
      const stars = Array.from({ length: 110 }, () => ({ a: rnd() * Math.PI * 2, z: rnd(), s: 0.25 + rnd() * 0.6, c: [C.paper, C.light, C.soft, C.mid][Math.floor(rnd() * 4)] }));
      const cy = high * 0.4;
      let travel = 0;
      let lastT = 0;
      ctx.tween({ at: 0, dur: 9000, ease: ease.linear, on: k => {
        const t = k * 9;
        const speed = t < 3.4 ? 0.12 + Math.sin(Math.min(1, t / 3.4) * Math.PI) * 1.1 : 0.05;
        travel += speed * (t - lastT);
        lastT = t;
        g.clearRect(0, 0, wide, high);
        g.lineCap = 'round';
        stars.forEach(s => {
          const z = (s.z + travel) % 1;
          const r = 10 + z * z * 130;
          const len = 0.4 + speed * z * 26;
          g.strokeStyle = s.c;
          g.globalAlpha = Math.min(1, z * 1.6);
          g.lineWidth = s.s * (0.5 + z);
          g.beginPath();
          g.moveTo(wide / 2 + Math.cos(s.a) * r, cy + Math.sin(s.a) * r);
          g.lineTo(wide / 2 + Math.cos(s.a) * (r + len), cy + Math.sin(s.a) * (r + len));
          g.stroke();
        });
        g.globalAlpha = 1;
      } });
      const bce = old.published_year < 0;
      const big = fit(bce ? formatBookYear(old.published_year) : String(old.published_year), { max: 48, at: 0, cls: 'wr-giant', still: true });
      ctx.tween({ at: 300, dur: 3100, ease: ease.inOut, on: k => {
        const y = Math.round(d.year + (old.published_year - d.year) * k);
        big.firstChild.textContent = formatBookYear(y || -1);
      } });
      // Oś w skali logarytmicznej: rok wydania sprzed wieków nie ściska całej reszty w jedną kropkę
      const lg = y => Math.log(d.year - y + 3);
      const span = lg(old.published_year) - lg(fresh.published_year) || 1;
      const axis = h('div', 'wr-axis', d.dated.map((x, i) => style(h('i', 'pop'), {
        left: `${((lg(old.published_year) - lg(x.published_year)) / span) * 100}%`, background: STACK[i % STACK.length], '--d': `${3600 + i * 60}ms`,
      })));
      return [
        node,
        say(0, 'Wehikuł czasu cofa się do roku'),
        big,
        delay(h('div', 'wr-time-book rise', cover(old), h('p', '', b(short(title(old), 60)), h('br'), old.author ? short(old.author, 40) : null, h('br'), age > 0 ? `${age} ${plural(age, 'rok', 'lata', 'lat')} na karku` : 'prosto z drukarni')), 3300),
        h('div', 'wr-axis-box', delay(axis, 3400), delay(h('div', 'wr-axis-labels fade', h('span', '', formatBookYear(old.published_year)), h('span', '', formatBookYear(fresh.published_year))), 3400)),
        small(4300, `Najmłodsza: „${short(title(fresh), 40)}”. Połowa Twoich książek jest sprzed ${formatBookYear(mean + 1)}.`, before > 0 ? ` Klasyki sprzed 1950: ${before}.` : null),
      ];
    },
  };
}

/* ===== 13. Autorzy ===== */
function authorsPage(d) {
  const list = d.authors.slice(0, 5);
  const top = list[0];
  const fan = top.books > 1;
  return {
    id: 'authors', theme: 'light', title: fan ? `Nazwisko roku: ${top.name}` : `${d.authors.length} różnych nazwisk`, dur: 7200,
    render() {
      return [
        say(0, fan ? 'Nazwiska roku na Twojej półce' : ['Każda książka innego pióra. ', b(`${d.authors.length} ${plural(d.authors.length, 'nazwisko', 'nazwiska', 'nazwisk')}`), ' i ani jednej powtórki.']),
        h('div', 'wr-names', list.map((a, i) => {
          const line = fit(a.name, { max: i === 0 ? 34 : 22 - i * 1.6, at: 300 + i * 260 });
          const row = h('div', 'wr-name', line, delay(h('span', 'wr-name-n fade', `${books(a.books)}, ${pagesOf(a.pages)}`), 600 + i * 260));
          return style(row, { color: [C.ink, C.deep][i % 2] });
        })),
        say(2000, fan && top.books >= 3 ? 'To już nie czytanie, to abonament.' : fan ? 'Wracać do kogoś to najlepsza recenzja.' : 'Ktoś tu nie lubi się przywiązywać.',
          d.authors.length > 5 ? ` Wszystkich nazwisk: ${d.authors.length}.` : null),
      ];
    },
  };
}

/* ===== 14. Oceny ===== */
function ratingsPage(d) {
  const { ups, mids, downs } = d.ratings;
  const rated = ups.length + mids.length + downs.length;
  const share = ups.length / rated;
  const verdict = share === 1 ? 'Same zachwyty. Albo świetny gust, albo wielkie serce.'
    : share >= 0.7 ? 'Łagodne oko: większość książek dostaje kciuk w górę.'
      : share >= 0.4 ? 'Uczciwie: jest za co chwalić i jest na co ponarzekać.' : 'Surowe oko. Na kciuk w górę trzeba tu zasłużyć.';
  const flop = downs[0];
  return {
    id: 'ratings', theme: 'pale', title: `Oceny: ${ups.length} fajnych, ${mids.length} takich se, ${downs.length} słabych`, dur: 7600,
    render(ctx) {
      const max = Math.max(ups.length, mids.length, downs.length);
      const raw = [ups, mids, downs].map(list => 19 + Math.sqrt(list.length / max) * 26);
      const room = Math.min(1, 84 / raw.reduce((s, x) => s + x, 0));
      const kinds = [['up', ups, C.mid, 'fajne'], ['mid', mids, C.light, 'takie se'], ['down', downs, C.deep, 'słabe']];
      ctx.at(700, () => ctx.sfx('pop'));
      return [
        fit('Werdykty', { max: 30, at: 100, cls: 'wr-caps' }),
        say(300, `Ocenione: ${rated} z ${d.books.length}.`),
        h('div', 'wr-faces', kinds.map(([kind, list, color, label], i) => {
          const size = raw[i] * room;
          return h('div', `wr-verdict-face${list.length ? '' : ' none'}`,
            style(h('div', 'pop bob', svg('0 0 100 100', faceArt(kind, color, inkOn(color)))), { width: `calc(var(--u) * ${size})`, '--d': `${600 + i * 260}ms`, '--bob': `${2.4 + i * 0.5}s` }),
            delay(h('strong', 'fade', String(list.length)), 1000 + i * 260), delay(h('span', 'fade', label), 1000 + i * 260));
        })),
        say(2100, verdict),
        flop && delay(h('div', 'wr-row rise wr-flop', cover(flop), h('p', '', 'Rozczarowanie roku', h('br'), b(short(title(flop), 50)))), 2900),
      ];
    },
  };
}

/* ===== 15. Hit roku ===== */
function hitPage(d) {
  const [hit, ...rest] = d.ratings.ups;
  return {
    id: 'hit', theme: 'main', title: `Hit roku: ${title(hit)}`, dur: 7400,
    render(ctx) {
      ctx.at(500, () => ctx.sfx('win'));
      const rnd = seeded('konfetti');
      return [
        h('div', 'wr-sun'),
        h('div', 'wr-confetti', Array.from({ length: 34 }, (_, i) => style(h('i'), {
          left: `${rnd() * 100}%`, background: [...STACK, C.deep, C.ink][i % 7], '--d': `${500 + rnd() * 2600}ms`, '--x': `${(rnd() - 0.5) * 40}px`, '--s': `${2.6 + rnd() * 2}s`, '--r': `${rnd() * 720 - 360}deg`,
        }))),
        fit('Hit roku', { max: 34, at: 100, cls: 'wr-caps' }),
        h('div', 'wr-hit', delay(cover(hit, 'wr-hit-cover'), 350)),
        delay(h('p', 'wr-title rise', short(title(hit), 64)), 900),
        say(1050, hit.author ? short(hit.author, 44) : null, hit.author ? h('br') : null, `${pagesOf(hit.pages)}, ${bookPoints(hit)} pkt i kciuk w górę`),
        rest.length > 0 && delay(h('div', 'wr-also rise', h('span', '', 'Też na medal'), h('div', '', rest.slice(0, 4).map(x => cover(x)))), 2300),
      ];
    },
  };
}

/* ===== 16. Mnożniki ===== */
function boostPage(d) {
  const { points, n, labels, best } = d.boost;
  return {
    id: 'boost', theme: 'light', title: `${num(points)} punktów z mnożników`, dur: 7000,
    render(ctx) {
      const big = fit(`+${num(points)}`, { max: 46, at: 300, cls: 'wr-giant' });
      countTo(ctx, big.firstChild, points, { at: 500, dur: 1600, format: x => `+${num(x)}` });
      const share = points / d.points;
      return [
        say(0, 'Za trudniejsze książki wpadło ekstra'),
        big,
        fit('punktów', { max: 22, at: 500 }),
        svg('0 0 200 200', cardArt('barbell').art, 'wr-lift pop'),
        h('div', 'wr-chips', labels.slice(0, 4).map(([label, count], i) => delay(h('span', 'wr-chip pop', `${label}: ${count}`), 1300 + i * 160))),
        h('div', 'wr-split', style(h('i', 'grow-x'), { flexGrow: String(1 - share), background: C.deep, '--d': '1500ms' }), style(h('i', 'grow-x'), { flexGrow: String(share), background: C.mid, '--d': '2100ms' })),
        say(2300, b(`${dec(share * 100, 0)}% punktów`), ` to zasługa mnożników (${books(n)}).`, best ? ` Najwięcej dołożyła „${short(title(best), 36)}”.` : null),
      ];
    },
  };
}

/* ===== 17. Wyścig ===== */
function racePage(d) {
  return {
    id: 'race', theme: 'ink', title: 'Wyścig całego roku', dur: 11200,
    render(ctx) {
      const high = clamp(ctx.size.h / ctx.size.u - 76, 92, 146);
      const { node, g } = canvas(ctx, 100, high, 'wr-race-canvas');
      const { smooth } = d.race;
      const order = [...smooth].sort((x, y) => (x.key === d.me.key) - (y.key === d.me.key));  // Ty na wierzchu
      const reader = new Map(d.readers.map(r => [r.key, r]));
      const colorOf = new Map(d.readers.map(r => [r.key, paletteOf(r.color).colors.glow]));
      const heads = new Map(smooth.map(s => [s.key, h('div', `wr-head${s.key === d.me.key ? ' me' : ''}`, face(reader.get(s.key)), h('span', '', ''))]));
      const R = 84;           // tu kończą się linie, dalej awatary
      const top = 9;
      const bottom = high - 5;
      const month = h('span', 'wr-race-month', '');
      const valueAt = (s, x) => {
        const i = Math.floor(x);
        const v = s.values[Math.min(i, d.lastDay)];
        return v + (s.values[Math.min(i + 1, d.lastDay)] - v) * (x - i);
      };
      ctx.tween({ at: 500, dur: 8200, ease: x => 0.35 * x + 0.65 * ease.inOut(x), on: k => {
        const cur = Math.max(2, k * d.lastDay);
        const now = smooth.map(s => ({ s, v: valueAt(s, cur) }));
        const max = Math.max(60, ...now.map(x => x.v)) * 1.04;
        const X = day => 3 + (day / cur) * (R - 3);
        const Y = v => bottom - (v / max) * (bottom - top);
        g.clearRect(0, 0, 100, high);
        // Pionowe kreski miesięcy przesuwają się, bo oś cały czas się wydłuża
        g.lineWidth = 0.25;
        g.strokeStyle = 'rgb(255 246 228 / .18)';
        for (let m = 1; m < 12; m++) {
          const day = Math.round((Date.UTC(d.year, m, 1) - Date.UTC(d.year, 0, 1)) / 864e5);
          if (day < cur) { g.beginPath(); g.moveTo(X(day), top); g.lineTo(X(day), bottom); g.stroke(); }
        }
        g.lineJoin = 'round';
        g.lineCap = 'round';
        order.forEach(s => {
          const me = s.key === d.me.key;
          const line = () => {
            g.beginPath();
            const stepDays = Math.max(1, Math.floor(cur / 120));
            for (let x = 0; x < cur; x += stepDays) g.lineTo(X(x), Y(s.values[Math.floor(x)]));
            g.lineTo(X(cur), Y(valueAt(s, cur)));
            g.stroke();
          };
          if (me) { g.strokeStyle = C.paper; g.lineWidth = 2.9; line(); }
          g.globalAlpha = me ? 1 : 0.75;
          g.strokeStyle = colorOf.get(s.key);
          g.lineWidth = me ? 1.7 : 0.9;
          line();
          g.globalAlpha = 1;
        });
        // Awatary rozsuwają się w pionie, żeby się nie zasłaniały
        const gapY = Math.min(9.5, (bottom - top) / Math.max(1, smooth.length));
        const spots = now.map(x => ({ ...x, y: Y(x.v) })).sort((p, q) => p.y - q.y);
        for (let i = 1; i < spots.length; i++) spots[i].y = Math.max(spots[i].y, spots[i - 1].y + gapY);
        const over = spots.at(-1).y - bottom;
        if (over > 0) {
          spots.at(-1).y = bottom;
          for (let i = spots.length - 2; i >= 0; i--) spots[i].y = Math.min(spots[i].y, spots[i + 1].y - gapY);
        }
        spots.forEach(({ s, v, y }) => {
          const head = heads.get(s.key);
          head.style.transform = `translate(calc(var(--u) * ${R - 1}), calc(var(--u) * ${y} - 50%))`;
          head.lastChild.textContent = num(v);
        });
        const date = new Date(d.year, 0, 1 + Math.floor(cur));
        month.textContent = k === 1 ? `${date.getDate()} ${MONTHS_OF[date.getMonth()]}` : MONTHS[date.getMonth()];
      } });
      const { leading } = d.places;
      return [
        fit('Wyścig', { max: 24, at: 0, cls: 'wr-caps' }),
        month,
        style(h('div', 'wr-race', node, [...heads.values()]), { height: `calc(var(--u) * ${high})` }),
        say(8700, leading > 0 ? ['Na pierwszym miejscu: ', b(days(leading)), ' w roku.']
          : d.places.best < d.me.place ? ['Najwyżej w tym roku: ', b(`${d.places.best}. miejsce`), ` (${dayLabel(d.places.bestDay, d.year)}).`]
            : ['Cała trasa, od pierwszej do ostatniej strony roku.']),
      ];
    },
  };
}
/* ===== 18. Miejsce w rankingu ===== */
function rankPage(d) {
  const { place, points } = d.me;
  const leader = d.readers[0];
  const next = d.readers[place - 2];
  const second = d.readers[1];
  const over = new Date() >= new Date(d.year + 1, 0, 1);
  const word = place === 1 ? 'Korona!' : place === 2 ? 'Srebro' : place === 3 ? 'Brąz' : null;
  return {
    id: 'rank', theme: 'main', title: `${place}. miejsce, ${num(points)} punktów`, dur: 7800,
    render(ctx) {
      if (place === 1) ctx.at(900, () => ctx.sfx('win'));
      const max = leader.points;
      const bars = h('div', 'wr-bars-chart', d.readers.map((r, i) => {
        const bar = style(h('div', `wr-pillar${r.key === d.me.key ? ' me' : ''}`,
          delay(h('span', 'wr-pillar-face pop', face(r)), 900 + i * 110),
          style(h('i', 'grow'), { height: `calc(var(--u) * ${6 + (r.points / max) * clamp(ctx.size.h / ctx.size.u - 160, 30, 58)})`, background: r.key === d.me.key ? 'var(--a)' : 'var(--fg)', '--d': `${500 + i * 110}ms` }),
          h('small', '', short(firstName(r.name), d.readers.length > 7 ? 9 : 12))), {});
        return bar;
      }));
      const facts = [];
      if (place === 1 && second) facts.push(['Przewaga nad kolejną osobą (', b(firstName(second.name)), '): ', b(`${num(points - second.points)} pkt`), '.']);
      if (place > 1) {
        const gap = next.points - points;
        facts.push(gap <= 0 ? [`Tyle samo punktów ma `, b(firstName(next.name)), '. Fotofinisz!'] : [`Do ${place - 1}. miejsca (`, b(firstName(next.name)), ') brakuje ', b(`${num(gap)} pkt`), `. ${gap <= d.avgPages ? 'To mniej niż jedna Twoja przeciętna książka!' : `To jakieś ${dec(gap / d.avgPages)} Twojej przeciętnej książki.`}`]);
      }
      return [
        say(0, over ? 'Rok kończysz na miejscu' : 'Rok kończy się dla Ciebie na miejscu'),
        fit(`#${place}`, { max: 72, at: 200, cls: 'wr-giant' }),
        word ? fit(`${word} ${num(points)} pkt`, { max: 20, at: 600 }) : fit(`${num(points)} pkt`, { max: 22, at: 600 }),
        bars,
        delay(h('p', 'wr-say rise', facts), 2000),
        d.places.overtakes > 0 && small(2600, `Wyprzedzeń w ciągu roku: ${d.places.overtakes}.`),
      ];
    },
  };
}

// Dwie osoby obok siebie: każda w swoim kolorze
function duo(me, other) {
  const [mine, theirs] = [me, other].map(r => paletteOf(r.color).colors.main);
  return { '--mine': mine, '--on-mine': inkOn(mine), '--theirs': theirs, '--on-theirs': inkOn(theirs) };
}

/* ===== 19. Pojedynek ===== */
function rivalPage(d) {
  const him = d.rival;
  const sumPages = r => r.books.reduce((s, x) => s + x.pages, 0);
  const rows = [
    ['punkty', d.points, him.points],
    ['strony', d.pages, sumPages(him)],
    ['książki', d.books.length, him.books.length],
    ['stron na książkę', d.avgPages, sumPages(him) / him.books.length],
    ['najgrubsza', Math.max(...d.books.map(x => x.pages)), Math.max(...him.books.map(x => x.pages))],
  ];
  const wins = rows.filter(([, x, y]) => Math.round(x) > Math.round(y)).length;
  return {
    id: 'rival', theme: 'paper', title: `Pojedynek: ${him.name}`, dur: 7800,
    render(ctx) {
      return [
        say(0, 'Najbliżej w punktach. Rywalizacja roku:'),
        style(h('div', 'wr-duel',
          h('div', 'wr-duel-side from-left', face(d.me), fit(d.name, { max: 13, still: true })),
          delay(h('span', 'wr-vs pop', 'vs'), 700),
          h('div', 'wr-duel-side from-right', face(him), fit(firstName(him.name), { max: 13, still: true }))), duo(d.me, him)),
        style(h('div', 'wr-duel-rows', rows.map(([label, x, y], i) => {
          const left = h('strong', Math.round(x) > Math.round(y) ? 'win' : '', '0');
          const right = h('strong', Math.round(y) > Math.round(x) ? 'win' : '', '0');
          countTo(ctx, left, x, { at: 900 + i * 320, dur: 900 });
          countTo(ctx, right, y, { at: 900 + i * 320, dur: 900 });
          const bar = h('div', 'wr-tug', style(h('i', 'grow-x'), { width: `${(x / (x + y)) * 100}%`, '--d': `${900 + i * 320}ms` }));
          return delay(h('div', 'wr-duel-row rise', left, h('span', '', label), right, bar), 800 + i * 320);
        })), duo(d.me, him)),
        delay(h('p', 'wr-say rise', b(`${wins}:${rows.filter(([, x, y]) => Math.round(y) > Math.round(x)).length} `),
          wins >= 3 ? 'dla Ciebie w tych pięciu kategoriach.' : wins === 2 ? 'i wszystko jeszcze do odrobienia.' : 'Rewanż w przyszłym roku?'), 3000),
      ];
    },
  };
}

/* ===== 20. Wspólne lektury albo unikaty ===== */
function twinPage(d) {
  const [match] = d.matches;
  const { reader, shared } = match;
  return {
    id: 'twin', theme: 'pale', title: `Wspólne książki: ${reader.name}`, dur: 7200,
    render() {
      return [
        say(0, 'Najwięcej wspólnych lektur łączy Cię z osobą'),
        fit(firstName(reader.name), { max: 34, at: 300 }),
        style(h('div', 'wr-venn',
          h('div', 'wr-venn-a from-left', face(d.me)), h('div', 'wr-venn-b from-right', face(reader)),
          h('div', 'wr-venn-mid', shared.slice(0, 3).map((x, i) => style(cover(x, 'pop'), { '--d': `${900 + i * 180}ms`, '--rot': `${(i - (Math.min(3, shared.length) - 1) / 2) * 9}deg` })))), duo(d.me, reader)),
        say(1600, b(books(shared.length)), ` na obu półkach: ${shared.slice(0, 3).map(x => `„${short(title(x), 34)}”`).join(', ')}.`),
        d.uniques.length > 0 && small(2300, `Za to ${d.uniques.length} z ${d.books.length} Twoich książek nie czytał w tym roku nikt inny z ekipy.`),
      ];
    },
  };
}
function uniquePage(d) {
  return {
    id: 'unique', theme: 'pale', title: 'Same unikaty', dur: 6600,
    render() {
      return [
        say(0, 'Książek, których nie czytał w tym roku nikt inny z ekipy, masz'),
        fit(d.uniques.length === d.books.length ? 'komplet' : `${d.uniques.length} z ${d.books.length}`, { max: 34, at: 300, cls: 'wr-caps' }),
        h('div', 'wr-mosaic', d.uniques.slice(0, 12).map((x, i) => delay(cover(x, 'pop'), 600 + i * 90))),
        say(1900, 'Zero wspólnych tytułów. Może w przyszłym roku ktoś coś od Ciebie pożyczy?'),
      ];
    },
  };
}

/* ===== 21. Odznaki ===== */
// Długie nazwy z miękkim łącznikiem: łamią się w dobrym miejscu, gdy zabraknie miejsca
const BADGE_BREAKS = { Bonusmaxxxing: 'Bonus\u00admaxxxing', Dwudziestka: 'Dwudziest\u00adka', Regularność: 'Regular\u00adność' };
function badgesPage(d) {
  const rare = [...d.badges].sort((x, y) => x.owners - y.owners)[0];
  return {
    id: 'badges', theme: 'deep', title: `Odznaki: ${d.badges.length} z ${d.badgesTotal}`, dur: 7600,
    render(ctx) {
      const grid = h('div', 'wr-badges', d.badges.map((x, i) => delay(h('div', `wr-badge pop${x === rare ? ' rare' : ''}`, h('span', 'wr-seal', icon(x.icon)), h('small', '', BADGE_BREAKS[x.name] || x.name)), 500 + i * 90)));
      // Tyle kolumn, żeby rzędy zmieściły się na wysokość ekranu
      const space = ctx.size.h / ctx.size.u - 82;
      const cols = [3, 4, 5].find(c => Math.ceil(d.badges.length / c) * (58 / c + 10.5) <= space) || 5;
      grid.style.setProperty('--cols', String(cols));
      queueMicrotask(() => refreshIcons(ctx.root));
      return [
        fit(`${d.badges.length} ${plural(d.badges.length, 'odznaka', 'odznaki', 'odznak')}`, { max: 28, at: 100 }),
        say(300, `z ${d.badgesTotal} możliwych`),
        grid,
        rare.owners < d.readers.length && say(2400, 'Najrzadsza: ', b(rare.name), rare.owners === 1 ? '. Nie ma jej nikt inny.' : `. ${plural(rare.owners, 'Ma', 'Mają', 'Ma')} ją ${rare.owners} ${plural(rare.owners, 'osoba', 'osoby', 'osób')} z ekipy.`),
      ];
    },
  };
}

/* ===== 22. Rekordy w ekipie ===== */
function goldsPage(d) {
  const gold = d.golds.length > 0;
  const list = gold ? d.golds : d.silvers;
  const shown = list.slice(0, 6);
  // Naklejki tylko w odcieniach, które odcinają się od tła
  const paints = [C.paper, C.light, C.deep, C.pale, C.ink, C.mid].filter(x => contrast(x, C.main) > 1.5);
  const names = items => items.slice(0, 4).map(x => x.label.toLowerCase()).join(', ');
  return {
    id: 'golds', theme: 'main', title: `${gold ? 'Rekordy ekipy' : 'Drugie miejsca'}: ${list.length}`, dur: 7600,
    render() {
      const stickers = h('div', 'wr-stickers', shown.map((x, i) => style(h('div', 'wr-sticker slap', h('span', '', x.label), h('strong', '', x.value)), {
        '--d': `${600 + i * 330}ms`, '--rot': `${[-4, 3, -2, 4, -3, 2][i]}deg`, background: paints[i % paints.length], color: inkOn(paints[i % paints.length]),
      })));
      stickers.style.setProperty('--k', String([1.5, 1.4, 1.25, 1.12, 1, 1][shown.length - 1]));
      return [
        say(0, gold ? 'W tym roku nikt w ekipie nie pobił Cię w' : 'Tuż za rekordem ekipy, czyli drugie miejsce w'),
        fit(`${list.length} ${plural(list.length, 'kategorii', 'kategoriach', 'kategoriach')}`, { max: 24, at: 200 }),
        stickers,
        list.length > shown.length ? small(2900, `I to nie koniec: ${names(list.slice(6))}.`)
          : gold && d.silvers.length > 0 && small(2900, `Drugie miejsce: ${names(d.silvers)}.`),
      ];
    },
  };
}

/* ===== 23. Karta czytelnicza ===== */
function cardPage(d) {
  const card = CARDS[d.card];
  const { bg, art } = cardArt(d.card);
  const n = TRAITS.length;
  const point = (i, r) => [100 + Math.sin((i / n) * Math.PI * 2) * r, 100 - Math.cos((i / n) * Math.PI * 2) * r];
  return {
    id: 'card', theme: 'light', title: `Twoja karta: ${card.name}. ${card.line}`, dur: 10500,
    render(ctx) {
      ctx.at(1500, () => ctx.sfx('win'));
      const ring = r => `<polygon points="${TRAITS.map((_, i) => point(i, r).join()).join(' ')}" fill="none" stroke="${C.ink}" stroke-opacity=".25" stroke-width=".8"/>`;
      const radar = svg('-50 4 300 190', `${ring(76)}${ring(50)}${ring(25)}<polygon class="area" fill="${C.deep}" fill-opacity=".85"/>
        ${TRAITS.map((t, i) => { const [x, y] = point(i, 86); return `<text x="${x}" y="${y + 3}" text-anchor="${x > 105 ? 'start' : x < 95 ? 'end' : 'middle'}">${t.label}</text>`; }).join('')}`, 'wr-radar fade');
      const area = radar.querySelector('.area');
      ctx.tween({ at: 3300, dur: 1300, ease: ease.back, on: k => {
        area.setAttribute('points', TRAITS.map((_, i) => point(i, Math.max(0, d.radar[i] * 76 * k)).join()).join(' '));
      } });
      delay(radar, 3000);
      const mates = d.others.slice(0, 6);
      return [
        say(0, 'Każdy w ekipie dostaje swoją kartę. Twoja to'),
        h('div', 'wr-card', h('div', 'wr-card-in',
          h('div', 'wr-card-back', svg('0 0 100 140', Array.from({ length: 35 }, (_, i) => `<circle cx="${10 + (i % 5) * 20}" cy="${10 + Math.floor(i / 5) * 20}" r="6" fill="${[C.light, C.mid, C.soft][i % 3]}"/>`).join(''))),
          style(h('div', 'wr-card-front', style(h('div', 'wr-card-art', svg('0 0 200 200', art, '', true)), { background: bg }), h('div', 'wr-card-name', fit(card.name, { max: 15, still: true }))), {}))),
        say(2300, card.line),
        radar,
        mates.length > 0 && delay(h('p', 'wr-small rise', 'Reszta talii: ', mates.map((r, i) => `${firstName(r.name)} – ${CARDS[d.cards.get(r.key)].name}${i < mates.length - 1 ? ', ' : '.'}`).join('')), 5200),
      ];
    },
  };
}

/* ===== 24. Drobnica: ciekawostki z tytułów ===== */
function triviaPage(d) {
  const { letter, word } = d.words;
  const tones = [C.light, C.deep, C.soft, C.pale, C.mid, C.light];
  const tiles = [];
  tiles.push([String(title(d.longestTitle).length), 'znaków ma najdłuższy tytuł:', short(title(d.longestTitle), 48)]);
  if (letter) tiles.push([letter[0].toUpperCase(), 'to najczęstsza litera w Twoich tytułach.', `Pada ${letter[1]} ${plural(letter[1], 'raz', 'razy', 'razy')}`]);
  if (word) tiles.push([word[0], 'to słowo wraca w tytułach najczęściej:', `${word[1]} razy`]);
  tiles.push([num(d.avgPages), 'stron ma Twoja przeciętna książka.', d.others.length ? `W całej ekipie: ${num(d.crew.pages / d.crew.books)}` : '']);
  tiles.push([dec(d.perDay), 'stron dziennie, licząc każdy dzień roku.', 'Także te z zerem']);
  if (d.comments.written + d.comments.received > 0) tiles.push([String(d.comments.written), `${plural(d.comments.written, 'komentarz', 'komentarze', 'komentarzy')} od Ciebie pod książkami ekipy.`, `Od innych pod Twoimi: ${d.comments.received}`]);
  const shown = tiles.slice(0, 6);
  return {
    id: 'trivia', theme: 'paper', title: 'Ciekawostki', dur: 8600,
    render() {
      return [
        fit('Drobnica', { max: 26, at: 0, cls: 'wr-caps' }),
        h('div', 'wr-tiles', shown.map(([big, text, note], i) => style(h('div', 'wr-tile pop', fit(big, { max: 14, still: true }), h('p', '', text), note ? h('small', '', note) : null), {
          background: tones[i], color: inkOn(tones[i]), '--d': `${300 + i * 220}ms`,
        }))),
      ];
    },
  };
}

/* ===== 25. Co dalej ===== */
function nextPage(d) {
  const list = [...d.current.map(x => ({ ...x, tag: 'w toku' })), ...d.queue];
  const finish = new Date(new Date(d.year, 0, 1 + d.lastDay).getTime() + d.queueDays * 864e5);
  const far = finish.getFullYear() - d.year;
  return {
    id: 'next', theme: 'deep', title: `Co dalej: ${books(list.length)}`, dur: 7400,
    render() {
      const fan = list.slice(0, 7);
      return [
        say(0, `W ${d.year + 1} wchodzisz z zapasem`),
        fit(booksGen(list.length), { max: 30, at: 200 }),
        h('div', 'wr-fan', fan.map((x, i) => style(cover(x, 'fan'), { '--i': String(i - (fan.length - 1) / 2), '--d': `${500 + i * 120}ms` }))),
        delay(h('p', 'wr-say rise', d.current.length ? ['W toku: ', b(String(d.current.length)), '. '] : null, d.queue.length ? ['Czeka w kolejce: ', b(String(d.queue.length)), '. '] : null), 1500),
        far < 40 && delay(h('p', 'wr-say rise', 'W tegorocznym tempie skończysz to wszystko ', b(`${finish.getDate()} ${MONTHS_OF[finish.getMonth()]} ${finish.getFullYear()}`), '. ',
          far <= 1 ? 'Pod warunkiem, że nic nowego nie wpadnie. Ha, ha.' : 'Może pora przestać dokładać?'), 2100),
      ];
    },
  };
}

/* ===== 26. Obietnica: cel roku ===== */
function promisePage(d) {
  const { goal } = d;
  const read = d.finished.length;
  const extra = read - goal;
  const over = new Date() >= new Date(d.year + 1, 0, 1);
  const hit = extra >= 0 ? new Date(d.finished[goal - 1].created_at) : null;
  return {
    id: 'promise', theme: 'pale', title: `Cel: ${books(goal)}, przeczytane: ${read}`, dur: 7800,
    render(ctx) {
      // Jedna książka = jeden grzbiet: wypełniony, gdy przeczytana, pusty, gdy zabrakło, w innym kolorze ponad cel
      const n = Math.max(goal, read);
      const room = clamp(ctx.size.h / ctx.size.u - 108, 42, 90);
      const sizeFor = cols => Math.min(88 / cols, (room / Math.ceil(n / cols)) * 0.72, 24);
      const cols = Array.from({ length: Math.min(n, 40) }, (_, i) => i + 1).reduce((best, c) => (sizeFor(c) >= sizeFor(best) ? c : best), 1);
      const grid = style(h('div', 'wr-promise', Array.from({ length: n }, (_, i) => h('span', i >= goal ? 'extra' : i < read ? 'read' : '',
        i < read && delay(h('i', 'pop'), 900 + (i / read) * 2000)))), { '--cols': String(cols), '--cell': `calc(var(--u) * ${sizeFor(cols)})` });
      if (hit) ctx.at(3000, () => ctx.sfx('win'));
      const verdict = extra > 0 ? ['Słowo dotrzymane, i to z górką: ', b(`${extra} ${plural(extra, 'książka', 'książki', 'książek')} ponad plan`), '.']
        : extra === 0 ? ['Słowo dotrzymane, ', b('co do książki'), '.']
          : !over ? ['Do celu brakuje jeszcze ', b(booksGen(-extra)), '. Czas do 31 grudnia.']
            : ['Do celu zabrakło ', b(booksGen(-extra)), read >= goal * 0.75 ? '. Prawie!' : '. Nowy rok, nowa liczba.'];
      return [
        say(0, `Cel na ${d.year}: `, b(books(goal)), '. Przeczytane:'),
        fit(String(read), { max: 52, at: 300, cls: 'wr-giant' }),
        grid,
        say(3000, verdict),
        hit && small(3500, `Cel padł ${hit.getDate()} ${MONTHS_OF[hit.getMonth()]}.`),
      ];
    },
  };
}

/* ===== 27. Cel na kolejny rok ===== */
function askPage(d) {
  const year = d.year + 1;
  return {
    id: 'ask', theme: 'ink', title: `Ile książek w ${year}?`, dur: 15000,
    render(ctx) {
      let touched = false;
      const pace = h('p', 'wr-say wr-center');
      const note = h('p', 'wr-small wr-center', 'Zmienisz go w każdej chwili na Starcie.');
      note.setAttribute('role', 'status');
      const save = h('button', 'wr-cta', 'Ustaw cel');
      save.type = 'button';
      const picker = goalPicker({ start: d.askedGoal || Math.max(1, d.finished.length), typed: false, label: 'Liczba książek', change: n => {
        pace.textContent = rate(n, year);
        save.disabled = false;
        save.textContent = 'Ustaw cel';
        if (touched) ctx.setDur(Infinity);  // ktoś wybiera: strona czeka
      } });
      picker.init();
      picker.node.addEventListener('pointerdown', () => { touched = true; });
      picker.node.addEventListener('keydown', () => { touched = true; });
      save.addEventListener('click', async () => {
        ctx.setDur(Infinity);
        const n = picker.value();
        save.disabled = true;
        try {
          await saveYearGoal(year, n);
          d.askedGoal = n;
          save.textContent = 'Zapisane';
          note.textContent = 'Trzymamy za słowo. Za rok to sprawdzimy.';
          ctx.sfx('win');
          ctx.setDur(ctx.now() + 2600);
        } catch (err) {
          save.disabled = false;
          note.textContent = `Nie udało się zapisać. ${friendlyError(err)}`;
        }
      });
      return [
        say(0, d.finished.length ? `W ${d.year} wyszło ${d.finished.length}. A ile książek w` : 'Ile książek w'),
        fit(`${year}?`, { max: 40, at: 200, cls: 'wr-giant' }),
        delay(h('div', 'wr-ask rise', picker.node, pace, save, note), 700),
      ];
    },
  };
}

/* ===== 28. Finał ===== */
function finalPage(d) {
  return {
    id: 'final', theme: 'main', title: 'Podsumowanie roku', dur: Infinity,
    render(ctx) {
      ctx.at(300, () => ctx.sfx('win'));
      const button = (cls, text, fn) => {
        const node = h('button', `wr-cta ${cls}`, text);
        node.type = 'button';
        node.addEventListener('click', () => fn(node));
        return node;
      };
      const link = (href, text) => {
        const node = h('a', '', text);
        Object.assign(node, { href, target: '_blank', rel: 'noopener' });
        return node;
      };
      const hero = d.ratings.ups[0] || d.topBook;
      const stats = [
        [num(d.books.length), plural(d.books.length, 'książka', 'książki', 'książek')], [num(d.pages), 'stron'],
        [`#${d.me.place}`, 'w ekipie'], [num(d.points), 'punktów'],
      ];
      const { bg, art } = cardArt(d.card);
      return [
        h('div', 'wr-poster slap',
          h('div', 'wr-poster-head', fit(d.name, { max: 24, still: true }), h('span', '', String(d.year))),
          style(h('div', 'wr-poster-covers', d.books.slice(ctx.size.h / ctx.size.u > 195 ? -12 : -6).map(x => cover(x))), { '--cols': String(clamp(d.books.length, 4, 6)) }),
          h('div', 'wr-poster-stats', stats.map(([v, l]) => h('div', '', fit(v, { max: 13, still: true }), h('span', '', l)))),
          h('div', 'wr-poster-foot',
            style(h('div', 'wr-poster-art', svg('0 0 200 200', art, '', true)), { background: bg }),
            h('dl', '',
              h('dt', '', 'Karta'), h('dd', '', CARDS[d.card].name),
              h('dt', '', d.ratings.ups[0] ? 'Hit roku' : 'Najwięcej punktów'), h('dd', '', short(title(hero), 38)),
              h('dt', '', 'Najlepszy miesiąc'), h('dd', '', MONTHS[d.bestMonth.m])))),
        delay(h('p', 'wr-say rise wr-center', `Do przeczytania w ${d.year + 1}!`), 700),
        delay(h('div', 'wr-actions rise',
          button('', 'Udostępnij', node => sharePoster(d, node)),
          button('ghost', 'Od początku', () => ctx.restart()),
          button('ghost', 'Zamknij', () => ctx.close())), 900),
        // Podpis wymagany przez licencję utworu
        delay(h('p', 'wr-credit fade', 'Muzyka: „Backbay Lounge”, ', link('https://incompetech.com', 'Kevin MacLeod'), ', ', link('https://creativecommons.org/licenses/by/4.0/deed.pl', 'CC BY 4.0'), ', skrócona'), 1100),
      ];
    },
  };
}

/* ----- Kolejność i warunki ----- */
export function buildSlides(d) {
  const { ratings } = d;
  const rated = ratings.ups.length + ratings.mids.length + ratings.downs.length;
  const n = d.books.length;
  const distinctPages = new Set(d.finished.map(x => x.pages)).size;
  return [
    coverPage(d),
    d.others.length > 0 && crewPage(d),
    booksPage(d),
    pagesPage(d),
    distancePage(d),
    n >= 2 && calendarPage(d),
    n >= 3 && monthsPage(d),
    n >= 5 && Math.max(...d.weekdays) >= 2 && weekdayPage(d),
    d.finished.length >= 4 && distinctPages >= 3 && quizPage(d),
    d.longest && brickPage(d),
    d.speed && speedPage(d),
    d.dated.length >= 3 && d.year - d.dated[0].published_year >= 3 && timePage(d),
    d.authors.length >= 2 && authorsPage(d),
    rated >= 2 && ratingsPage(d),
    ratings.ups.length > 0 && hitPage(d),
    d.boost.points > 0 && boostPage(d),
    d.others.length > 0 && racePage(d),
    d.others.length > 0 && rankPage(d),
    d.rival && rivalPage(d),
    d.matches.length > 0 ? twinPage(d) : d.others.length > 0 && n >= 4 && uniquePage(d),
    d.badges.length > 0 && badgesPage(d),
    d.golds.length + d.silvers.length > 0 && goldsPage(d),
    n >= 3 && triviaPage(d),
    cardPage(d),
    d.current.length + d.queue.length > 0 && nextPage(d),
    d.goal && promisePage(d),
    d.askGoal && askPage(d),
    finalPage(d),
  ].filter(Boolean);
}
