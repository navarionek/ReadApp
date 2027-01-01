import { h } from '../js/cover.js';
import { CORE, COS, SIN, makeGrid, makePair, makePrograms, makeTexture } from './rite-gl.js';

/* ----------------- Przysięga krwią ----------------- */
// Biurko przy świecy: zwój z przysięgą, kałamarz z krwią i gęsie pióro. Pióro trzeba zanurzyć, krwi starcza na trochę.
// Po „Przysięgam” zwój zwija się z trzaskiem, dostaje pieczęć i leci do centrali, na półkę obok zwojów pozostałych
// osób. Potem wrota archiwum zatrzaskują się i zamykają na osiem rygli, a ekran zjeżdża do logowania. Gdy telefon nie ma WebGL2, zostaje zwykła kartka (oath.js).
const ASSETS = new URL('./rite/', import.meta.url);
const IMAGES = ['skin', 'skin-h', 'wood', 'wood-n', 'well', 'quill', 'nib', 'archive', 'door', 'lock'];
// Gdzie na renderach jest czubek pióra, powierzchnia krwi i wycinek z mokrą stalówką (ułamki obrazka, od lewej i od góry)
const QUILL = { tip: [0.2931, 0.97914], units: 1.16, wet: [0.2331, 0.84, 0.16, 0.16] };
const WELL = { foot: [0.4194, 0.5379], blood: [0.4194, 0.425], mouth: [0.118, 0.098], units: 0.62 };
// Kawałki nagrania rite.mp3: [początek, długość] w sekundach. Po zmianie nagrania podbij numer przy jego adresie.
const SOUNDS = { scratch: [0, 2.4], dip: [2.52, 2.6], drip: [5.24, 1.2], heart: [6.56, 1.3], unroll: [7.98, 2.1], snap: [10.2, 2], seal: [12.32, 1.9], fly: [14.34, 2.2], land: [16.66, 1.6], shut: [18.38, 3.6], bolt: [22.1, 1.3], lock: [23.52, 2.8] };
const SNAP_AT = 0.34;  // tyle w nagraniu mija od szelestu do trzasku

const LAND = 2.04;     // po tylu sekundach lotu zwój wpada na półkę
const SLAM = 1.5;      // wrota zatrzaskują się po tylu sekundach (tak samo w nagraniu)
// Kiedy rusza każdy z ośmiu rygli; ostatni każe na siebie chwilę poczekać
const BOLTS = [0, 0.3, 0.57, 0.81, 1.02, 1.21, 1.38, 1.95].map(t => SLAM + 0.65 + t);
const LOCKED = BOLTS[7] + 0.95;
const REST = 72;       // tyle pergaminu zostaje na wałku, gdy zwój jest rozwinięty
const ENOUGH = 90;     // tyle pikseli kreski to już podpis
const NIB = 2.5;        // kąt ścięcia stalówki: w tę stronę kreska jest najcieńsza
const INK = 2600;      // na tyle pikseli starcza jedno zanurzenie

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const rollSize = length => Math.sqrt(CORE * CORE + Math.max(0, length) * 0.732);

/* ----- Wczytywanie ----- */
export function canPerform() {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return false;
  const good = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return good;
}

async function loadImage(name) {
  const image = new Image();
  image.src = new URL(`${name}.webp`, ASSETS).href;
  await image.decode();
  return image;
}

const loadAssets = async () => {
  const images = Promise.all(IMAGES.map(loadImage));
  const fonts = Promise.all(['40px "Pirata One"', '20px Almendra', '40px Sacramento'].map(f => document.fonts.load(f, 'Przysięgałż')));
  // Dźwięk może nie dojść: wtedy jest po prostu cicho
  const sound = fetch(new URL('rite.mp3?4', ASSETS)).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
  await fonts;
  return { images: Object.fromEntries((await images).map((image, i) => [IMAGES[i], image])), sound };
};

/* ----- Dźwięk ----- */
function makeSound(file) {
  let ctx = null;
  let buffer = null;
  let pen = null;
  let master = null;
  let waiting = null;
  // Przeglądarki pozwalają grać dopiero po dotknięciu (iPhone: po puszczeniu palca)
  const wake = () => { if (ctx && !['running', 'closed'].includes(ctx.state)) ctx.resume().catch(() => {}); };
  // Nagranie rozpakowujemy od razu, żeby pierwsze zanurzenie już było słychać
  const prepare = () => {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    // iPhone: gra także przy wyciszonym dzwonku
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* starszy Safari */ }
    ctx = new Context();
    master = ctx.createGain();
    master.connect(ctx.destination);
    ctx.addEventListener('statechange', catchUp);
    file.then(data => data && ctx.decodeAudioData(data)).then(decoded => {
      buffer = decoded;
      if (!buffer) return;
      // Skrobanie gra cały czas w pętli, a głośność i wysokość idą za szybkością pióra
      const [at, length] = SOUNDS.scratch;
      const source = ctx.createBufferSource();
      const tone = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      Object.assign(source, { buffer, loop: true, loopStart: at + 0.03, loopEnd: at + length - 0.03 });
      tone.type = 'lowpass';
      tone.frequency.value = 2400;
      gain.gain.value = 0;
      source.connect(tone).connect(gain).connect(master);
      source.start(0, at + 0.03);
      pen = { source, tone, gain };
      catchUp();
    }).catch(() => {});
  };
  const play = (name, { volume = 1, rate = 1 } = {}, skip = 0) => {
    if (!buffer || ctx.state !== 'running') { waiting = { name, options: { volume, rate }, since: performance.now() }; return; }
    const [at, length] = SOUNDS[name];
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = volume;
    source.connect(gain).connect(master);
    source.start(0, at + skip, length - skip);
  };
  // Dźwięk, który chwilę czekał na zgodę przeglądarki, wchodzi od miejsca, w którym powinien już być
  function catchUp() {
    if (!waiting || !buffer || ctx.state !== 'running') return;
    const { name, options, since } = waiting;
    waiting = null;
    const late = (performance.now() - since) / 1000;
    if (late < 0.7) play(name, options, late);
  }
  prepare();
  const scratch = (speed, dry) => {
    if (!pen) return;
    const now = ctx.currentTime;
    const s = clamp(speed / 900);
    pen.gain.gain.setTargetAtTime(speed < 12 ? 0 : (0.16 + 0.55 * s) * (dry ? 1.15 : 0.85), now, speed < 12 ? 0.05 : 0.025);
    pen.source.playbackRate.setTargetAtTime((dry ? 1.12 : 0.86) + 0.35 * s, now, 0.04);
    pen.tone.frequency.setTargetAtTime((dry ? 3200 : 1900) + 1900 * s, now, 0.04);
  };
  const stop = after => setTimeout(() => ctx?.close().catch(() => {}), after);
  return { wake, play, scratch, stop };
}

/* ----- Treść zwoju ----- */
// Pismo rysowane raz na płótnie; shader robi z niego atrament wsiąknięty w skórę. Zwraca też miejsce na podpis.
function writeScroll(width, height, name, rules, dpr) {
  const canvas = h('canvas');
  Object.assign(canvas, { width: Math.round(width * dpr), height: Math.round(height * dpr) });
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const wide = width / height > 0.92;
  const pad = width * 0.085;
  const room = width - 2 * pad;
  const wrap = (text, max) => {
    const lines = [''];
    text.replace(/ (\p{L}) /gu, ' $1\u00a0').split(' ').forEach(word => {  // „z” i „i” nie zostają na końcu linii
      const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
      if (ctx.measureText(next).width <= max || !lines.at(-1)) lines[lines.length - 1] = next; else lines.push(word);
    });
    return lines;
  };
  // Największe pismo, przy którym na podpis zostaje dość miejsca
  const draw = (f, paint) => {
    let y = 0;
    const line = (text, x, size, font, gap, align = 'left') => {
      ctx.font = `${size}px ${font}`;
      ctx.textAlign = align;
      y += size * gap;
      if (!paint) return;
      ctx.fillText(text, x, y);
      if (font === 'Almendra') ctx.strokeText(text, x, y);
    };
    let title = 60 * f;
    ctx.font = `${title}px "Pirata One"`;
    title *= Math.min(1, (room * 0.9) / ctx.measureText('Przysięga').width);
    line('Przysięga', width / 2, title, '"Pirata One"', 1.02, 'center');
    if (paint) flourish(ctx, width / 2, y + 21 * f, room * 0.36, f);
    y += 21 * f;
    const lead = 25 * f;
    ctx.font = `${lead}px "Pirata One"`;
    wrap(`Ja, ${name}, przysięgam:`, room).forEach((text, i) => line(text, pad, lead, '"Pirata One"', i ? 1.08 : 1.62));
    y += 3 * f;
    const size = 18.5 * f;
    rules.forEach((rule, i) => {
      ctx.font = `${size}px Almendra`;
      const indent = 27 * f;
      wrap(rule, room - indent).forEach((text, k) => {
        line(text, pad + indent, size, 'Almendra', k ? 1.17 : 1.42);
        if (!k && paint) {
          ctx.font = `${size * 1.08}px "Pirata One"`;
          ctx.fillText(['I', 'II', 'III'][i], pad, y);
        }
      });
    });
    return y;
  };
  const date = new Date().toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
  const need = clamp(height * 0.25, 78, 170);
  let f = Math.min(1.5, width / (wide ? 430 : 305));
  const foot = () => 16 + 30 * Math.min(1, f);  // dolny wałek zasłania kawałek kartki
  while (f > 0.5 && draw(f, false) + need + foot() > height) f -= 0.02;
  ctx.fillStyle = '#000';
  ctx.lineWidth = 0.35 * f;
  const end = draw(f, true);
  const base = Math.min(height - foot(), end + Math.max(need, (height - foot() - end) * 0.88));
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let x = pad; x <= width - pad; x += 4) ctx.lineTo(x, base + Math.sin(x * 0.06) * 0.5 + Math.sin(x * 0.19) * 0.35);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = `${Math.max(13, 15.5 * f)}px Almendra`;
  ctx.fillText(date, pad, base + 19 * Math.max(0.8, Math.min(1, f)));
  return { canvas, sign: { left: pad, right: width - pad, top: end + 6, base } };
}
function flourish(ctx, x, y, half, f) {
  ctx.lineWidth = 1.4 * f;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + side * 9 * f, y);
    ctx.bezierCurveTo(x + side * half * 0.5, y - 7 * f, x + side * half * 0.7, y + 7 * f, x + side * half, y);
    ctx.stroke();
  }
  ctx.beginPath();
  [[0, -5], [5, 0], [0, 5], [-5, 0]].forEach(([dx, dy]) => ctx.lineTo(x + dx * f, y + dy * f));
  ctx.fill();
}

// Rozmyty kształt jako sam cień, bo Safari nie zna filter: blur na płótnie. Środek układu = środek obrazka.
function softShape(size, blur, paint) {
  const c = h('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  const away = blur ? size * 4 : 0;
  x.translate(size / 2 - away, size / 2);
  x.shadowOffsetX = away;
  x.shadowBlur = blur * 2;
  paint(x, color => { x.fillStyle = x.strokeStyle = color; if (blur) x.shadowColor = color; });
  return c;
}

// Mapa wysokości pieczęci: nierówny wałek laku, wgłębione pole i wypukłe logo
function waxMap() {
  const layer = (blur, paint) => softShape(512, blur * 2, (x, ink) => { x.scale(2, 2); paint(x, ink); });
  const blob = (x, size) => {
    x.beginPath();
    for (let i = 0; i <= 90; i++) {
      const a = (i / 90) * Math.PI * 2;
      const r = size * (1 + 0.045 * Math.sin(a * 3 + 1) + 0.035 * Math.sin(a * 5 + 2) + 0.02 * Math.sin(a * 9));
      x.lineTo(r * Math.cos(a), r * Math.sin(a));
    }
    x.fill();
  };
  const c = layer(0, () => {});
  const x = c.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0);
  const add = (image, alpha, mode = 'source-over') => { x.globalAlpha = alpha; x.globalCompositeOperation = mode; x.drawImage(image, 0, 0); };
  x.fillStyle = '#000';
  x.fillRect(0, 0, 512, 512);
  const white = paint => (ctx, ink) => { ink('#fff'); paint(ctx); };
  const black = paint => (ctx, ink) => { ink('#000'); paint(ctx); };
  add(layer(7, white(ctx => blob(ctx, 108))), 0.8);
  add(layer(3, black(ctx => { ctx.beginPath(); ctx.arc(0, 0, 86, 0, 7); ctx.fill(); })), 0.42);
  add(layer(1.2, white(ctx => { ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(0, 0, 77, 0, 7); ctx.stroke(); })), 0.5);
  const logo = new Path2D(document.querySelector('#logo').getAttribute('d'));
  add(layer(1, white(ctx => {
    // Otwarta książka z ikony aplikacji, a pod nią napis z logo
    for (const side of [-1, 1]) {
      ctx.beginPath();
      [[2.5, -44], [24, -50], [24, -23], [2.5, -17]].forEach(([px, py]) => ctx.lineTo(px * side, py));
      ctx.fill();
    }
    ctx.scale(0.335, 0.335);
    ctx.translate(-206, 62);
    ctx.fill(logo);
    ctx.lineWidth = 5;
    ctx.stroke(logo);
  })), 0.9);
  return c;
}

/* ----------------- Scena ----------------- */
// color: kolor laku, crowd: kolory osób, które już są w Czytanku. save() rzuca błąd, gdy się nie uda. reveal() odsłania następny ekran pod spodem.
export async function perform(section, { name, rules, color, crowd, save, reveal, late }) {
  const { images, sound: file } = await loadAssets();
  if (late()) return;  // ładowało się za długo i jest już zwykła kartka
  const sound = makeSound(file);

  const canvas = h('canvas', 'ri-canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('webgl2');
  if (!gl.getExtension('EXT_color_buffer_float')) gl.getExtension('EXT_color_buffer_half_float');
  const run = makePrograms(gl);
  const tex = {
    skin: makeTexture(gl, images.skin, { repeat: true }), skinH: makeTexture(gl, images['skin-h'], { repeat: true }),
    wood: makeTexture(gl, images.wood, { repeat: true }), woodN: makeTexture(gl, images['wood-n'], { repeat: true }),
    well: makeTexture(gl, images.well, { premultiply: true }), quill: makeTexture(gl, images.quill, { premultiply: true }),
    nib: makeTexture(gl, images.nib, { premultiply: true }), wax: makeTexture(gl, waxMap()),
    archive: makeTexture(gl, images.archive, { repeat: true }),
    door: makeTexture(gl, images.door, { repeat: true }), lock: makeTexture(gl, images.lock),
  };
  const quad = makeGrid(gl, 1, 1);
  const sheetMesh = makeGrid(gl, 20, 420);
  const strip = makeGrid(gl, 2, 28);

  // Bufory na odcinki krwi i iskry
  const MAX_SEGMENTS = 512;
  const inkVao = gl.createVertexArray();
  const inkBuffer = gl.createBuffer();
  const inkData = new Float32Array(MAX_SEGMENTS * 7);
  gl.bindVertexArray(inkVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, inkBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, inkData.byteLength, gl.DYNAMIC_DRAW);
  [[1, 4, 0], [2, 3, 16]].forEach(([at, size, offset]) => {
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, 28, offset);
    gl.vertexAttribDivisor(at, 1);
  });
  const MAX_SPARKS = 220;
  const sparkVao = gl.createVertexArray();
  const sparkBuffer = gl.createBuffer();
  const sparkData = new Float32Array(MAX_SPARKS * 4);
  gl.bindVertexArray(sparkVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, sparkBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, sparkData.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  /* ----- Przyciski i podpowiedź ----- */
  const button = (cls, text, onClick) => {
    const node = h('button', cls, text);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  };
  const hint = h('p', 'ri-hint');
  hint.setAttribute('role', 'status');
  const swear = button('login ri-swear', 'Przysięgam', () => finish());
  const again = button('ri-link', 'Od nowa', () => wipe());
  const auto = button('ri-link', 'Podpisz za mnie', () => writeForMe());
  swear.hidden = again.hidden = true;
  const ui = h('div', 'ri-ui', hint, swear, h('div', 'ri-links', again, auto));
  const zone = h('div', 'ri-zone');
  const say = (text, error = false) => {
    if (hint.textContent !== text) hint.textContent = text;
    hint.classList.toggle('error', error);
  };
  section.querySelector('h2').textContent = 'Przysięga';
  section.append(
    h('div', 'ri-text', h('p', '', `Ja, ${name}, przysięgam:`), h('ol', '', ...rules.map(rule => h('li', '', rule)))),
    canvas, zone, ui);

  /* ----- Układ ----- */
  let W = 0;
  let H = 0;
  let dpr = 1;
  let sheet = null;      // zwój: wymiary, miejsce na podpis, położenie
  let well = null;       // kałamarz: środek podstawy i krwi na ekranie
  let quillBox = [0, 0];
  let blood = null;      // para tekstur z krwią
  const strokes = [];    // zapamiętane odcinki w układzie zwoju, do odtworzenia po obróceniu telefonu
  const pending = [];

  let dprLimit = 2;
  const setScale = scale => {
    dpr = scale;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  };
  function layout() {
    const width = section.clientWidth;
    const height = section.clientHeight;
    if (!width || !height || (width === W && Math.abs(height - H) < 2)) return;
    const old = sheet;
    W = width;
    H = height;
    setScale(Math.min(2, window.devicePixelRatio || 1, dprLimit));
    const tall = W / H < 0.95;
    section.classList.toggle('ri-wide', !tall);
    const bar = tall ? clamp(H * 0.2, 118, 175) : 0;
    const side = 250;               // w poziomie: miejsce na podpowiedź i przyciski obok kałamarza
    const top = tall ? 30 : 34;     // wałek wystaje ponad początek treści
    let ph = (H - bar - top - (tall ? 24 : 30)) / COS;
    let pw = tall ? Math.min(W * 0.91, 520) : Math.min(W * 0.5, 800);
    if (tall) ph = Math.min(ph, pw * 1.75); else { ph = Math.min(ph, 780); pw = Math.min(pw, ph * 1.12); }
    const unit = clamp(pw * 1.04, 300, 470);   // długość pióra w pikselach
    const wellBox = unit * WELL.units * (tall ? 1.12 : 1.1);
    // W poziomie zwój, kałamarz i przyciski stoją obok siebie, razem na środku
    const left = tall ? -pw / 2 : -(pw + wellBox * 0.62 + side) / 2;
    const text = writeScroll(pw, ph, name, rules, Math.max(2, dpr));
    sheet = { w: pw, h: ph, x: left + pw / 2, top: tall ? (H / 2 - top) / COS : ph / 2, length: ph + 2 * REST, sign: text.sign };
    if (tex.text) gl.deleteTexture(tex.text);
    tex.text = makeTexture(gl, text.canvas);
    const wx = tall ? W / 2 - wellBox * 0.265 : left + pw + wellBox * 0.32;
    const wy = tall ? -H / 2 + Math.max(wellBox * 0.235, bar * 0.47) : Math.max(-H / 2 + wellBox * 0.25, -ph * COS / 2 + wellBox * 0.22);
    well = { box: wellBox, x: wx, y: wy, blood: [wx + (WELL.blood[0] - WELL.foot[0]) * wellBox, wy - (WELL.blood[1] - WELL.foot[1]) * wellBox], reach: wellBox * 0.25 };
    quillBox = [unit * QUILL.units, unit * QUILL.units];
    blood?.free();
    const scale = Math.min(2, Math.sqrt(900000 / (pw * ph)));
    blood = makePair(gl, Math.round(pw * scale), Math.round(ph * scale));
    if (old) {
      // Po obróceniu telefonu kreski wracają na swoje miejsce względem linii podpisu
      const k = (sheet.sign.right - sheet.sign.left) / (old.sign.right - old.sign.left);
      strokes.forEach(s => {
        for (const i of [0, 2]) {
          s[i] = sheet.sign.left + (s[i] - old.sign.left) * k;
          s[i + 1] = sheet.sign.base + (s[i + 1] - old.sign.base) * k;
        }
        s[4] *= k;
        s[5] *= k;
      });
      pending.push(...strokes);
    }
    // Pisać można od pola podpisu w dół; wyżej palec normalnie przewija stronę
    const from = H / 2 - (sheet.top - sheet.sign.top) * COS;
    zone.style.top = `${Math.round(from - 12)}px`;
    ui.style.cssText = tall
      ? `left:0;bottom:0;width:${Math.round(W - wellBox * 0.52)}px;height:${Math.round(bar)}px`
      : `left:${Math.round(W / 2 + wx + wellBox * 0.25)}px;top:${Math.round(H / 2 - wy - 75)}px;width:${side}px;height:150px;padding:0;align-content:center`;
    if (pen.state === 'idle') Object.assign(pen, home());
  }

  // Ekran (środek = 0, y w górę) ↔ zwój (od lewego górnego rogu treści, y w dół)
  const toSheet = (x, y) => [x - sheet.x + sheet.w / 2, sheet.top - y / COS];
  const toScreen = (x, y) => [x + sheet.x - sheet.w / 2, (sheet.top - y) * COS];

  /* ----- Pióro ----- */
  // x, y: czubek na ekranie; z: wysokość nad blatem; level: ile krwi zostało
  const pen = { x: 0, y: 0, z: 26, vx: 0, vy: 0, bend: 0, bendV: 0, turn: 0, lagX: 0, lagY: 0, level: 0, state: 'idle', dip: 0, show: 0 };
  const hand = { x: 0, y: 0, down: false, seen: false, last: null, touch: false };
  // Odłożone pióro czeka przy kałamarzu i nie zasłania podpisu
  const home = () => ({ x: well.x - well.box * 0.27, y: well.y - well.box * 0.02 });
  let signed = false;
  let drawn = 0;
  let busy = false;      // podpis „za mnie” albo finał: palec nic nie robi
  let ripple = 99;
  let dripIn = 2.2;
  let heartIn = 0;
  let calmFor = 0;
  const drops = [];
  const spots = [];

  const inWell = (x, y) => Math.hypot(x - well.blood[0], (y - well.blood[1]) * 1.1) < well.reach;
  function update() {
    const dry = pen.level <= 0.02;
    swear.hidden = !signed;
    again.hidden = !drawn;
    auto.hidden = signed || busy;
    if (busy) return;
    if (signed && !dry) say('');
    else if (!dry) say('Podpisz się krwią.');
    else if (signed) say('Krew się skończyła.');
    else say(drawn ? 'Krew się skończyła. Zanurz pióro jeszcze raz.' : 'Zanurz pióro w kałamarzu z krwią.');
  }

  // Zanurzenie: czubek schodzi pod powierzchnię, krew faluje, a pióro wychodzi pełne
  function dip() {
    if (pen.state === 'dip') return;
    pen.state = 'dip';
    pen.dip = 0;
    hand.last = null;
    sound.play('dip');
    navigator.vibrate?.(18);
  }

  function addSegment(x0, y0, x1, y1, r0, r1, amount) {
    const s = [x0, y0, x1, y1, r0, r1, amount];
    strokes.push(s);
    pending.push(s);
  }
  function blot(x, y, r, amount = 0.95) {  // plama na zwoju
    addSegment(x, y, x + 0.01, y, r, r, amount);
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * 7;
      const d = r * (1.5 + Math.random() * 1.6);
      const s = r * (0.10 + Math.random() * 0.16);
      addSegment(x + Math.cos(a) * d, y + Math.sin(a) * d, x + Math.cos(a) * (d + s), y + Math.sin(a) * (d + s), s, s * 0.7, 0.6);
    }
  }

  // Kreska jak ze ściętego pióra: gruba w dół, cienka w bok, cieńsza przy szybkim ruchu i gdy krew się kończy
  function trace(x, y, dt) {
    const p = toSheet(x, y);
    const last = hand.last;
    if (!last) {
      hand.last = { p, mid: p, r: 1.1, v: 0 };
      if (pen.level > 0) addSegment(p[0], p[1], p[0] + 0.01, p[1], 1.5, 1.5, 0.8);
      return;
    }
    const dx = p[0] - last.p[0];
    const dy = p[1] - last.p[1];
    const step = Math.hypot(dx, dy);
    if (step < 0.7) return;
    const speed = step / Math.max(0.004, dt);
    last.v = mix(last.v, speed, 0.35);
    const broad = Math.abs(Math.sin(Math.atan2(dy, dx) - NIB));
    const full = clamp(pen.level * 5);
    const rich = 1 + 0.28 * clamp(pen.level * 1.5 - 0.5);  // świeżo po zanurzeniu krew leje się obficiej
    const want = (0.62 + 2.15 * broad) * (1.28 - 0.62 * clamp(last.v / 1100)) * mix(0.55, 1, full) * rich * clamp(sheet.w / 360, 0.85, 1.5);
    const r = mix(last.r, want, 0.3);
    const mid = [(last.p[0] + p[0]) / 2, (last.p[1] + p[1]) / 2];
    if (pen.level > 0) {
      // Łuk między środkami odcinków, żeby kreska nie miała kantów
      const parts = clamp(Math.ceil(step / 2.5), 1, 24);
      const amount = (0.55 + 0.42 * (1 - clamp(last.v / 1300))) * mix(0.3, 1, full);
      let prev = last.mid;
      for (let i = 1; i <= parts; i++) {
        const t = i / parts;
        const q = [0, 1].map(k => (1 - t) ** 2 * last.mid[k] + 2 * (1 - t) * t * last.p[k] + t * t * mid[k]);
        addSegment(prev[0], prev[1], q[0], q[1], mix(last.r, r, (i - 1) / parts), mix(last.r, r, t), amount);
        prev = q;
      }
      pen.level = Math.max(0, pen.level - step / INK);
      const had = drawn;
      drawn += step;
      if (!signed && drawn >= ENOUGH) signed = true;
      if (!had || pen.level <= 0.02 || signed !== !swear.hidden) update();
    }
    Object.assign(last, { p, mid, r });
  }

  /* ----- Palec i mysz ----- */
  const place = e => {
    const box = section.getBoundingClientRect();
    hand.x = e.clientX - box.left - W / 2;
    hand.y = H / 2 - (e.clientY - box.top);
    hand.touch = e.pointerType === 'touch';
  };
  // Pod palcem nic nie widać, więc na telefonie czubek jest trochę nad nim
  const tipOf = () => (hand.touch ? [hand.x - 9, hand.y + 30] : [hand.x, hand.y]);
  const onSheet = (x, y) => {
    const [u, v] = toSheet(x, y);
    return u > 4 && u < sheet.w - 4 && v > 2 && v < sheet.h - 2;
  };
  zone.addEventListener('pointerdown', e => {
    if (e.button || !e.isPrimary || busy || phase) return;
    e.preventDefault();
    sound.wake();
    zone.setPointerCapture(e.pointerId);
    place(e);
    hand.down = hand.seen = true;
    hand.last = null;
    calmFor = 0;
    if (inWell(hand.x, hand.y) || inWell(...tipOf())) { dip(); return; }
    if (pen.state === 'dip') return;
    pen.state = 'hand';
    const [x, y] = tipOf();
    Object.assign(pen, { lagX: pen.x - x, lagY: pen.y - y, x, y });  // pióro dolatuje do palca, nie przeskakuje
  });
  const move = e => {
    if (busy || phase || !e.isPrimary) return;
    const events = (hand.down && e.getCoalescedEvents?.()) || [];
    for (const event of events.length ? events : [e]) {
      const before = hand.t || event.timeStamp;
      place(event);
      hand.t = event.timeStamp;
      if (!hand.down) continue;
      const [x, y] = tipOf();
      if (pen.state === 'dip') continue;
      if (inWell(x, y) || (!onSheet(x, y) && inWell(hand.x, hand.y))) { dip(); continue; }
      hand.speed = mix(hand.speed || 0, Math.hypot(x - pen.x, y - pen.y) / Math.max(0.004, (event.timeStamp - before) / 1000), 0.4);
      if (onSheet(x, y)) trace(x, y, (event.timeStamp - before) / 1000); else hand.last = null;
      pen.vx = mix(pen.vx, (x - pen.x) * 60, 0.3);
      pen.vy = mix(pen.vy, (y - pen.y) * 60, 0.3);
      pen.x = x;
      pen.y = y;
      calmFor = 0;
    }
    if (!hand.touch) hand.seen = true;
  };
  zone.addEventListener('pointermove', move);
  section.addEventListener('pointermove', e => {
    e.stopPropagation();  // bez iskier za kursorem z reszty zaproszenia
    if (e.target !== zone && e.pointerType === 'mouse') move(e);
  });
  const lift = () => {
    if (!hand.down) return;
    hand.down = false;
    hand.last = null;
    hand.speed = 0;
    update();
  };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => zone.addEventListener(type, lift));
  zone.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

  /* ----- Czyszczenie i podpis „za mnie” ----- */
  let fading = 0;        // „Od nowa”: krew znika przez tyle sekund
  function wipe() {
    if (busy || phase) return;
    sound.wake();
    strokes.length = pending.length = spots.length = 0;
    signed = false;
    drawn = 0;
    fading = 0.5;
    update();
  }

  let script = null;
  async function writeForMe() {
    if (busy || phase) return;
    sound.wake();
    wipe();
    busy = true;
    say('');
    auto.hidden = true;
    const scale = 2;
    const mask = h('canvas');
    Object.assign(mask, { width: Math.round(sheet.w * scale), height: Math.round(sheet.h * scale) });
    const ctx = mask.getContext('2d', { willReadFrequently: true });
    ctx.scale(scale, scale);
    const { left, right, top, base } = sheet.sign;
    let size = (base - top) * 0.72;
    ctx.font = `${size}px Sacramento`;
    size *= Math.min(1, ((right - left) * 0.9) / ctx.measureText(name).width);
    ctx.font = `${size}px Sacramento`;
    const wide = ctx.measureText(name).width;
    const x0 = (left + right - wide) / 2;
    const y0 = base - Math.max(12, size * 0.24);
    ctx.fillText(name, x0, y0);
    // W każdej kolumnie od góry do dołu: po tym śladzie idzie czubek pióra
    const from = Math.max(0, Math.floor((x0 - size * 0.2) * scale));
    const to = Math.min(mask.width, Math.ceil((x0 + wide + size * 0.25) * scale));
    const data = ctx.getImageData(from, 0, to - from, mask.height).data;
    const columns = [];
    for (let x = 0; x < to - from; x += 2) {
      let a = -1;
      let b = -1;
      for (let y = 0; y < mask.height; y++) if (data[(y * (to - from) + x) * 4 + 3] > 90) { if (a < 0) a = y; b = y; }
      columns.push(a < 0 ? null : [a / scale, b / scale]);
    }
    const map = makeTexture(gl, mask);
    await new Promise(done => { script = { step: 'dip', at: 0, map, columns, from: from / mask.width, to: to / mask.width, seconds: 1 + Math.min(2.6, name.length * 0.2), done }; dip(); });
    gl.deleteTexture(map);
    script = null;
    busy = false;
    signed = true;
    drawn = 999;
    pen.state = 'idle';
    hand.seen = false;
    update();
    swear.focus({ preventScroll: true });
  }

  /* ----- Finał ----- */
  let phase = '';        // '', 'roll', 'seal', 'fly', 'shut'
  let clock = 0;
  let open = 0;          // 0 = zwinięty, 1 = rozwinięty
  let seal = null;
  let doors = 0;         // kąt uchylenia wrót w radianach, 0 = zamknięte
  const bolts = Array(8).fill(0);
  let cam = 0;           // o tyle kamera pojechała w górę, za zwojem
  let archive = null;    // półki w centrali i miejsca na nich
  const sparks = [];
  async function finish() {
    if (busy || phase || !signed) return;
    sound.wake();
    busy = true;
    swear.disabled = true;
    say('');
    try {
      await save();
    } catch {
      busy = false;
      swear.disabled = false;
      say('Nie udało się zapisać. Sprawdź internet i spróbuj ponownie.', true);
      return;
    }
    ui.classList.add('gone');
    ui.inert = true;
    phase = 'roll';
    clock = 0;
    marks.clear();
    sound.scratch(0);
    sound.play('snap');
  }
  const marks = new Set();
  const once = (key, at, action) => {
    if (clock < at || marks.has(key)) return;
    marks.add(key);
    action();
  };
  const sparkle = (x, y, count, speed, up = 60) => {
    for (let i = 0; i < count && sparks.length < MAX_SPARKS; i++) {
      const a = Math.random() * 7;
      const v = speed * (0.2 + Math.random());
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + up, size: 3 + Math.random() * 7, life: 1, fade: 0.5 + Math.random() * 1.1 });
    }
  };

  const fly = { base: 0, x: 0, y: 0, turn: 0, scale: 1, height: 0 };
  const rolled = () => toScreen(sheet.w / 2, -2);  // środek zwiniętego zwoju na ekranie

  function direct(dt) {
    clock += dt;
    if (phase === 'roll') {
      // Trzask pada w tym samym momencie, w którym wałki się zderzają
      const t = clamp(clock / SNAP_AT);
      open = 1 - t * t * (0.35 + 0.65 * t);
      // Zwój zatrzaskuje się na środku ekranu
      fly.base = (H * 0.07 - rolled()[1]) * ease(clamp(clock / (SNAP_AT + 0.08)));
      fly.y = fly.base;
      fly.scale = 1 + 0.06 * t;
      if (t >= 1) {
        const k = clock - SNAP_AT;
        open = 0.05 * Math.abs(Math.sin(k * 19)) * Math.exp(-k * 11);
        once('hit', SNAP_AT, () => { shake = 1; navigator.vibrate?.(40); });
      }
      if (clock > 0.95) { phase = 'seal'; clock = 0; seal = { drop: 0 }; archive = planArchive(); }
    } else if (phase === 'seal') {
      seal.drop = clamp(clock / 0.26);
      once('seal', 0.26, () => {
        shake = 1.5;
        sound.play('seal');
        navigator.vibrate?.([60, 40, 25]);
        const [x, y] = rolled();
        sparkle(x, y + fly.y, 26, 210, 20);
      });
      if (clock > 0.3) seal.squash = Math.exp(-(clock - 0.3) * 9) * Math.cos((clock - 0.3) * 30);
      if (clock > 1.05) { phase = 'fly'; clock = 0; sound.play('fly'); }
    } else if (phase === 'fly') {
      // Unosi się i waha, potem leci z kamerą w górę, robi obrót i wpada na swoje miejsce na półce
      const slot = archive.slots[archive.mine];
      const rise = ease(clamp(clock / 0.42));
      const go = clamp((clock - 0.34) / 1.5);
      const p = go * go * go * (go * (go * 6 - 15) + 10);
      const near = ease(clamp((go - 0.3) / 0.7));
      const push = clamp((clock - LAND + 0.2) / 0.2) ** 2;
      const shown = rolled()[1];
      cam = archive.up * p;
      fly.height = 46 * rise + 260 * p;
      fly.scale = mix(mix(1.06 + 0.10 * rise, slot.scale * 1.32, near), slot.scale, push);
      fly.x = mix(10 * Math.sin(clock * 9) * rise * (1 - go) + Math.sin(go * Math.PI * 2) * W * 0.09, slot.x - sheet.x, near);
      fly.y = mix(fly.base + 26 * rise, slot.y - shown + 16 * (1 - push), near) + Math.sin(Math.PI * go) * H * 0.13;
      fly.turn = -0.10 * rise * (1 - near) + Math.PI * 2 * ease(clamp((go - 0.12) / 0.8));
      if (go > 0 && go < 0.9) sparkle(sheet.x + fly.x, shown + fly.y, 3, 110, -260 * Math.sin(Math.PI * go));
      once('land', LAND - 0.03, () => sound.play('land'));
      once('thud', LAND, () => {
        shake = 0.9;
        navigator.vibrate?.(35);
        sparkle(slot.x, slot.y - 20, 22, 150, 30);
      });
      if (clock > LAND) fly.turn = 0.035 * Math.exp(-(clock - LAND) * 7) * Math.sin((clock - LAND) * 32);
      if (clock > LAND + 1.5) { phase = 'shut'; clock = 0; sound.play('shut'); sound.stop(9500); }
    } else if (phase === 'shut') {
      // Skrzydła ruszają ciężko, rozpędzają się i zatrzaskują; zaczynają w miejscu, w którym nie widać ich z boku
      const t = clamp(clock / SLAM);
      doors = Math.atan(Math.max(W, H) * 1.1 / (W / 2)) * (1 - t * t * (0.55 + 0.45 * t));
      if (clock > SLAM) doors = 0.02 * Math.abs(Math.sin((clock - SLAM) * 24)) * Math.exp(-(clock - SLAM) * 11);
      once('slam', SLAM, () => { shake = 2.4; navigator.vibrate?.([90, 30, 40]); });
      BOLTS.forEach((at, i) => {
        const last = i === 7;
        once(`bolt${i}`, at, () => sound.play(last ? 'lock' : 'bolt', last ? {} : { volume: 0.72 + i * 0.03, rate: 0.94 + i * 0.025 }));
        bolts[i] = clamp((clock - at) / 0.1) ** 2;
        once(`hit${i}`, at + 0.1, () => {
          shake = last ? 1.8 : 0.55;
          navigator.vibrate?.(last ? [70, 30, 50] : 22);
          const a = Math.PI * (3 / 8 - i / 4);
          const r = 2.02 * doorUnit();
          sparkle(Math.cos(a) * r, Math.sin(a) * r, last ? 34 : 15, last ? 230 : 150, 30);
        });
      });
      // Pod spodem czeka już następny ekran: zamknięte wrota odjeżdżają w górę, jak przy zwykłym przewijaniu
      once('swap', LOCKED, () => {
        canvas.classList.add('over');
        document.body.append(canvas);
        reveal();
      });
      if (clock > LOCKED) canvas.style.transform = `translateY(${-101 * ease(clamp((clock - LOCKED) / 0.9))}%)`;
      if (clock > LOCKED + 0.95) end();
    }
  }
  const doorUnit = () => H / 10;  // wrota mają 10 jednostek wysokości

  // Tyle kolumn i półek, żeby zwoje były jak największe. Nowy trafia w środek, pozostali stoją dookoła.
  function planArchive() {
    const people = crowd.slice(0, 19);
    const total = people.length + 1;
    let best = null;
    for (let cols = 1; cols <= 4; cols++) {
      const rows = Math.max(3, Math.ceil(total / cols));
      if (rows > 5) continue;
      const pitch = clamp(H / (rows + 0.3), H / 6.6, 230);
      const scale = Math.min((W * 0.86) / cols / sheet.w, (pitch * 0.5) / 76, 1);
      if (!best || scale > best.scale * 1.05) best = { cols, rows, pitch, scale };
    }
    const { cols, rows, pitch, scale } = best;
    const cell = Math.min(W / cols, sheet.w * scale * 1.22);
    const used = Math.ceil(total / cols);
    const first = Math.floor((rows - used) / 2);
    const mine = Math.min(total - 1, Math.floor(used / 2) * cols + Math.floor((cols - 1) / 2));
    const slots = Array.from({ length: total }, (_, i) => {
      const row = Math.floor(i / cols);
      const inRow = row === used - 1 ? total - row * cols : cols;
      const odd = Math.sin(i * 12.9 + 4) * 0.5;  // stoją trochę krzywo, jak odłożone ręką
      const size = scale * (i === mine ? 1 : 1 - 0.05 * Math.abs(odd));
      const shelf = ((rows - 1) / 2 - first - row - 0.38) * pitch;
      return {
        x: (i % cols - (inRow - 1) / 2) * cell + (i === mine ? 0 : odd * cell * 0.07),
        y: shelf + 0.125 * pitch + (38 + 14.7) * size,
        scale: size, odd,
        color: i === mine ? color : people[i < mine ? i : i - 1],
      };
    });
    const up = H * 1.45;
    return { slots, mine, pitch, up, mid: up + ((((rows - 1) / 2) % 1) - 0.38) * pitch };
  }
  const touched = () => sound.wake();
  document.addEventListener('touchend', touched, { passive: true });
  document.addEventListener('click', touched);
  let over = false;
  function end() {
    if (over) return;
    over = true;
    cancelAnimationFrame(frame);
    resize.disconnect();
    document.removeEventListener('touchend', touched);
    document.removeEventListener('click', touched);
    watch.disconnect();
    canvas.remove();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  /* ----- Ruch ----- */
  let shake = 0;
  function animate(dt, time) {
    if (phase) direct(dt);
    else if (visible) {
      // Zwój rozwija się, gdy ekran wejdzie w kadr
      if (!marks.has('open')) { marks.add('open'); clock = -0.25; }
      if (open < 1) {
        clock += dt;
        once('unroll', 0, () => sound.play('unroll'));
        open = ease(clamp(clock / 1.15));
        if (clock > 1.15) { open = 1; update(); }
      }
    }
    shake *= Math.exp(-dt * 7);
    ripple += dt;
    fading -= dt;
    pen.show = clamp(pen.show + (phase ? -dt * 2.5 : open > 0.85 ? dt * 2.2 : 0));

    const ox = pen.x;
    const oy = pen.y;
    let height = 24 + Math.sin(time * 1.7) * 3;
    if (pen.state === 'dip') {
      const t = (pen.dip += dt);
      const near = clamp(t / 0.20);
      const [bx, by] = well.blood;
      const deep = t < 0.26 ? 0 : t < 0.42 ? ease((t - 0.26) / 0.16) : t < 0.72 ? 1 : 1 - ease(clamp((t - 0.72) / 0.28));
      pen.x = mix(pen.x, bx, near < 1 ? 0.25 : 0.5);
      pen.y = mix(pen.y, by + 34 - deep * 62, near < 1 ? 0.25 : 0.6);
      pen.deep = deep > 0.05 ? by : null;
      height = 8;
      if (t > 0.34 && pen.level < 1) {
        if (pen.level < 0.5) ripple = 0;
        pen.level = 1;
      }
      if (t > 1.0) {
        pen.deep = null;
        pen.state = script ? 'script' : 'return';
        dripIn = 0.5;
        if (script) { script.step = 'write'; script.at = -0.45; }
        update();
      }
    } else if (pen.state === 'script') {
      const s = script;
      s.at += dt;
      const t = clamp(s.at / s.seconds);
      const at = mix(s.from, s.to, t);
      const i = Math.min(s.columns.length - 1, Math.floor(t * s.columns.length));
      const column = s.columns[i] || s.columns[i - 1] || s.columns[i + 1];
      if (column) s.y = mix(column[0], column[1], 0.5 + 0.5 * Math.sin(s.at * 21));
      const [x, y] = toScreen(at * sheet.w, s.y ?? sheet.sign.base);
      const reach = s.at < 0 ? 0.12 : 0.45;
      pen.x = mix(pen.x, x, reach);
      pen.y = mix(pen.y, y, reach);
      height = s.at < 0 ? 18 : 0;
      if (s.at > 0) {
        s.win = [s.from + (s.to - s.from) * clamp((s.at - dt * 2.5) / s.seconds) - 0.004, at + 0.004];
        sound.scratch(t < 1 && column ? 420 + 260 * Math.sin(s.at * 21) : 0, false);
        pen.level = 1 - 0.8 * t;
      }
      if (s.at > s.seconds + 0.25) { sound.scratch(0); pen.state = 'done'; s.done(); }
    } else if (hand.down) {
      height = 0;
      if (calmFor > 0.06) hand.speed = (hand.speed || 0) * 0.6;
      sound.scratch(onSheet(pen.x, pen.y) ? hand.speed || 0 : 0, pen.level <= 0);
      // Przytrzymane pióro robi kleks
      if (calmFor > 0.35 && pen.level > 0 && calmFor < 2 && onSheet(pen.x, pen.y)) {
        const [x, y] = toSheet(pen.x, pen.y);
        const r = 1.6 + (calmFor - 0.35) * 3.4;
        addSegment(x, y, x + 0.01, y, r, r, 0.8);
        pen.level = Math.max(0, pen.level - dt * 0.10);
        if (pen.level <= 0.02) update();
      }
    } else {
      sound.scratch(0);
      const goal = hand.seen && !hand.touch && pen.state !== 'return' ? { x: hand.x, y: hand.y + 4 } : home();
      const pull = 1 - Math.exp(-dt * (pen.state === 'return' ? 5 : 11));
      pen.x = mix(pen.x, goal.x + Math.sin(time * 0.9) * 4, pull);
      pen.y = mix(pen.y, goal.y + Math.cos(time * 1.15) * 3, pull);
      if (pen.state === 'return' && Math.hypot(pen.x - goal.x, pen.y - goal.y) < 14) pen.state = 'idle';
      // Z pełnego pióra co jakiś czas spada kropla
      if (pen.level > 0.3 && !phase && !busy) {
        dripIn -= dt;
        if (dripIn < 0 && drops.length < 3) { dripIn = 2.8 + Math.random() * 4; drops.push({ x: pen.x, y: pen.y, z: pen.z, v: 0 }); pen.level -= 0.02; }
      }
    }
    calmFor += dt;
    pen.lagX *= Math.exp(-dt * 16);
    pen.lagY *= Math.exp(-dt * 16);
    pen.z = mix(pen.z, height, 1 - Math.exp(-dt * (height < pen.z ? 30 : 9)));
    if (!hand.down) { pen.vx = (pen.x - ox) / Math.max(dt, 0.004); pen.vy = (pen.y - oy) / Math.max(dt, 0.004); } else { pen.vx *= 0.86; pen.vy *= 0.86; }
    // Chorągiewka ugina się przeciwnie do ruchu i dogania sprężyną
    const push = clamp(pen.vx * 0.00042 - pen.vy * 0.0001, -0.26, 0.26);
    pen.bendV += ((push - pen.bend) * 210 - pen.bendV * 13) * dt;
    pen.bend += pen.bendV * dt;
    pen.turn = mix(pen.turn, clamp(-pen.vx * 0.00016, -0.14, 0.14) + (hand.down ? -0.05 : Math.sin(time * 1.3) * 0.018), 1 - Math.exp(-dt * 10));

    for (const d of [...drops]) {
      d.v += 900 * dt;
      d.z -= d.v * dt;
      if (d.z > 0) continue;
      drops.splice(drops.indexOf(d), 1);
      sound.play('drip', { volume: 0.55, rate: 0.9 + Math.random() * 0.25 });
      if (onSheet(d.x, d.y)) blot(...toSheet(d.x, d.y), 2.6 + Math.random() * 1.6);
      else if (!inWell(d.x, d.y)) { spots.unshift([d.x, d.y / COS, 5 + Math.random() * 3, Math.random() * 7]); spots.length = Math.min(10, spots.length); } else ripple = 0;
    }
    // Serce bije coraz szybciej, odkąd na piórze jest krew
    if ((pen.level > 0 || drawn) && !phase) {
      heartIn -= dt;
      if (heartIn < 0) { heartIn = signed ? 0.95 : 1.25; sound.play('heart', { volume: 0.34 }); }
    }
    for (const s of [...sparks]) {
      s.life -= dt * s.fade;
      if (s.life <= 0) { sparks.splice(sparks.indexOf(s), 1); continue; }
      s.vx += (Math.random() - 0.5) * 900 * dt;
      s.vy += 40 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.985;
      s.vy *= 0.99;
    }
  }

  /* ----- Rysowanie ----- */
  const into = pair => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, pair.next.fbo);
    gl.viewport(0, 0, pair.w, pair.h);
  };
  function flow() {
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    into(blood);
    run.flow({ uState: blood.now.tex, uSkinH: tex.skinH, uCell: [1 / blood.w, 1 / blood.h], uInk: [sheet.w, sheet.h], uKeep: fading > 0 ? 0.84 : 1 });
    quad();
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);
    gl.blendFunc(gl.ONE, gl.ONE);
    while (pending.length) {
      const part = pending.splice(0, MAX_SEGMENTS);
      part.forEach((s, i) => inkData.set(s, i * 7));
      gl.bindVertexArray(inkVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, inkBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, inkData.subarray(0, part.length * 7));
      run.ink({ uInk: [sheet.w, sheet.h] });
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, part.length);
    }
    if (script?.win && script.step === 'write') {
      run.mask({ uMask: script.map, uWin: script.win });
      quad();
    }
    gl.blendEquation(gl.FUNC_ADD);
    blood.swap();
  }

  function draw(time) {
    const flick = 1 + 0.055 * Math.sin(time * 11.3) * Math.sin(time * 3.1) + 0.045 * Math.sin(time * 5.7 + 1) + 0.03 * Math.sin(time * 23);
    if (!phase || phase === 'roll') flow();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);

    const light = { uLamp: [-W * 0.34 + Math.sin(time * 2.3) * 5, H * 0.5 / COS + 60 + Math.cos(time * 1.9) * 5, 290], uReach: Math.max(W, H) * 0.8, uFlick: flick };
    const size = [W, H];
    const jolt = [Math.sin(time * 71) * shake * 5, Math.cos(time * 63) * shake * 6];
    const A = REST;
    const closed = A + rollSize(A) + rollSize(sheet.length - A);
    const B = mix(closed, REST + sheet.h, open);
    const centre = rolled();
    const lifted = fly.height;
    if (cam < H * 1.45) {
      run.desk({
        ...light, uSize: size, uWood: tex.wood, uWoodN: tex.woodN, uTime: time, uCam: cam,
        uCast: [sheet.x + jolt[0] + fly.x + 13 + lifted * 0.7, (centre[1] + cam + jolt[1] + fly.y - lifted * 0.55) / COS - 11, 0, 20 + lifted * 0.35],
        uTurn: [fly.turn, fly.scale, 0.80 * (1 - clamp(lifted / 300))],
        uBox: [0, sheet.top - centre[1] / COS - (B - A) / 2, sheet.w / 2 - 7, (B - A) / 2 + 8],
        uSpots: new Float32Array(spots.concat(Array(10).fill([0, 0, 0, 0])).slice(0, 10).flat()),
      });
      quad();
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const plain = { uSize: size, uSquash: [1, 1], uWet: 0, uCut: -99999, uGain: flick, uShadow: 0, uRip: 99, uTime: time, uMouth: [0, 0, 0, 0], uTint: [1, 1, 1], uTipBox: [0, 0, 1, 1], uTip: tex.nib, uSoft: 1 };

    const drawSheet = (x, y, scale, turn, dim, shift = [0, 0], end = B, length = sheet.length) => {
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      run.sheet({
        ...light, uSize: size, uSheet: [sheet.w, length], uRoll: [A, end, sheet.top, 0], uInk: [sheet.w, sheet.h],
        uSkin: tex.skin, uSkinH: tex.skinH, uText: tex.text, uBlood: blood.now.tex, uCell: [1 / blood.w, 1 / blood.h], uDim: dim, uShift: shift,
        uFly: [x, y - centre[1], scale], uPivot: [0, centre[1]], uTurnA: turn,
      });
      sheetMesh();
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
    };
    // drop: 0 = pieczęć jeszcze wysoko, 1 = przybita
    const drawSeal = (x, y, scale, turn, tint, dim, drop = 1, bounce = 0) => {
      const t = drop * drop;
      const s = mix(3.1, 1, t) * scale;
      const spin = (1 - t) * 1.6 - 0.1 + turn;
      const low = 13 * scale;
      const middle = [x + Math.sin(turn) * low, y - Math.cos(turn) * low];
      const box = Math.min(sheet.w * 0.3, 118);
      const pose = { uSize: size, uPin: [0.5, 0.5], uBox: [box, box], uSquash: [1 + bounce * 0.1, 1 - bounce * 0.1] };
      run.sprite({ ...plain, ...pose, uMap: tex.seal, uAt: [middle[0] + 5 * scale + (1 - t) * 60, middle[1] - 6 * scale - (1 - t) * 46], uPose: [0, 0, s], uShadow: 0.6 * t, uSoft: 0 });
      quad();
      run.wax({ ...light, ...pose, uMap: tex.wax, uAt: [middle[0], middle[1] + (1 - t) * 190], uPose: [spin, 0, s], uTurnW: spin, uTint: tint, uDim: dim });
      quad();
    };
    // Cień na półce i na ścianie za zwojem
    const drawShelfShadow = (slot, strength) => {
      const wide = sheet.w * slot.scale;
      run.sprite({ ...plain, uMap: tex.seal, uAt: [slot.x + 9, slot.y - 30 * slot.scale], uPin: [0.5, 0.5], uBox: [wide * 1.26, 92 * slot.scale], uPose: [0, 0, 1], uShadow: 0.85 * strength, uSoft: 0 });
      quad();
    };

    if (cam > H * 0.3) {
      gl.disable(gl.BLEND);
      run.archive({ uMap: tex.archive, uSize: size, uMid: [-jolt[0], archive.mid - jolt[1]], uCam: cam, uFloor: archive.up - H / 2, uPitch: archive.pitch, uFlick: flick, uTime: time });
      quad();
      gl.enable(gl.BLEND);
      const away = archive.up - cam;
      archive.slots.forEach((slot, i) => {
        if (i === archive.mine || slot.y + away - 60 > H / 2) return;
        const y = slot.y + away + jolt[1];
        drawShelfShadow({ ...slot, x: slot.x + jolt[0], y }, 1);
        const length = sheet.length * (0.9 + 0.35 * slot.odd);
        drawSheet(slot.x + jolt[0], y, slot.scale, slot.odd * 0.05, 0.80 + 0.12 * slot.odd, [0.37 + i * 0.29, i * 0.41], A + rollSize(A) + rollSize(length - A), length);
        // Gdy nowy zwój już leży, po pieczęciach przebiega błysk
        const shine = phase === 'fly' ? Math.exp(-(((clock - LAND - 0.35 - i * 0.12) / 0.11) ** 2)) : 0;
        drawSeal(slot.x + jolt[0], y, slot.scale, slot.odd * 0.5, slot.color, 0.85 + 0.9 * shine);
      });
      drawShelfShadow({ ...archive.slots[archive.mine], x: archive.slots[archive.mine].x + jolt[0], y: archive.slots[archive.mine].y + jolt[1] }, phase === 'shut' ? 1 : clamp((clock - LAND + 0.1) / 0.1));
    }

    const shade = cam ? mix(1, 0.92, cam / archive.up) : 1;
    if (cam < H) {
      run.sprite({
        ...plain, uMap: tex.well, uAt: [well.x + jolt[0], well.y - cam + jolt[1]], uPin: [WELL.foot[0], 1 - WELL.foot[1]], uBox: [well.box, well.box], uPose: [0, 0, 1],
        uRip: ripple, uMouth: [WELL.blood[0], WELL.blood[1], ...WELL.mouth],
      });
      quad();
    }
    const at = [sheet.x + fly.x + jolt[0], centre[1] + fly.y + jolt[1]];
    drawSheet(...at, fly.scale, fly.turn, shade);
    if (seal) drawSeal(...at, fly.scale, fly.turn, color, clamp(seal.drop * 4) * shade, seal.drop, seal.squash || 0);

    for (const d of drops) {
      run.drop({ ...plain, uGain: flick, uAt: [d.x, d.y + d.z * SIN + 3], uPin: [0.5, 0.5], uBox: [6, 10], uPose: [0, 0, 1] });
      quad();
    }

    if (pen.show > 0) {
      const gone = (1 - ease(pen.show)) * H * 0.9;
      const tip = [pen.x + pen.lagX + jolt[0] + gone * 0.5, pen.y + pen.lagY + pen.z * SIN * 1.6 + gone];
      const pose = { ...plain, uMap: tex.quill, uPin: [QUILL.tip[0], 1 - QUILL.tip[1]], uBox: quillBox };
      if (pen.deep == null) {
        run.sprite({ ...pose, uAt: [pen.x + pen.lagX + pen.z * 0.75 + gone * 0.9, pen.y + pen.lagY - pen.z * 0.5 + gone * 0.2], uPose: [pen.turn * 0.6 - 0.86, pen.bend * 0.7, 0.9], uShadow: 0.50 * pen.show });
        strip();
      }
      run.sprite({ ...pose, uAt: tip, uPose: [pen.turn, pen.bend, 1], uWet: clamp(pen.level * 6), uTipBox: QUILL.wet, uCut: pen.deep ?? -99999 });
      strip();
    }

    if (phase === 'shut') {
      const turned = BOLTS.reduce((sum, at) => sum + ease(clamp((clock - at) / 0.16)), 0);  // koło: 45° na każdy rygiel
      const near = 1 - clamp(doors / 1.3);
      const door = {
        uMap: tex.door, uLock: tex.lock, uSize: size, uJolt: jolt, uAngle: doors, uUnit: doorUnit(), uBolts: bolts, uGear: turned % 1, uFlick: flick, uTime: time,
        uLeak: near * (1 - turned / 8), uDust: Math.max(0, clock - SLAM), uShade: 0.72 * near,
      };
      if (clock < SLAM + 0.5) { run.door({ ...door, uPart: 2 }); quad(); }
      for (const side of [-1, 1]) {
        for (const part of [1, 0]) { run.door({ ...door, uSide: side, uPart: part }); quad(); }
      }
    }
    if (sparks.length) {
      sparks.forEach((s, i) => sparkData.set([s.x, s.y, s.size, Math.min(1, s.life * 1.6)], i * 4));
      gl.bindVertexArray(sparkVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, sparkBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, sparkData.subarray(0, sparks.length * 4));
      gl.blendFunc(gl.ONE, gl.ONE);
      run.spark({ uSize: size, uDpr: dpr });
      gl.drawArrays(gl.POINTS, 0, sparks.length);
    }
  }

  /* ----- Pętla ----- */
  let visible = false;
  let frame = 0;
  let last = 0;
  let time = 0;
  let pace = 16;
  const loop = now => {
    if (over) return;
    frame = visible || phase ? requestAnimationFrame(loop) : 0;
    // Wolniejszy telefon dostaje mniej pikseli, żeby pióro nie zostawało za palcem
    if (now - last < 200) pace = mix(pace, now - last, 0.08);
    if (pace > 30 && dpr > 1 && sheet) { dprLimit = Math.max(1, dpr * 0.8); setScale(dprLimit); pace = 16; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    if (!sheet) return;
    animate(dt, time);
    if (!over) draw(time);
  };
  const wakeUp = () => {
    if (frame || over) return;
    last = performance.now();
    frame = requestAnimationFrame(loop);
  };
  // Pieczęć potrzebuje cienia o własnym kształcie
  tex.seal = makeTexture(gl, softShape(128, 5, (x, ink) => {
    ink('#000');
    x.beginPath();
    x.arc(0, 0, 50, 0, 7);
    x.fill();
  }), { premultiply: true });

  const resize = new ResizeObserver(() => { if (!phase) layout(); });
  resize.observe(section);
  const watch = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio > 0.05;
    if (visible) { layout(); wakeUp(); }
  }, { threshold: [0, 0.06, 0.5] });
  watch.observe(section);
  // Telefon odebrał pamięć graficzną (np. po długiej przerwie): zaczynamy ten ekran od nowa
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    if (!over) window.location.reload();
  });
  layout();
  update();
}
