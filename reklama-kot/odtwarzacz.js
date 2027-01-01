import './film.js';

/* ----------------- Reklama: podgląd na żywo ----------------- */
// ?t=12.5 zatrzymuje na klatce (tak robi też render.cjs, który woła window.film.seek)
const { seek, DURATION } = window.film;
const stage = document.getElementById('film');
const play = document.getElementById('play');
const sound = document.getElementById('sound');
const still = new URLSearchParams(window.location.search).get('t');

const scale = () => { stage.style.transform = `translate(-50%,-50%) scale(${Math.min(window.innerWidth / 1080, window.innerHeight / 1920)})`; };
window.addEventListener('resize', scale);
scale();
seek(Number(still) || 0);
document.documentElement.dataset.ready = '1';

if (still === null) {
  play.hidden = false;
  play.addEventListener('click', async () => {
    play.hidden = true;
    await sound.play().catch(() => {});
    const from = performance.now();
    const tick = now => {
      seek(sound.paused ? ((now - from) / 1000) % DURATION : sound.currentTime);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
