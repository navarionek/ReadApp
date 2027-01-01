// Składa reklamę w plik MP4: klatki z Chromium (rozmycie ruchu z kilku chwil na klatkę) + muzyka.
// Z katalogu głównego repo:  python3 reklama/muzyka.py muzyka.wav && node reklama/render.mjs muzyka.wav czytanko-reklama.mp4
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const [music, out, samples = '12', film = ''] = process.argv.slice(2);
if (!out) { console.error('Użycie: node reklama/render.mjs muzyka.wav wynik.mp4 [próbek na klatkę] [film, np. mol]'); process.exit(1); }
const FPS = 30;
const PAGES = 4;
const SHUTTER = 0.55 / FPS;  // migawka otwarta przez trochę ponad pół klatki, jak w kamerze

const root = new URL('..', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  try {
    const path = normalize(decodeURIComponent(req.url.split('?')[0]));
    const body = await readFile(join(root, path.endsWith('/') ? `${path}index.html` : path));
    res.writeHead(200, { 'Content-Type': types[extname(path)] || 'text/html' }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));

const browser = await chromium.launch();
const pages = await Promise.all(Array.from({ length: PAGES }, async () => {
  const page = await browser.newPage();
  page.on('pageerror', e => { console.error(e); process.exit(1); });
  await page.goto(`http://127.0.0.1:${server.address().port}/reklama/?render&film=${film}`);
  await page.waitForFunction('window.ready');
  return page;
}));
const total = Math.round(await pages[0].evaluate('window.ready') * FPS);

const ffmpeg = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-i', music,
  '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-maxrate', '24M', '-bufsize', '24M', '-g', '30',
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', '-shortest', out], { stdio: ['pipe', 'inherit', 'inherit'] });

// Strony liczą klatki równolegle, a do ffmpeg trafiają po kolei
const done = new Map();
let next = 0;
let written = 0;
await Promise.all(pages.map(async page => {
  while (next < total) {
    const i = next++;
    const data = await page.evaluate(([t, s, n]) => window.frame(t, s, n), [i / FPS, SHUTTER, Number(samples)]);
    done.set(i, Buffer.from(data, 'base64'));
    while (done.has(written)) {
      const frame = done.get(written);
      done.delete(written++);
      if (!ffmpeg.stdin.write(frame)) await new Promise(r => ffmpeg.stdin.once('drain', r));
    }
  }
}));
ffmpeg.stdin.end();
const code = await new Promise(r => ffmpeg.on('close', r));
await browser.close();
server.close();
console.log(`${total} klatek, ${out}`);
process.exit(code);
