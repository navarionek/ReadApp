import { closeOnBack } from './back.js';
import { el } from './ui.js';

const MIN_SIDE = 48;   // najmniejsza szerokość ramki (px na ekranie)
const RATIO = 2 / 3;   // proporcje .book-cover (style.css): w ramce widać dokładnie to, co potem na półce
const OUT_MAX = 900;   // dłuższy bok gotowego zdjęcia (~100 KB jako JPEG)

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

async function decode(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return await createImageBitmap(file);
  }
}

// Pokazuje zdjęcie z ramką w kształcie okładki do przesuwania i zmiany rozmiaru (palcem albo myszą).
// Zwraca skadrowany JPEG (Blob) albo null, gdy ktoś anulował.
export async function cropImage(file) {
  const bitmap = await decode(file);

  return new Promise(resolve => {
    const W0 = Math.min(window.innerWidth - 64, 520);
    const H0 = Math.round(window.innerHeight * 0.6);
    const scale = Math.min(W0 / bitmap.width, H0 / bitmap.height, 1);
    const W = Math.round(bitmap.width * scale);
    const H = Math.round(bitmap.height * scale);

    // Podgląd w rozdzielczości ekranu (na telefonie 2–3x), inaczej zdjęcie jest rozmyte i pikselowate
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const canvas = el('canvas', { class: 'crop-canvas' });
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    // Na start największa ramka, jaka się mieści, na środku (uchwyty wystają poza zdjęcie, więc overlay ma zapas)
    const w0 = Math.min(W, H * RATIO);
    let rect = { x: (W - w0) / 2, y: (H - w0 / RATIO) / 2, w: w0, h: w0 / RATIO };

    const dim = el('div', { class: 'crop-dim' });
    const clip = el('div', { class: 'crop-clip' }, [dim]);
    const box = el('div', { class: 'crop-box' });
    const handles = ['nw', 'ne', 'sw', 'se'].map(mode => el('div', { class: `crop-handle crop-handle-${mode}` }));
    box.append(...handles);
    const stage = el('div', { class: 'crop-stage' }, [canvas, clip, box]);
    stage.style.width = `${W}px`;
    stage.style.height = `${H}px`;

    const update = () => {
      for (const node of [dim, box]) {
        node.style.left = `${rect.x}px`;
        node.style.top = `${rect.y}px`;
        node.style.width = `${rect.w}px`;
        node.style.height = `${rect.h}px`;
      }
    };
    update();

    const startDrag = mode => e => {
      e.preventDefault();
      e.stopPropagation();
      const target = e.currentTarget;
      try { target.setPointerCapture(e.pointerId); } catch { /* np. zdarzenie bez aktywnego wskaźnika */ }
      const start = { px: e.clientX, py: e.clientY, rect: { ...rect } };
      const move = ev => {
        const dx = ev.clientX - start.px;
        const dy = ev.clientY - start.py;
        const r = start.rect;
        if (mode === 'move') {
          rect = { ...r, x: clamp(r.x + dx, 0, W - r.w), y: clamp(r.y + dy, 0, H - r.h) };
        } else {
          // Przeciwległy róg stoi w miejscu, a szerokość bierze się ze średniej obu kierunków ruchu
          const west = mode.includes('w');
          const north = mode.includes('n');
          const right = r.x + r.w;
          const bottom = r.y + r.h;
          const room = Math.min(west ? right : W - r.x, (north ? bottom : H - r.y) * RATIO);
          const grow = ((west ? -dx : dx) + (north ? -dy : dy) * RATIO) / 2;
          const w = Math.min(room, Math.max(MIN_SIDE, r.w + grow));
          const h = w / RATIO;
          rect = { x: west ? right - w : r.x, y: north ? bottom - h : r.y, w, h };
        }
        update();
      };
      const end = () => {
        target.removeEventListener('pointermove', move);
        target.removeEventListener('pointerup', end);
        target.removeEventListener('pointercancel', end);
      };
      target.addEventListener('pointermove', move);
      target.addEventListener('pointerup', end);
      target.addEventListener('pointercancel', end);
    };
    box.addEventListener('pointerdown', startDrag('move'));
    handles.forEach((handle, i) => handle.addEventListener('pointerdown', startDrag(['nw', 'ne', 'sw', 'se'][i])));

    const finish = result => {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      released();
      bitmap.close?.();
      resolve(result);
    };
    const onKey = e => { if (e.key === 'Escape') finish(null); };

    const cancelBtn = el('button', { type: 'button', class: 'btn btn-outline', text: 'Anuluj' });
    const okBtn = el('button', { type: 'button', class: 'btn btn-primary', text: 'Użyj zdjęcia' });
    cancelBtn.addEventListener('click', () => finish(null));
    okBtn.addEventListener('click', () => {
      const f = bitmap.width / W;
      const sx = Math.round(rect.x * f);
      const sy = Math.round(rect.y * f);
      const sw = Math.min(bitmap.width - sx, Math.round(rect.w * f));
      const sh = Math.min(bitmap.height - sy, Math.round(rect.h * f));
      const outScale = Math.min(1, OUT_MAX / Math.max(sw, sh));
      const out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(sw * outScale));
      out.height = Math.max(1, Math.round(sh * outScale));
      const outCtx = out.getContext('2d');
      outCtx.imageSmoothingQuality = 'high';
      outCtx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, out.width, out.height);
      out.toBlob(blob => finish(blob), 'image/jpeg', 0.85);
    });

    const overlay = el('div', { class: 'crop-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Kadrowanie okładki' }, [
      el('p', { class: 'crop-hint', text: 'Ustaw ramkę na okładce. Tak będzie wyglądać na półce.' }),
      stage,
      el('div', { class: 'crop-actions' }, [cancelBtn, okBtn]),
    ]);
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    const released = closeOnBack(() => finish(null));
  });
}
