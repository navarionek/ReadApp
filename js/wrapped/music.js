/* ----------------- Wrapped: muzyka i dźwięki (Web Audio, bez żadnych plików) ----------------- */
// Spokojny lo-fi grany na żywo: miękkie akordy, bas, stopa, szczotka i trzask winyla. Z każdą kolejną stroną
// dochodzi instrumentów. Rusza dopiero po stuknięciu „Otwórz” (przeglądarki wymagają gestu).
const STORAGE_KEY = 'wrappedSound';
const BPM = 78;
const STEP = 60 / BPM / 4;  // szesnastka
const VOLUME = 0.95;

// Akordy (numery MIDI) i bas: dwa takty na każdy obrót pętli
const CHORDS = [
  { bass: 38, notes: [57, 60, 64, 65] },  // Dm9
  { bass: 43, notes: [57, 59, 65, 64] },  // G13
  { bass: 36, notes: [55, 59, 62, 64] },  // Cmaj9
  { bass: 45, notes: [55, 60, 64, 71] },  // Am9
];
const MELODY = [76, null, null, 74, null, 72, null, null, 69, null, 72, null, null, null, 67, null];

let ctx = null;
let master = null;
let tone = null;    // filtr dolnoprzepustowy: przymyka się na pauzie, jakby ktoś zamknął drzwi
let noise = null;
let timer = 0;
let step = 0;
let nextAt = 0;
let mood = 0;
let playing = false;

const freq = midi => 440 * 2 ** ((midi - 69) / 12);

export function enabled() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function toggle() {
  const on = !enabled();
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {}
  if (on && playing === false && ctx) start();
  if (master) master.gain.setTargetAtTime(on ? VOLUME : 0, ctx.currentTime, 0.08);
}

export function setMood(k) { mood = k; }

// Buduje cały tor dźwięku; osobno, żeby dało się go też zagrać do pliku (OfflineAudioContext)
export function wire(audio) {
  ctx = audio;
  master = ctx.createGain();
  master.gain.value = 0;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 6;
  tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 7000;
  tone.connect(limiter).connect(master).connect(ctx.destination);
  const len = ctx.sampleRate;
  noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
}

function env(node, at, peak, attack, release) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + release);
  node.connect(g).connect(tone);
  return g;
}

// Miękkie „elektryczne pianino”: sinus z odrobiną drugiej harmonicznej i lekkim rozstrojeniem
function key(midi, at, length, peak) {
  [[1, 1, -4], [1, 0.6, 5], [2, 0.16, 0]].forEach(([mult, vol, cents]) => {
    const o = ctx.createOscillator();
    o.type = mult === 1 ? 'triangle' : 'sine';
    o.frequency.value = freq(midi) * mult;
    o.detune.value = cents;
    env(o, at, peak * vol, 0.012, length);
    o.start(at);
    o.stop(at + length + 0.1);
  });
}

function bass(midi, at, length) {
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.value = freq(midi);
  env(o, at, 0.34, 0.015, length);
  o.start(at);
  o.stop(at + length + 0.1);
}

function kick(at) {
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(120, at);
  o.frequency.exponentialRampToValueAtTime(42, at + 0.11);
  env(o, at, 0.55, 0.003, 0.2);
  o.start(at);
  o.stop(at + 0.3);
}

function brush(at, peak, length, hz, type = 'highpass') {
  const s = ctx.createBufferSource();
  s.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = hz;
  s.connect(f);
  env(f, at, peak, 0.002, length);
  s.start(at, Math.random() * 0.5, length + 0.1);
}

function playStep(n, at) {
  const bar = Math.floor(n / 16);
  const s = n % 16;
  const chord = CHORDS[bar % CHORDS.length];
  const swing = s % 2 ? STEP * 0.28 : 0;
  const t = at + swing;
  if (s === 0) chord.notes.forEach((m, i) => key(m, t + i * 0.018, 2.4, 0.075));
  if (s === 10) chord.notes.slice(1).forEach((m, i) => key(m, t + i * 0.01, 0.9, 0.045));
  if (s === 0) bass(chord.bass, t, 0.9);
  if (s === 7) bass(chord.bass + 12, t, 0.25);
  if (s === 10) bass(chord.bass, t, 0.5);
  if (Math.random() < 0.3) brush(t + Math.random() * STEP, 0.012, 0.012, 3000, 'bandpass');  // trzask winyla
  if (mood > 0.02 || bar >= 2) {
    if (s === 0 || s === 9) kick(t);
    if (s === 4 || s === 12) brush(t, 0.13, 0.13, 1800);
  }
  if ((mood > 0.12 || bar >= 4) && s % 2 === 0) brush(t, s % 4 ? 0.045 : 0.025, 0.035, 7500);
  if (mood > 0.3 && bar % 2 === 1 && MELODY[s]) key(MELODY[s], t, 0.7, 0.05);
  if (mood > 0.65 && bar % 2 === 0 && MELODY[(s + 5) % 16]) key(MELODY[(s + 5) % 16] + 12, t, 0.45, 0.022);
}

export function schedule(until) {
  while (nextAt < until) {
    playStep(step, nextAt);
    step += 1;
    nextAt += STEP;
  }
}

export function start() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    if (!ctx) wire(new Audio());
    ctx.resume();
    if (playing || !enabled()) return;
    playing = true;
    step = 0;
    nextAt = ctx.currentTime + 0.08;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(VOLUME, ctx.currentTime, 0.5);
    tone.frequency.setTargetAtTime(7000, ctx.currentTime, 0.1);
    timer = setInterval(() => {
      if (ctx.state === 'running') {
        // Po uśpieniu karty zegar uciekł: nie nadrabiamy zaległych nut
        if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
        schedule(ctx.currentTime + 0.25);
      }
    }, 60);
  } catch (err) {
    console.error('Wrapped, muzyka:', err);
  }
}

// Pauza (przytrzymany palec, schowana apka): muzyka zostaje w tle, jak zza ściany
export function duck(on) {
  if (!ctx || !playing) return;
  tone.frequency.setTargetAtTime(on ? 320 : 7000, ctx.currentTime, 0.12);
  if (document.hidden) ctx.suspend();
  else ctx.resume();
}

export function stop() {
  clearInterval(timer);
  playing = false;
  if (!ctx) return;
  master.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
  const old = ctx;
  setTimeout(() => { if (!playing) old.suspend(); }, 700);
}

/* ----- Pojedyncze dźwięki ----- */
export function sfx(name) {
  if (!ctx || !playing || !enabled() || ctx.state !== 'running') return;
  const t = ctx.currentTime + 0.01;
  if (name === 'flip') {  // szelest kartki
    brush(t, 0.1, 0.16, 2600, 'bandpass');
    brush(t + 0.07, 0.07, 0.22, 4200, 'bandpass');
  } else if (name === 'thud') {
    kick(t);
    brush(t, 0.3, 0.16, 300, 'lowpass');
  } else if (name === 'pop') {
    key(84, t, 0.12, 0.05);
  } else if (name === 'win') {
    [72, 76, 79, 84].forEach((m, i) => key(m, t + i * 0.07, 0.8, 0.08));
  } else if (name === 'miss') {
    [67, 63].forEach((m, i) => key(m, t + i * 0.14, 0.5, 0.08));
  }
}
