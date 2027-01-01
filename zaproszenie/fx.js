/* ----------------- Efekty zaproszenia na canvasie: fajerwerki, kartki, litery, iskry ----------------- */
// Jedna pętla na canvas; staje, gdy nie ma co rysować albo canvas jest poza ekranem. Bez bibliotek.
const MAX = 420;      // więcej cząstek naraz telefon już czuje
const GRAVITY = 620;  // px/s²
const TAU = Math.PI * 2;
export const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];

export class Fx {
  constructor(canvas, colors, letters = '') {
    Object.assign(this, { canvas, colors, letters: [...letters.replace(/\s/g, '')], items: [], every: 0, next: 0, frame: 0 });
    this.ctx = canvas.getContext('2d');
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.wake(); }).observe(canvas);
    document.addEventListener('visibilitychange', () => this.wake());
  }

  resize() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);  // konfetti nie musi być ostre, a pikseli jest prawie o połowę mniej
    this.w = this.canvas.clientWidth;
    this.h = this.canvas.clientHeight;
    this.canvas.width = this.w * dpr;
    this.canvas.height = this.h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Fajerwerki co `every` ms (0 = koniec); leci też przy okazji kilka kartek z góry
  show(every) {
    if (calm) return;
    this.every = every;
    this.next = 0;
    this.wake();
  }

  wake() {
    if (this.frame || !this.visible || document.hidden || (!this.items.length && !this.every)) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(t => this.tick(t));
  }

  // Litera narysowana raz i potem kopiowana: pisanie fontem w innym rozmiarze co cząstkę było najdroższe
  letter(char, color) {
    const key = char + color;
    this.stamps ??= new Map();
    if (!this.stamps.has(key)) {
      const stamp = document.createElement('canvas');
      stamp.width = stamp.height = 96;
      const ctx = stamp.getContext('2d');
      ctx.font = '900 64px Anybody, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.fillText(char.toUpperCase(), 48, 48);
      this.stamps.set(key, stamp);
    }
    return this.stamps.get(key);
  }

  add(item) {
    if (this.items.length < MAX) this.items.push({ age: 0, rot: rand(0, TAU), spin: rand(-6, 6), ...item });
  }

  rocket() {
    const x = rand(0.08, 0.92) * this.w;
    const top = rand(0.08, 0.45) * this.h;
    this.add({ kind: 'rocket', x, y: this.h, vx: rand(-40, 40), vy: -Math.sqrt(2 * GRAVITY * (this.h - top)), life: 9, color: pick(this.colors) });
  }

  explode(x, y) {
    const color = pick(this.colors);
    const second = pick(this.colors);
    const n = 46;
    const speed = rand(190, 330);
    for (let i = 0; i < n; i++) {
      const inner = i % 3 === 0;
      const v = inner ? speed * 0.55 : speed * rand(0.9, 1.05);
      const a = (i / n) * TAU;
      this.add({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 1.7, pull: 0.28, life: rand(1, 1.7), size: inner ? 2.2 : 3.2, color: inner ? second : color });
    }
  }

  // Wybuch wszystkiego naraz: kartki, litery imienia, gwiazdki, konfetti
  burst(x, y, count = 60, speed = 800) {
    if (calm) return;
    const kinds = ['rect', 'rect', 'star', 'paper', ...(this.letters.length ? ['letter', 'letter'] : [])];
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const v = speed * Math.sqrt(Math.random());
      const kind = pick(kinds);
      this.add({ kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.35, drag: 1.3, pull: 1, life: rand(1.6, 3), size: kind === 'rect' ? rand(7, 13) : rand(13, 30), color: pick(this.colors), char: kind === 'letter' ? pick(this.letters) : '', flip: rand(4, 11) });
    }
    this.wake();
  }

  trail(x, y) {
    if (calm) return;
    this.add({ kind: 'star', x, y, vx: rand(-60, 60), vy: rand(-80, 20), drag: 1, pull: 0.5, life: 0.8, size: rand(6, 14), color: pick(this.colors), flip: 0 });
    this.wake();
  }

  tick(now) {
    const dt = Math.min(0.04, (now - this.last) / 1000);
    this.last = now;
    if (this.every && now > this.next) {
      this.next = now + this.every * rand(0.6, 1.4);
      this.rocket();
      this.add({ kind: 'paper', x: rand(0, this.w), y: -30, vx: rand(-50, 50), vy: 60, drag: 1.2, pull: 0.22, life: 9, size: rand(14, 30), color: pick(this.colors), flip: rand(2, 4) });
    }
    const { ctx } = this;
    ctx.clearRect(0, 0, this.w, this.h);
    const blown = [];
    this.items = this.items.filter(p => {
      p.age += dt;
      const fade = Math.exp(-(p.drag || 0) * dt);
      p.vx *= fade;
      p.vy = p.vy * fade + GRAVITY * (p.pull ?? 1) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      if (p.kind === 'rocket' && p.vy > -40) { blown.push(p); return false; }
      if (p.age > p.life || p.y > this.h + 50) return false;
      this.draw(p);
      return true;
    });
    blown.forEach(p => this.explode(p.x, p.y));
    ctx.globalAlpha = 1;
    this.frame = 0;
    const last = this.last;
    this.wake();
    this.last = last;
  }

  draw(p) {
    const { ctx } = this;
    ctx.globalAlpha = Math.min(1, (p.life - p.age) * 2.5);
    ctx.fillStyle = p.color;
    ctx.strokeStyle = p.color;
    if (p.kind === 'spark' || p.kind === 'rocket') {
      ctx.lineWidth = p.size || 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.06, p.y - p.vy * 0.06);
      ctx.stroke();
      return;
    }
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.flip) ctx.scale(1, Math.cos(p.age * p.flip));  // obracanie się w locie
    const s = p.size;
    if (p.kind === 'star') {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? s * 0.18 : s / 2;
        ctx.lineTo(Math.cos((i / 8) * TAU) * r, Math.sin((i / 8) * TAU) * r);
      }
      ctx.fill();
    } else if (p.kind === 'letter') {
      const side = s * 1.95;  // pismo 64 px na kafelku 96 px
      ctx.drawImage(this.letter(p.char, p.color), -side / 2, -side / 2, side, side);
    } else if (p.kind === 'paper') {
      ctx.fillStyle = '#fff6e4';
      ctx.fillRect(-s / 2, -s * 0.7, s, s * 1.4);
      ctx.fillStyle = p.color;
      for (let i = 0; i < 4; i++) ctx.fillRect(-s * 0.34, -s * 0.48 + i * s * 0.26, s * (i === 3 ? 0.4 : 0.68), s * 0.09);
    } else {
      ctx.fillRect(-s / 2, -s / 3.5, s, s / 1.75);
    }
    ctx.restore();
  }
}
