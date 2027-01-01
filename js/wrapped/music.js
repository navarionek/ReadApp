/* ----------------- Wrapped: muzyka (jeden zapętlony utwór) i dźwięki (Web Audio) ----------------- */
// Utwór rusza razem z otwarciem Wrapped, a gdy przeglądarka czeka na gest, z pierwszym stuknięciem. Gra w kółko fragment LOOP;
// autor i licencja: audio/README.md i podpis na ostatniej stronie.
const STORAGE_KEY = 'wrappedSound';
const TRACK = 'audio/wrapped.mp3';
const LOOP = [52.9935, 148.9941];  // sekundy: ten sam fragment wraca po 48 taktach
const VOLUME = 0.6;

// iPhone traktuje Web Audio jak dźwięki dodatkowe i wycisza je przełącznikiem dzwonka. „playback” = gra jak muzyka.
// Po zamknięciu wracamy do zwykłego trybu, żeby nie trzymać cudzej muzyki w pauzie.
function asMusic(on) {
  try {
    if (navigator.audioSession) navigator.audioSession.type = on ? 'playback' : 'auto';
  } catch {}
}

let ctx = null;
let master = null;
let tone = null;    // filtr dolnoprzepustowy: przymyka się na pauzie, jakby ktoś zamknął drzwi
let effects = null;
let noise = null;
let source = null;
let bytes = null;   // pobierany plik
let tune = null;    // rozkodowany utwór
let decoding = null; // trwające rozkodowanie: kilka stuknięć naraz nie robi tego kilka razy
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
  if (on) start();
  else fade(0, 0.08);
}

function fade(volume, time) {
  if (!master) return;
  master.gain.cancelScheduledValues(ctx.currentTime);
  master.gain.setTargetAtTime(volume, ctx.currentTime, time);
}

// Pobranie z wyprzedzeniem, gdy ktoś ogląda okładkę
export function preload() {
  if (!enabled()) return;
  bytes ??= fetch(TRACK)
    .then(res => { if (!res.ok) throw new Error(`${TRACK}: ${res.status}`); return res.arrayBuffer(); })
    .catch(err => { bytes = null; console.error('Wrapped, muzyka:', err); return null; });
}

function wire() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain();
  master.gain.value = 0;
  tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 20000;
  tone.connect(master).connect(ctx.destination);
  effects = ctx.createGain();
  effects.connect(ctx.destination);
  const len = ctx.sampleRate;
  noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
}

export async function start() {
  if (!(window.AudioContext || window.webkitAudioContext)) return;
  try {
    asMusic(enabled());
    if (!ctx) wire();
    ctx.resume();
    playing = true;
    if (!enabled()) return;
    fade(VOLUME, 0.15);
    if (source) return;
    if (!tune) {
      preload();
      const file = await bytes;
      if (!file) return;
      // decodeAudioData zabiera bufor, więc dostaje kopię
      if (!tune) decoding ??= ctx.decodeAudioData(file.slice(0)).finally(() => { decoding = null; });
      tune ??= await decoding;
      bytes = null;
    }
    if (!playing || source || !enabled()) return;  // ktoś zdążył zamknąć albo wyciszyć
    source = ctx.createBufferSource();
    source.buffer = tune;
    source.loop = true;
    [source.loopStart, source.loopEnd] = LOOP;
    source.connect(tone);
    source.start();
  } catch (err) {
    console.error('Wrapped, muzyka:', err);
  }
}

export function unlock() {
  if (playing && ctx?.state !== 'running') start();
}

// Pauza (przytrzymany palec, schowana apka): muzyka zostaje w tle, jak zza ściany
export function duck(on) {
  if (!ctx || !playing) return;
  tone.frequency.setTargetAtTime(on ? 320 : 20000, ctx.currentTime, 0.12);
  if (document.hidden) ctx.suspend();
  else ctx.resume();
}

export function stop() {
  playing = false;
  if (!ctx) return;
  fade(0, 0.12);
  setTimeout(() => {
    if (playing) return;
    source?.stop();
    source = null;
    tone.frequency.value = 20000;
    ctx.suspend();
    asMusic(false);
  }, 700);
}

function env(node, at, peak, attack, release) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + release);
  node.connect(g).connect(effects);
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
