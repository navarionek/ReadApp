import { GOLD, INK, lerp, PAPER } from './kit.js';

/* ----------------- Reklama: kot i kciuk (wycinanki SVG) ----------------- */
const NS = 'http://www.w3.org/2000/svg';
export function group(parent, markup = '') {
  const g = document.createElementNS(NS, 'g');
  g.innerHTML = markup;
  parent.append(g);
  return g;
}
const set = (node, attrs) => { for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v); };
const vis = (node, on) => { node.style.display = on ? '' : 'none'; };

export class Cat {
  constructor(parent, { fur = INK, inner = '#e87ba4', eye = GOLD, line = PAPER, body = true } = {}) {
    const g = this.g = group(parent);
    const whisker = side => [[-18, 92], [0, 128], [18, 166]].map(([d, y]) => `<path d="M${side * 205} ${y}Q${side * 330} ${y + d - 12} ${side * 455} ${y + d * 2.4 - 20}"/>`).join('');
    g.innerHTML = `
      ${body ? `<path d="M-250 250C-420 420-500 640-500 1100H500C500 640 420 420 250 250z" fill="${fur}"/>` : ''}
      <g class="ears"><path d="M-325-40L-352-392L-120-292zM325-40L352-392L120-292z" fill="${fur}" stroke="${fur}" stroke-width="44" stroke-linejoin="round"/>
      <path d="M-296-130L-318-326L-188-272zM296-130L318-326L188-272z" fill="${inner}" stroke="${inner}" stroke-width="18" stroke-linejoin="round"/></g>
      <path d="M0-322C250-322 385-170 385 42C385 262 220 385 0 385S-385 262-385 42C-385-170-250-322 0-322z" fill="${fur}"/>
      <g class="eyes">${[-1, 1].map(s => `<g transform="translate(${s * 158} 6)"><ellipse rx="112" ry="120" fill="${eye}"/><g class="pupil"><ellipse class="slit" rx="60" ry="92" fill="${INK}"/><circle cx="26" cy="-38" r="20" fill="${PAPER}"/></g>
        <path class="lid" fill="${fur}"/><path class="bag" d="M-82 128Q0 172 82 128" fill="none" stroke="${line}" stroke-opacity=".5" stroke-width="8" stroke-linecap="round"/></g>`).join('')}</g>
      <g class="whisk" fill="none" stroke="${line}" stroke-width="9" stroke-linecap="round">${whisker(-1)}${whisker(1)}</g>
      <path d="M-34 148Q0 134 34 148Q28 182 0 192Q-28 182-34 148z" fill="${inner}"/>
      <path class="lips" fill="none" stroke="${line}" stroke-width="10" stroke-linecap="round"/>
      <path class="mouth" fill="${inner}"/>
      <g class="specs" fill="none" stroke="${PAPER}" stroke-width="16"><circle cx="-158" cy="6" r="136"/><circle cx="158" cy="6" r="136"/><path d="M-24-20Q0-40 24-20M-292-20L-372-64M292-20L372-64" stroke-linecap="round"/></g>
      <g class="shades"><path d="M-330-78H330V-30H-330z" fill="${PAPER}"/><path d="M-306-78H-16L-34 88Q-42 122-82 122H-238Q-278 122-286 88zM306-78H16L34 88Q42 122 82 122H238Q278 122 286 88z" fill="${PAPER}"/><path d="M-282-54H-44L-58 78Q-62 98-88 98H-236Q-258 98-262 78zM282-54H44L58 78Q62 98 88 98H236Q258 98 262 78z" fill="#6250d6"/><path d="M-250-54H-190L-226 98H-262zM74-54H134L98 98H62z" fill="#b9b3ff"/></g>
      <g class="crown"><path d="M-170 0L-204-190L-98-104L0-232L98-104L204-190L170 0z" fill="${GOLD}" stroke="${GOLD}" stroke-width="26" stroke-linejoin="round"/><circle cx="0" cy="-58" r="24" fill="#6250d6"/><circle cx="-98" cy="-48" r="17" fill="#e34948"/><circle cx="98" cy="-48" r="17" fill="#e34948"/></g>`;
    this.q = {};
    for (const c of ['ears', 'whisk', 'lips', 'mouth', 'specs', 'shades', 'crown']) this.q[c] = g.querySelector(`.${c}`);
    for (const c of ['pupil', 'slit', 'lid', 'bag']) this.q[c] = [...g.querySelectorAll(`.${c}`)];
  }

  // look: wzrok -1..1, lid: powieki 0 (szeroko) .. 1 (śpi), slit: szerokość źrenic, mouth: otwarty pyszczek
  pose({ x, y, s = 1, r = 0, look = [0, 0], lid = 0.12, slit = 46, mouth = 0, specs = 0, shades = null, crown = null, bags = 0, ears = 0, sx = 1, sy = 1 }) {
    const { q } = this;
    this.g.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${r.toFixed(3)}) scale(${(s * sx).toFixed(4)} ${(s * sy).toFixed(4)})`);
    q.pupil.forEach(p => p.setAttribute('transform', `translate(${(look[0] * (88 - slit * 0.55)).toFixed(2)} ${(look[1] * 30).toFixed(2)})`));
    q.slit.forEach(p => p.setAttribute('rx', slit.toFixed(2)));
    const edge = lerp(-128, 128, lid);
    q.lid.forEach(p => p.setAttribute('d', `M-124-132H124V${edge.toFixed(1)}Q0 ${(edge + 30 * (1 - lid * 2) * 0.6).toFixed(1)}-124 ${edge.toFixed(1)}z`));
    q.bag.forEach(p => { p.style.opacity = bags; });
    q.ears.setAttribute('transform', `translate(0 ${(ears * 24).toFixed(2)}) scale(${(1 + ears * 0.03).toFixed(4)} 1)`);
    const o = mouth * 74;
    q.lips.setAttribute('d', `M0 192V214Q-8 250-52 250Q-88 248-96 218M0 214Q8 250 52 250Q88 248 96 218`);
    q.mouth.setAttribute('d', o < 2 ? '' : `M-46 250Q0 226 46 250Q${44} ${250 + o * 1.5} 0 ${250 + o * 1.6}Q-44 ${250 + o * 1.5}-46 250z`);
    vis(q.specs, specs > 0);
    vis(q.shades, shades !== null);
    if (shades !== null) q.shades.setAttribute('transform', `translate(0 ${shades.y.toFixed(1)}) rotate(${shades.r.toFixed(2)})`);
    vis(q.crown, crown !== null);
    if (crown !== null) q.crown.setAttribute('transform', `translate(${(crown.x ?? 0).toFixed(1)} ${(-292 + crown.y).toFixed(1)}) rotate(${(crown.r ?? 0).toFixed(2)})`);
  }
}

// Łapa: tip = czubek, rośnie od dołu kadru
export function paw(parent, fur = INK, beans = '#e87ba4') {
  const g = group(parent, `<rect x="-88" y="-88" width="176" height="1300" rx="88" fill="${fur}" stroke="#4a4038" stroke-width="10"/><g fill="${beans}"><ellipse cx="0" cy="26" rx="44" ry="36"/><circle cx="-48" cy="-26" r="18"/><circle cx="-17" cy="-48" r="19"/><circle cx="19" cy="-48" r="19"/><circle cx="50" cy="-26" r="18"/></g>`);
  return (x, y, r, on = true) => { vis(g, on); g.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${r.toFixed(2)})`); };
}

// Kciuk widza: ten sam przez cały film. Czubek w (x, y), ręka zawsze wychodzi zza prawego dolnego rogu
export class Thumb {
  constructor(parent) {
    const g = this.g = group(parent);
    const shape = 'M0-6C66-6 112 44 118 128C124 214 126 300 142 392C164 520 176 800 176 1900H-176C-176 800-160 520-140 392C-126 300-124 214-118 128C-112 44-66-6 0-6z';
    g.innerHTML = `<path d="${shape}" fill="#15110e" fill-opacity=".22" transform="translate(34 26)"/><path d="${shape}" fill="${GOLD}"/>
      <path d="M60 14C96 42 114 82 118 128C124 214 126 300 142 392C164 520 176 800 176 1900H96C100 900 92 560 78 400C68 280 82 120 60 14z" fill="#eda100"/>
      <path d="M0 22C50 22 78 58 80 112V156Q78 206 0 206T-80 156V112C-78 58-50 22 0 22z" fill="${PAPER}"/><path d="M-77 168Q0 134 77 168Q68 206 0 206T-77 168z" fill="#ffe6a3"/>
      <path d="M-82 372Q-20 392 52 374M-90 404Q-16 428 66 406M-62 440Q-10 454 40 441" fill="none" stroke="#15110e" stroke-opacity=".32" stroke-width="9" stroke-linecap="round"/>`;
  }

  put({ x, y, press = 0, o = 1 }) {
    vis(this.g, o > 0);
    const a = Math.atan2(1230 - x, 2700 - y);
    const s = 1.06 - press * 0.06;
    set(this.g, { transform: `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${((-a * 180) / Math.PI).toFixed(3)}) scale(${(s * (1 + press * 0.05)).toFixed(4)} ${s.toFixed(4)})` });
  }
}
