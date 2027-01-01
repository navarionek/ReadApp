import * as K from '../kit.js';

/* ----------------- Mól książkowy: skrzydła to otwarta książka ----------------- */
const { C, TAU, lerp, clamp } = K;
export const PEOPLE = {
  ja: { name: 'Ty', cover: C.orange, dark: '#a83f14', fur: '#f3d9a4', furDark: '#d9b471' },
  zosia: { name: 'Zosia', cover: C.pink, dark: '#9c1f60', fur: '#ffd9ec', furDark: '#e7a3c6' },
  bartek: { name: 'Bartek', cover: C.indigo, dark: '#3532a0', fur: '#d9dcff', furDark: '#a5a9ec' },
  hania: { name: 'Hania', cover: C.green, dark: '#0d6b49', fur: '#cdf3e0', furDark: '#8fd3b3' },
  leon: { name: 'Leon', cover: C.teal, dark: '#07566a', fur: '#c9eef5', furDark: '#8bcad8' },
};

// Skrzydło jako kartka z okładką pod spodem. q: -1 lewe, 1 prawe; flap 0 = płasko, 1 = złożone
function wing(ctx, who, q, flap, { w, h, top, tilt, lines, bites = 0 }) {
  const a = flap * 1.25;
  const N = 8;
  const pt = (u, v, grow = 0) => {
    // Kartka lekko wygięta i w perspektywie: dalszy brzeg przy złożeniu rośnie
    const x = Math.sin(u * 1.35) / Math.sin(1.35) * (w + grow) * Math.cos(a);
    const k = 1 + u * Math.sin(a) * 0.32;
    const y = top - Math.sin(u * Math.PI * 0.55) * 26 + ((v - 0.5) * (h + grow * 2) + 0) * k + h / 2 - u * tilt;
    return [q * (18 + x), y];
  };
  const shape = grow => {
    const p = [];
    for (let i = 0; i <= N; i++) p.push(pt(i / N, 0, grow));
    for (let i = N; i >= 0; i--) p.push(pt(i / N, 1, grow));
    return p;
  };
  K.poly(ctx, shape(16), who.cover);
  for (let s = 2; s >= 0; s--) { ctx.save(); ctx.translate(q * s * 4, s * 4); K.poly(ctx, shape(0), ['#fff6e4', '#dccba4', '#f2e4c8'][s]); ctx.restore(); }
  // Cień przy grzbiecie
  ctx.save();
  ctx.beginPath(); shape(0).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.clip();
  const g = ctx.createLinearGradient(0, 0, q * w * 0.5, 0);
  g.addColorStop(0, 'rgb(90 60 20 / 0.42)'); g.addColorStop(1, 'rgb(90 60 20 / 0)');
  ctx.fillStyle = g; ctx.fillRect(-w * 2, -900, w * 4, 2000);
  ctx.strokeStyle = 'rgb(21 17 14 / 0.55)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  for (let k = 0; k < lines; k++) {
    const v = 0.15 + (k * 0.74) / Math.max(1, lines - 1);
    const end = k === lines - 1 ? 0.6 : 0.9;
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) { const [x, y] = pt(lerp(0.2, end, i / 6), v); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    ctx.stroke();
  }
  ctx.restore();
  if (flap > 0.02) { ctx.fillStyle = `rgb(21 17 14 / ${0.22 * flap})`; ctx.beginPath(); shape(0).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.fill(); }
}

function antenna(ctx, who, q, t, perk) {
  ctx.strokeStyle = who.dark; ctx.lineCap = 'round';
  const at = k => [q * (26 + k * 92 + Math.sin(k * 2.4) * 18), -92 - Math.sin(k * 1.9) * (112 * perk) - k * 14 + Math.sin(t * 5 + k * 3 + q) * 7 * k];
  ctx.lineWidth = 8; ctx.beginPath();
  for (let i = 0; i <= 10; i++) { const [x, y] = at(i / 10); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
  ctx.stroke();
  ctx.lineWidth = 5;
  for (let i = 3; i <= 10; i++) { const [x, y] = at(i / 10); const l = 26 * Math.sin((i / 10) * Math.PI * 0.85) + 7; ctx.beginPath(); ctx.moveTo(x - l * 0.5 * q, y - l); ctx.lineTo(x, y); ctx.lineTo(x + l * 0.7 * q, y - l * 0.3); ctx.stroke(); }
}

const fuzz = (ctx, x, y, rx, ry, color, n, t, deep = 0.12) => {
  ctx.fillStyle = color; ctx.beginPath();
  for (let i = 0; i <= n * 2; i++) { const a = (i / (n * 2)) * TAU; const r = i % 2 ? 1 : 1 + deep + 0.03 * Math.sin(i * 3 + t * 6); const px = x + Math.cos(a) * rx * r; const py = y + Math.sin(a) * ry * r; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
  ctx.fill();
};

/**
 * Mól od przodu; (0,0) = środek głowy.
 * look [-1..1, -1..1], eyes: open | half | shut | wide | happy, mouth: smile | flat | talk | munch | grin | wobble
 */
export function moth(ctx, { x, y, s = 1, r = 0, who = 'ja', flap = 0, t = 0, look = [0, 0], eyes = 'open', mouth = 'smile', talk = 0, perk = 1, tie = false, specs = true, body = true, red = 0, feet = true, wings = true, twitch = 0, sweat = 0 }) {
  const p = PEOPLE[who];
  ctx.save();
  ctx.translate(x, y); ctx.rotate(r); ctx.scale(s, s);
  if (wings) for (const q of [-1, 1]) {
    wing(ctx, p, q, clamp(flap * 0.85 + 0.1), { w: 215, h: 190, top: 118, tilt: -46, lines: 4 });
    wing(ctx, p, q, flap, { w: 318, h: 262, top: -106, tilt: 66, lines: 6 });
  }
  if (body) {
    if (feet) { ctx.strokeStyle = p.dark; ctx.lineWidth = 11; ctx.lineCap = 'round'; for (const q of [-1, 1]) for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.moveTo(q * 48, 150 + i * 62); ctx.quadraticCurveTo(q * 104, 158 + i * 66, q * (96 - i * 12), 208 + i * 62 + Math.sin(t * 8 + i + q) * 4); ctx.stroke(); } }
    fuzz(ctx, 0, 182, 66, 128, p.furDark, 22, t, 0.08);
    for (let i = 0; i < 3; i++) { ctx.fillStyle = p.cover; ctx.beginPath(); ctx.ellipse(0, 196 + i * 38, 56 - i * 8, 10, 0, 0, TAU); ctx.fill(); }
    fuzz(ctx, 0, 92, 98, 58, p.fur, 20, t, 0.16);
    if (tie) { K.poly(ctx, [[-20, 104], [20, 104], [12, 134], [-12, 134]], C.red); K.poly(ctx, [[-13, 134], [13, 134], [28, 250], [0, 282], [-28, 250]], C.red); K.poly(ctx, [[-20, 196], [24, 168], [26, 192], [-23, 222]], '#fff6e4'); }
  }
  antenna(ctx, p, -1, t, perk); antenna(ctx, p, 1, t, perk);
  fuzz(ctx, 0, 0, 118, 104, p.fur, 30, t, 0.07);
  // Policzki
  for (const q of [-1, 1]) { ctx.fillStyle = 'rgb(236 72 153 / 0.28)'; ctx.beginPath(); ctx.ellipse(q * 84, 44, 22, 14, 0, 0, TAU); ctx.fill(); }
  for (const q of [-1, 1]) {
    const ex = q * 50; const ey = -6 + (q > 0 ? twitch * 5 : 0);
    const R = eyes === 'wide' ? 50 : 44;
    ctx.save();
    ctx.beginPath(); ctx.arc(ex, ey, R, 0, TAU); ctx.fillStyle = '#fffdf6'; ctx.fill(); ctx.clip();
    if (red) { ctx.strokeStyle = `rgb(227 73 72 / ${red})`; ctx.lineWidth = 3.5; for (let i = 0; i < 7; i++) { const a = i * 0.9 + q; ctx.beginPath(); ctx.moveTo(ex + Math.cos(a) * R, ey + Math.sin(a) * R); ctx.lineTo(ex + Math.cos(a + 0.18) * R * 0.74, ey + Math.sin(a + 0.18) * R * 0.74); ctx.lineTo(ex + Math.cos(a - 0.1) * R * 0.56, ey + Math.sin(a - 0.1) * R * 0.56); ctx.stroke(); } }
    const pr = eyes === 'wide' ? 15 : 24;
    const px = ex + look[0] * 20; const py = ey + look[1] * 20;
    K.disc(ctx, px, py, pr, C.ink); K.disc(ctx, px - pr * 0.3, py - pr * 0.38, pr * 0.32, '#fff');
    const lid = { half: 0.5, shut: 1, flat: 0.42 }[eyes] ?? 0;
    const cover = clamp(lid + (q > 0 ? twitch * 0.35 : 0));
    if (cover) { ctx.fillStyle = p.furDark; ctx.fillRect(ex - R, ey - R, R * 2, R * 2 * cover); ctx.fillStyle = C.ink; ctx.fillRect(ex - R, ey - R + R * 2 * cover - 4, R * 2, 7); }
    if (eyes === 'happy') { ctx.fillStyle = p.fur; ctx.fillRect(ex - R, ey - R, R * 2, R * 2); ctx.strokeStyle = C.ink; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(ex, ey + 12, 22, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke(); }
    ctx.restore();
    if (specs) { ctx.strokeStyle = C.ink; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(ex, ey, R + 2, 0, TAU); ctx.stroke(); }
  }
  if (specs) { ctx.strokeStyle = C.ink; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(-7, -14); ctx.quadraticCurveTo(0, -20, 7, -14); ctx.stroke(); }
  ctx.strokeStyle = ctx.fillStyle = C.ink; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath();
  if (mouth === 'smile') { ctx.arc(0, 50, 18, 0.25, Math.PI - 0.25); ctx.stroke(); }
  else if (mouth === 'flat') { ctx.moveTo(-18, 64); ctx.lineTo(18, 64); ctx.stroke(); }
  else if (mouth === 'wobble') { for (let i = 0; i <= 12; i++) { const px = -26 + i * 4.3; const py = 65 + Math.sin(i * 1.5 + t * 22) * 4.5; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); } ctx.stroke(); }
  else if (mouth === 'grin') { ctx.arc(0, 50, 30, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.fillStyle = C.red; ctx.beginPath(); ctx.ellipse(0, 71, 15, 7, 0, 0, TAU); ctx.fill(); }
  else { const o = mouth === 'munch' ? 0.5 + 0.5 * Math.sin(t * 26) : talk; ctx.ellipse(0, 64, 20 - o * 3, 4 + o * 19, 0, 0, TAU); ctx.fill(); }
  if (sweat) { ctx.fillStyle = '#9fc4ff'; ctx.beginPath(); const d = (t * 0.9) % 1; ctx.ellipse(102, -58 + d * 90, 10, 16, 0.2, 0, TAU); ctx.fill(); }
  ctx.restore();
}

// Mały mól do rojów: ten sam pomysł, kilka kresek
export function speck(ctx, x, y, s, r, flap, color) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(r); ctx.scale(s, s);
  const k = Math.cos(flap * 1.25);
  for (const q of [-1, 1]) {
    K.poly(ctx, [[0, -8], [q * 36 * k, -26], [q * 36 * k, 14], [0, 22]], color);
    K.poly(ctx, [[0, -6], [q * 31 * k, -21], [q * 31 * k, 9], [0, 17]], C.paper);
  }
  ctx.fillStyle = C.ink; ctx.beginPath(); ctx.ellipse(0, 6, 5, 17, 0, 0, TAU); ctx.fill();
  ctx.restore();
}
