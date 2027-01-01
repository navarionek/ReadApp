import { closeOnBack, settled } from './back.js';
import { el, icon, refreshIcons } from './ui.js';

/* ----------------- „Na pewno?” po naszemu (zamiast systemowego okienka) ----------------- */
// await ask({ title, text, yes, no, sign, book, danger }) → true, gdy ktoś potwierdził. Tło, Escape i „Wstecz” = nie.
// book: element okładki; wtedy zamiast samej naklejki ze znaczkiem jest okładka z naklejką w rogu.
// input: podpowiedź w polu tekstowym; wtedy wynikiem jest wpisany tekst ('' = rezygnacja).
export function ask({ title, text, yes = 'Usuń', no = 'Zostaw', sign = 'trash-2', book = null, danger = true, input = null }) {
  return new Promise(resolve => {
    const before = document.activeElement;
    const field = input === null ? null : el('input', { type: 'text', class: 'plain-input', maxlength: '30', placeholder: input, 'aria-label': title, autocomplete: 'off' });
    const noBtn = el('button', { type: 'button', class: 'btn btn-outline', text: no });
    const yesBtn = el('button', { type: 'submit', class: `btn ${danger ? 'btn-danger' : 'btn-primary'}`, text: yes });
    const badge = el('div', { class: 'modal-icon ask-sign' }, [icon(sign)]);
    const overlay = el('div', { class: 'modal ask', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'ask-title', ...(text ? { 'aria-describedby': 'ask-text' } : {}) }, [
      el('form', { class: 'modal-content ask-card' }, [
        book ? el('div', { class: 'ask-book' }, [book, badge]) : badge,
        el('h2', { id: 'ask-title', class: 'modal-title', text: title }),
        ...(text ? [el('p', { id: 'ask-text', text })] : []),
        ...(field ? [field] : []),
        el('div', { class: 'ask-actions' }, [noBtn, yesBtn]),
      ]),
    ]);

    let done = false;
    const finish = async answer => {
      if (done) return;
      done = true;
      window.removeEventListener('keydown', onKey, true);
      overlay.remove();
      released();
      before?.focus?.({ preventScroll: true });
      await settled();  // nasz wpis w historii zdjęty: dalej można zamykać okna pod spodem
      resolve(answer);
    };
    const refuse = () => finish(field ? '' : false);
    // Na window i przed innymi: Escape zamyka tylko pytanie, a nie też okno pod nim
    const onKey = e => {
      if (e.key === 'Escape') refuse();
      else if (e.key === 'Tab') {
        const stops = [field, noBtn, yesBtn].filter(Boolean);
        const at = stops.indexOf(document.activeElement);
        stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
      } else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    overlay.querySelector('form').addEventListener('submit', e => {
      e.preventDefault();
      finish(field ? field.value.trim() : true);
    });
    noBtn.addEventListener('click', refuse);
    overlay.addEventListener('click', e => { if (e.target === overlay) refuse(); });
    window.addEventListener('keydown', onKey, true);
    document.body.appendChild(overlay);
    const released = closeOnBack(refuse);
    refreshIcons();
    (field || noBtn).focus({ preventScroll: true });
  });
}
