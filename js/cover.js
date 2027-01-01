/* ----------------- Litery dopasowane szerokością do linii (Anybody) ----------------- */
// Wspólne dla zaproszenia (zaproszenie/invite.js) i powitania (js/welcome.js). Bez zależności od reszty apki.
// max = największe pismo jako ułamek szerokości linii; maxVh = jako ułamek wysokości ekranu
export function fit(text, { max = 0.3, maxVh = 0.3 } = {}) {
  const node = h('span', 'fit', h('span', '', text));
  Object.assign(node.dataset, { max, maxVh });
  return node;
}

export function fitAll(root = document) {
  root.querySelectorAll('.fit').forEach(node => {
    const line = node.firstChild;
    const target = node.clientWidth;
    if (!target) return;
    node.classList.add('measuring');
    let size = Math.min(target * node.dataset.max, window.innerHeight * node.dataset.maxVh);
    // Im węższe litery, tym cieńsze, bo inaczej zlewają się w plamę
    const widthAt = pct => {
      node.style.setProperty('--wdth', `${pct}%`);
      node.style.setProperty('--wght', String(Math.round(720 + 180 * Math.min(1, (pct - 50) / 45))));
      return line.offsetWidth;
    };
    node.style.fontSize = `${size}px`;
    const narrow = widthAt(50);
    if (narrow > target) {
      size *= (target / narrow) * 0.99;
      node.style.fontSize = `${size}px`;
    } else if (widthAt(150) > target) {
      let lo = 50;
      let hi = 150;
      for (let i = 0; i < 7; i++) {
        const mid = (lo + hi) / 2;
        if (widthAt(mid) <= target) lo = mid; else hi = mid;
      }
      widthAt(lo);
    }
    void node.offsetWidth;  // szerokość ustalona, zanim wrócą animacje
    node.classList.remove('measuring');
  });
}

// Tekst zawsze jako węzeł tekstowy (imię i nazwy pochodzą od ludzi)
export function h(tag, cls, ...children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.append(...children);
  return node;
}

/* ----- Kolor z imienia ----- */
// Zaproszenie i powitanie startują z tym samym kolorem
export const PERSON_COLORS = ['#eb6834', '#2a78d6', '#eda100', '#e87ba4', '#1baf7a', '#6250d6', '#e34948'];
export const hash = text => [...text].reduce((a, c) => Math.imul(a ^ c.codePointAt(0), 16777619) >>> 0, 2166136261);
export const nameColor = name => PERSON_COLORS[hash(name.toLowerCase()) % PERSON_COLORS.length];
