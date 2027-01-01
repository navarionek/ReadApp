/* Reklama: render klatka po klatce. Potrzebne: node, playwright (Chromium), python3 z numpy i Pillow, ffmpeg.
   node render.cjs klatki 3.1 7.4 ...    pojedyncze klatki do podglądu (KATALOG/t-*.png)
   node render.cjs kartki                tekstury przewracanych kartek (kartka-*.jpg)
   node render.cjs film                  cały film bez dźwięku (KATALOG/obraz.mp4)
   Zmienne: KATALOG (wyniki), THREE (lokalny three.module.min.js, gdy nie ma dostępu do CDN), PROCESY (domyślnie 4) */
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = process.env.KATALOG || path.join(__dirname, 'wynik');
const FPS = 30;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.m4a': 'audio/mp4' };

function serve() {
  const server = http.createServer((req, res) => {
    const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => server.listen(0, () => resolve(server)));
}

async function open(server) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => { console.error('BŁĄD', e.message); process.exit(1); });
  page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) console.error(m.text()); });
  if (process.env.THREE) await page.route(/cdn\.jsdelivr\.net.*three\.module\.min\.js/, r => r.fulfill({ path: process.env.THREE, contentType: 'text/javascript' }));
  await page.goto(`http://localhost:${server.address().port}/${path.basename(__dirname)}/?t=0`);
  await page.waitForSelector('html[data-ready]', { timeout: 60000 });
  const cdp = await page.context().newCDPSession(page);
  const shot = async (t, opt = {}) => {
    await page.evaluate(([time, o]) => { window.film.seek(time, o); }, [t, opt]);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
    return Buffer.from(data, 'base64');
  };
  return { browser, page, shot };
}

// Ile podklatek składa się na rozmycie ruchu: dużo tam, gdzie kadr pędzi
const SAMPLES = [[0.7, 1, 8], [1.45, 1.75, 8], [2.2, 3.02, 8], [3.02, 3.3, 6], [4, 4.75, 12], [5.5, 6.25, 8], [6.25, 8.8, 12], [9, 9.6, 14], [9.7, 10.3, 8],
  [11.5, 12.5, 12], [14.25, 15, 8], [18, 18.7, 8], [18.7, 20.4, 8], [21, 21.7, 8], [25.4, 25.7, 8]];
const samples = t => SAMPLES.find(([a, b]) => t >= a - 0.001 && t < b)?.[2] || 4;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const [mode, ...rest] = process.argv.slice(2);
  const server = await serve();
  if (mode === 'klatki') {
    const { browser, shot } = await open(server);
    for (const t of rest) fs.writeFileSync(path.join(OUT, `t-${Number(t).toFixed(3).padStart(6, '0')}.png`), await shot(Number(t)));
    await browser.close();
  } else if (mode === 'kartki') {
    const { browser, page, shot } = await open(server);
    const curls = await page.evaluate(() => window.film.CURLS);
    for (const c of curls) {
      fs.writeFileSync(path.join(OUT, 'k.png'), await shot(c.at, { bare: true }));
      await new Promise(r => spawn('ffmpeg', ['-v', 'error', '-y', '-i', path.join(OUT, 'k.png'), '-q:v', '3', path.join(__dirname, `kartka-${c.name}.jpg`)], { stdio: 'inherit' }).on('exit', r));
    }
    await browser.close();
  } else if (mode === 'film') {
    const n = Number(process.env.PROCESY || 4);
    const total = 26 * FPS;
    const todo = Array.from({ length: total }, (_, i) => i).filter(i => !fs.existsSync(path.join(OUT, 'f', `${i}.jpg`)));
    fs.mkdirSync(path.join(OUT, 'f'), { recursive: true });
    const started = Date.now();
    let done = 0;
    await Promise.all(Array.from({ length: n }, async () => {
      const { browser, shot } = await open(server);
      const mixer = spawn('python3', [path.join(__dirname, 'rozmycie.py')], { stdio: ['pipe', 'inherit', 'inherit'] });
      while (todo.length) {
        const i = todo.shift();
        const t = i / FPS;
        const k = samples(t);
        const head = Buffer.alloc(8);
        head.writeUInt32LE(i, 0);
        head.writeUInt32LE(k, 4);
        mixer.stdin.write(head);
        for (let s = 0; s < k; s++) {  // migawka otwarta przez 60% klatki
          const png = await shot(t + (0.6 * s) / k / FPS);
          const len = Buffer.alloc(4);
          len.writeUInt32LE(png.length, 0);
          if (!mixer.stdin.write(Buffer.concat([len, png]))) await new Promise(r => mixer.stdin.once('drain', r));
        }
        if (++done % 60 === 0) console.log(`${done} klatek, ${((Date.now() - started) / 1000).toFixed(0)} s`);
      }
      mixer.stdin.end();
      await new Promise(r => mixer.on('exit', r));
      await browser.close();
    }));
    await new Promise(r => spawn('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(OUT, 'f', '%d.jpg'), '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', path.join(OUT, 'obraz.mp4')], { stdio: 'inherit' }).on('exit', r));
    console.log('gotowe');
  }
  server.close();
})();
