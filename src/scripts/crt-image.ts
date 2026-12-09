const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const imageCache = new Map<string, HTMLImageElement>();

interface SpotlightState {
  cx: number;
  cy: number;
  tx: number;
  ty: number;
  radius: number;
  targetRadius: number;
  rafId: number;
  drawFn?: () => void;
}

const spotlightMap = new WeakMap<HTMLCanvasElement, SpotlightState>();
const pixelCache = new WeakMap<HTMLImageElement, Map<string, Uint8ClampedArray>>();

function getSampledPixels(
  img: HTMLImageElement,
  cols: number,
  rows: number,
  sx: number,
  sy: number,
  sw: number,
  sh: number
): Uint8ClampedArray | null {
  let bySize = pixelCache.get(img);
  if (!bySize) {
    bySize = new Map();
    pixelCache.set(img, bySize);
  }
  const key = `${cols}x${rows}`;
  const cached = bySize.get(key);
  if (cached) return cached;

  const off = document.createElement('canvas');
  off.width = cols;
  off.height = rows;
  const octx = off.getContext('2d');
  if (!octx) return null;

  octx.drawImage(img, sx, sy, sw, sh, 0, 0, cols, rows);
  const data = octx.getImageData(0, 0, cols, rows).data;
  bySize.set(key, data);
  return data;
}

function cssToken(name: string, fallback: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

function drawPlaceholder(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  label: string,
  hint: string
): void {
  const bg = cssToken('--bg', '#18130c');
  const amber = cssToken('--amber', '#e29b45');
  const rust = cssToken('--rust', '#d85a22');
  const cream = cssToken('--cream', '#efe1c2');
  const muted = cssToken('--muted', '#9f753e');
  const grid = cssToken('--grid', 'rgba(226, 155, 69, 0.2)');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = grid;
  for (let y = 8; y < h; y += 16) {
    for (let x = 8; x < w; x += 16) {
      ctx.fillRect(x, y, 1, 1);
    }
  }

  ctx.save();
  ctx.strokeStyle = amber;
  ctx.globalAlpha = 0.35;
  ctx.setLineDash([4, 4]);
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.restore();

  ctx.strokeStyle = amber;
  ctx.lineWidth = 2;
  const b = 12;
  const m = 10;
  ctx.beginPath();
  ctx.moveTo(m, m + b); ctx.lineTo(m, m); ctx.lineTo(m + b, m);
  ctx.moveTo(w - m - b, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + b);
  ctx.moveTo(m, h - m - b); ctx.lineTo(m, h - m); ctx.lineTo(m + b, h - m);
  ctx.moveTo(w - m - b, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - b);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = '11px "DotGothic16", monospace';
  ctx.fillStyle = rust;
  ctx.fillText('[ IMAGE SLOT ]', w / 2, h / 2 - 14);

  ctx.font = '14px "DotGothic16", monospace';
  ctx.fillStyle = cream;
  ctx.fillText(label, w / 2, h / 2 + 8);

  ctx.font = '11px "DotGothic16", monospace';
  ctx.fillStyle = muted;
  ctx.fillText(hint, w / 2, h / 2 + 28);
}

function getCoverCrop(img: HTMLImageElement, dstW: number, dstH: number) {
  const imgRatio = img.width / Math.max(1, img.height);
  const dstRatio = dstW / Math.max(1, dstH);
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (imgRatio > dstRatio) {
    sw = img.height * dstRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / dstRatio;
    sy = (img.height - sh) / 2;
  }
  return { sx, sy, sw, sh };
}

function drawDitheredImage(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  img: HTMLImageElement,
  label: string,
  spotlight?: { cx: number; cy: number; radius: number }
): void {
  const bg = cssToken('--bg', '#18130c');
  const amber = cssToken('--amber', '#e29b45');
  const rust = cssToken('--rust', '#d85a22');
  const cream = cssToken('--cream', '#efe1c2');

  const cell = 4;
  const cols = Math.floor(w / cell);
  const rows = Math.floor(h / cell);

  const { sx, sy, sw, sh } = getCoverCrop(img, w, h);
  const data = getSampledPixels(img, cols, rows, sx, sy, sw, sh);
  if (!data) return;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const spotR = spotlight?.radius || 0;
  const spotX = spotlight?.cx || 0;
  const spotY = spotlight?.cy || 0;

  // Reveal full-color underlying image inside smoothed cursor spotlight
  if (spotR > 2) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(spotX, spotY, spotR * 0.92, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    ctx.restore();
  }

  const innerClear = spotR * 0.52;
  const outerScatter = spotR * 1.45;

  for (let cy = 0; cy < rows; cy++) {
    const bayerRow = BAYER_4X4[cy & 3];
    const py = cy * cell;
    for (let cx = 0; cx < cols; cx++) {
      const px = cx * cell;
      let drawX = px;
      let drawY = py;

      if (spotR > 2) {
        const dx = px - spotX;
        const dy = py - spotY;
        const dist = Math.hypot(dx, dy);
        if (dist < innerClear) continue;
        if (dist < outerScatter && dist > 0.001) {
          const t = 1 - dist / outerScatter;
          const push = t * t * spotR * 0.62;
          drawX += (dx / dist) * push;
          drawY += (dy / dist) * push;
        }
      }

      const i = (cy * cols + cx) * 4;
      const lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
      const level = lum + (bayerRow[cx & 3] / 16 - 0.5) * 0.25;

      if (level < 0.2) continue;
      if (level < 0.45) ctx.fillStyle = rust;
      else if (level < 0.74) ctx.fillStyle = amber;
      else ctx.fillStyle = cream;

      ctx.fillRect(Math.floor(drawX), Math.floor(drawY), 3, 2);
    }
  }

  ctx.font = '11px "DotGothic16", monospace';
  const tag = `▸ ${label}`;
  const tw = Math.ceil(ctx.measureText(tag).width);
  ctx.fillStyle = bg;
  ctx.fillRect(10, 10, tw + 12, 20);
  ctx.strokeStyle = amber;
  ctx.lineWidth = 1;
  ctx.strokeRect(10, 10, tw + 12, 20);
  ctx.textAlign = 'left';
  ctx.fillStyle = cream;
  ctx.fillText(tag, 16, 24);
}

function attachSpotlight(canvas: HTMLCanvasElement, drawFn: () => void): SpotlightState {
  let state = spotlightMap.get(canvas);
  if (state) {
    state.drawFn = drawFn;
    return state;
  }

  state = { cx: 0, cy: 0, tx: 0, ty: 0, radius: 0, targetRadius: 0, rafId: 0, drawFn };
  spotlightMap.set(canvas, state);

  const tick = () => {
    if (!state) return;
    state.cx += (state.tx - state.cx) * 0.2;
    state.cy += (state.ty - state.cy) * 0.2;
    state.radius += (state.targetRadius - state.radius) * 0.12;
    state.drawFn?.();
    const moving =
      Math.abs(state.targetRadius - state.radius) > 0.4 ||
      Math.abs(state.tx - state.cx) > 0.4 ||
      Math.abs(state.ty - state.cy) > 0.4 ||
      state.targetRadius > 0;
    if (moving) {
      state.rafId = requestAnimationFrame(tick);
    } else {
      state.radius = 0;
      state.rafId = 0;
    }
  };

  const kick = () => {
    if (state && !state.rafId) {
      state.rafId = requestAnimationFrame(tick);
    }
  };

  canvas.addEventListener('pointermove', (e) => {
    if (!state) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const ny = ((e.clientY - rect.top) / rect.height) * canvas.height;
    if (state.targetRadius === 0) {
      state.cx = nx;
      state.cy = ny;
    }
    state.tx = nx;
    state.ty = ny;
    state.targetRadius = Math.min(canvas.width, canvas.height) * 0.28;
    kick();
  });

  canvas.addEventListener('pointerleave', () => {
    if (!state) return;
    state.targetRadius = 0;
    kick();
  });

  return state;
}

/**
 * Renders a lightweight CRT image-slot placeholder, or a 4x4 Bayer-dithered
 * horizontal-scanline CRT render with cursor dither-clearing spotlight if an imageSrc is supplied.
 */
export function renderCrtSlot(
  canvas: HTMLCanvasElement,
  opts: { label: string; hint: string; imageSrc?: string }
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const src = opts.imageSrc?.trim();

  if (!src) {
    canvas.dataset.crtSrc = '';
    drawPlaceholder(ctx, w, h, opts.label, opts.hint);
    return;
  }

  canvas.dataset.crtSrc = src;

  const renderReal = (img: HTMLImageElement) => {
    if (canvas.dataset.crtSrc !== src) return;
    const state = attachSpotlight(canvas, () =>
      drawDitheredImage(ctx, w, h, img, opts.label, state)
    );
    drawDitheredImage(ctx, w, h, img, opts.label, state);
  };

  const cached = imageCache.get(src);
  if (cached) {
    if (cached.complete && cached.naturalWidth > 0) {
      renderReal(cached);
    } else {
      drawPlaceholder(ctx, w, h, opts.label, opts.hint);
      if (!cached.complete) {
        cached.addEventListener('load', () => renderReal(cached), { once: true });
      }
    }
    return;
  }

  drawPlaceholder(ctx, w, h, opts.label, opts.hint);
  const img = new Image();
  img.crossOrigin = 'anonymous';
  imageCache.set(src, img);
  img.addEventListener('load', () => renderReal(img), { once: true });
  img.addEventListener(
    'error',
    () => {
      if (canvas.dataset.crtSrc === src) {
        drawPlaceholder(ctx, w, h, opts.label, opts.hint);
      }
    },
    { once: true }
  );
  img.src = src;
}
