import { playClickSound } from './os-sound';
import { safeStorageGet, safeStorageSet } from './storage';

type GameState = 'idle' | 'running' | 'gameover';

interface Obstacle {
  x: number;
  w: number;
  h: number;
  y: number;
  kind: 'cactus-sm' | 'cactus-lg' | 'cactus-pair' | 'drone';
}

interface Cloud {
  x: number;
  y: number;
  w: number;
  speedMul: number;
}

interface DinoPalette {
  bg: string;
  amber: string;
  rust: string;
  cream: string;
  muted: string;
  grid: string;
}

const DINO_STAND = [
  '......######.',
  '.....########',
  '.....##.#####',
  '.....########',
  '.....####....',
  '#...#######..',
  '#..#######...',
  '#########....',
  '########.....',
  '.######......',
  '..##.##......',
  '..##..#......',
  '..###..#.....',
];

const DINO_RUN_A = [
  '......######.',
  '.....########',
  '.....##.#####',
  '.....########',
  '.....####....',
  '#...#######..',
  '#..#######...',
  '#########....',
  '########.....',
  '.######......',
  '..##.##......',
  '..##.........',
  '..###..##....',
];

const DINO_RUN_B = [
  '......######.',
  '.....########',
  '.....##.#####',
  '.....########',
  '.....####....',
  '#...#######..',
  '#..#######...',
  '#########....',
  '########.....',
  '.######......',
  '..##.##......',
  '.....##......',
  '.##..###.....',
];

function drawSprite(
  ctx: CanvasRenderingContext2D,
  rows: string[],
  x: number,
  y: number,
  px: number,
  color: string,
  eyeColor?: string
): void {
  ctx.fillStyle = color;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < row.length; c++) {
      if (row[c] === '#') {
        ctx.fillRect(Math.round(x + c * px), Math.round(y + r * px), px, px);
      }
    }
  }
  if (eyeColor) {
    ctx.fillStyle = eyeColor;
    ctx.fillRect(Math.round(x + 7 * px), Math.round(y + 2 * px), px, px);
  }
}

function readPalette(): DinoPalette {
  const styles = getComputedStyle(document.documentElement);
  const tok = (name: string, fb: string) => styles.getPropertyValue(name).trim() || fb;
  return {
    bg: tok('--bg', '#18130c'),
    amber: tok('--amber', '#e29b45'),
    rust: tok('--rust', '#d85a22'),
    cream: tok('--cream', '#efe1c2'),
    muted: tok('--muted', '#9f753e'),
    grid: tok('--grid', 'rgba(226, 155, 69, 0.22)'),
  };
}

/**
 * Chrome-offline style retro CRT Dino runner for the mobile service gate.
 * Runs requestAnimationFrame strictly while playing and caches theme CSS tokens.
 */
export function initMobileDino(): void {
  const canvas = document.getElementById('mobile-dino-canvas') as HTMLCanvasElement | null;
  const ctx = canvas?.getContext('2d');
  const statusEl = document.querySelector<HTMLElement>('[data-dino-status]');
  const hiEl = document.querySelector<HTMLElement>('[data-dino-hi]');
  const jumpBtn = document.querySelector<HTMLButtonElement>('[data-dino-jump]');

  if (!canvas || !ctx) return;

  const W = canvas.width;
  const H = canvas.height;
  const GROUND_Y = 114;
  const PX = 2;
  const DINO_W = 13 * PX;
  const DINO_H = 13 * PX;
  const DINO_X = 28;
  const BASE_Y = GROUND_Y - DINO_H;

  let palette = readPalette();
  let state: GameState = 'idle';
  let dinoY = BASE_Y;
  let dinoVy = 0;
  let speed = 180;
  let score = 0;
  let savedBest = Number(safeStorageGet('crt-dino-best') || '0');
  let best = savedBest;
  let groundOffset = 0;
  let spawnTimer = 0.85;
  let animTime = 0;
  let rafId = 0;
  let lastNow = performance.now();

  const obstacles: Obstacle[] = [];
  const clouds: Cloud[] = [
    { x: 95, y: 26, w: 28, speedMul: 0.22 },
    { x: 245, y: 40, w: 36, speedMul: 0.16 },
    { x: 340, y: 20, w: 24, speedMul: 0.26 },
  ];

  const persistBest = () => {
    const intBest = Math.floor(best);
    if (intBest > savedBest) {
      savedBest = intBest;
      safeStorageSet('crt-dino-best', String(intBest));
    }
  };

  const syncHud = () => {
    const hiStr = String(Math.min(99999, Math.floor(best))).padStart(5, '0');
    if (hiEl) hiEl.textContent = `HI ${hiStr}`;
    if (!statusEl) return;
    if (state === 'idle') statusEl.textContent = 'TAP TO JUMP · RUN';
    else if (state === 'running') statusEl.textContent = `SCORE ${String(Math.floor(score)).padStart(5, '0')}`;
    else statusEl.textContent = `GAME OVER · ${Math.floor(score)} PTS`;
  };
  syncHud();

  const spawnObstacle = () => {
    const roll = Math.random();
    let kind: Obstacle['kind'] = 'cactus-sm';
    let w = 12;
    let h = 22;
    let y = GROUND_Y - h;

    if (score >= 220 && roll > 0.74) {
      kind = 'drone';
      w = 22;
      h = 12;
      y = Math.random() > 0.45 ? GROUND_Y - 38 : GROUND_Y - 18;
    } else if (roll > 0.48) {
      kind = 'cactus-pair';
      w = 24;
      h = 22;
      y = GROUND_Y - h;
    } else if (roll > 0.24) {
      kind = 'cactus-lg';
      w = 14;
      h = 30;
      y = GROUND_Y - h;
    }

    obstacles.push({ x: W + 16, w, h, y, kind });
  };

  const drawCactus = (obs: Obstacle, color: string, hiColor: string) => {
    const x = Math.round(obs.x);
    const y = Math.round(obs.y);
    ctx.fillStyle = color;

    if (obs.kind === 'drone') {
      ctx.fillRect(x, y + 4, 22, 4);
      ctx.fillRect(x + 6, y, 10, 12);
      const wingUp = Math.floor(animTime * 8) % 2 === 0;
      ctx.fillRect(x + 2, wingUp ? y - 3 : y + 9, 6, 4);
      ctx.fillStyle = hiColor;
      ctx.fillRect(x + 2, y + 5, 3, 2);
      return;
    }

    if (obs.kind === 'cactus-pair') {
      ctx.fillRect(x + 4, y + 2, 4, obs.h - 2);
      ctx.fillRect(x, y + 8, 4, 3);
      ctx.fillRect(x, y + 4, 2, 5);
      ctx.fillRect(x + 15, y, 5, obs.h);
      ctx.fillRect(x + 20, y + 7, 4, 3);
      ctx.fillRect(x + 22, y + 3, 2, 5);
      return;
    }

    const stemW = obs.kind === 'cactus-lg' ? 6 : 4;
    const stemX = x + Math.floor((obs.w - stemW) / 2);
    ctx.fillRect(stemX, y, stemW, obs.h);
    ctx.fillRect(x, y + 7, stemX - x, 3);
    ctx.fillRect(x, y + 3, 3, 5);
    ctx.fillRect(stemX + stemW, y + 10, x + obs.w - (stemX + stemW), 3);
    ctx.fillRect(x + obs.w - 3, y + 5, 3, 6);
  };

  const renderFrame = () => {
    const { bg, amber, rust, cream, muted, grid } = palette;

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = grid;
    for (let gx = 0; gx < W; gx += 24) {
      ctx.fillRect(gx, 18, 1, 1);
      ctx.fillRect(gx + 12, 54, 1, 1);
    }

    ctx.fillStyle = muted;
    ctx.globalAlpha = 0.35;
    for (const cl of clouds) {
      const cx = Math.round(cl.x);
      ctx.fillRect(cx, cl.y, cl.w, 4);
      ctx.fillRect(cx + 6, cl.y - 4, cl.w - 12, 4);
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = amber;
    ctx.fillRect(0, GROUND_Y, W, 2);
    ctx.fillStyle = muted;
    for (let px = -Math.floor(groundOffset % 36); px < W; px += 36) {
      ctx.fillRect(px + 4, GROUND_Y + 6, 8, 2);
      ctx.fillRect(px + 20, GROUND_Y + 10, 4, 2);
    }

    for (const obs of obstacles) {
      drawCactus(obs, rust, cream);
    }

    const sprite =
      state !== 'running' || dinoY < BASE_Y - 1
        ? DINO_STAND
        : Math.floor(animTime * 11) % 2 === 0
          ? DINO_RUN_A
          : DINO_RUN_B;
    drawSprite(ctx, sprite, DINO_X, dinoY, PX, cream, state === 'gameover' ? rust : bg);

    const scoreStr = String(Math.min(99999, Math.floor(score))).padStart(5, '0');
    const hiStr = String(Math.min(99999, Math.floor(best))).padStart(5, '0');
    ctx.font = '10px "DotGothic16", monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = muted;
    ctx.fillText(`HI ${hiStr}`, W - 56, 16);
    ctx.fillStyle = cream;
    ctx.fillText(scoreStr, W - 10, 16);

    if (state === 'idle') {
      ctx.textAlign = 'center';
      ctx.fillStyle = amber;
      ctx.fillText('PRESS JUMP TO RUN', W / 2, 66);
    } else if (state === 'gameover') {
      ctx.fillStyle = bg;
      ctx.fillRect(W / 2 - 74, 42, 148, 34);
      ctx.strokeStyle = rust;
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 74, 42, 148, 34);
      ctx.textAlign = 'center';
      ctx.fillStyle = cream;
      ctx.fillText('NO SIGNAL · GAME OVER', W / 2, 57);
      ctx.fillStyle = amber;
      ctx.fillText('TAP TO RETRY', W / 2, 70);
    }
    ctx.textAlign = 'left';
  };

  const stopLoop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const loop = (now: number) => {
    rafId = 0;
    if (state !== 'running') return;

    const dt = Math.min((now - lastNow) / 1000, 0.05);
    lastNow = now;
    animTime += dt;

    speed = Math.min(360, 180 + score * 0.16);
    score += dt * 13;
    const intScore = Math.floor(score);
    if (intScore > best) {
      best = intScore;
    }

    groundOffset += speed * dt;
    for (const cl of clouds) {
      cl.x -= speed * cl.speedMul * dt;
      if (cl.x + cl.w < 0) cl.x = W + 20;
    }

    dinoVy += 1180 * dt;
    dinoY += dinoVy * dt;
    if (dinoY >= BASE_Y) {
      dinoY = BASE_Y;
      dinoVy = 0;
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnObstacle();
      const minGap = Math.max(0.68, 1.35 - score * 0.0012);
      spawnTimer = minGap + Math.random() * 0.65;
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
      const obs = obstacles[i];
      obs.x -= speed * dt;
      if (obs.x + obs.w < -20) {
        obstacles.splice(i, 1);
        continue;
      }

      const dx1 = DINO_X + 5;
      const dy1 = dinoY + 4;
      const dx2 = DINO_X + DINO_W - 5;
      const dy2 = dinoY + DINO_H - 3;
      const ox1 = obs.x + 2;
      const oy1 = obs.y + 2;
      const ox2 = obs.x + obs.w - 2;
      const oy2 = obs.y + obs.h - 2;

      if (dx1 < ox2 && dx2 > ox1 && dy1 < oy2 && dy2 > oy1) {
        state = 'gameover';
        persistBest();
        break;
      }
    }

    syncHud();
    renderFrame();

    if (state === 'running') {
      rafId = requestAnimationFrame(loop);
    }
  };

  const startLoop = () => {
    if (!rafId && state === 'running') {
      lastNow = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  };

  const resetAndStart = () => {
    state = 'running';
    dinoY = BASE_Y;
    dinoVy = -370;
    speed = 180;
    score = 0;
    spawnTimer = 0.9;
    obstacles.length = 0;
    syncHud();
    startLoop();
  };

  const triggerJump = () => {
    playClickSound();
    if (state === 'idle' || state === 'gameover') {
      resetAndStart();
      return;
    }
    if (dinoY >= BASE_Y - 1) {
      dinoVy = -370;
    }
  };

  const onPointerTap = (e: PointerEvent) => {
    e.preventDefault();
    triggerJump();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!document.documentElement.classList.contains('is-mobile-gate')) return;
    if (e.code === 'Space' || e.key === 'ArrowUp') {
      e.preventDefault();
      triggerJump();
    }
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      persistBest();
      stopLoop();
    } else if (state === 'running') {
      startLoop();
    }
  };

  canvas.addEventListener('pointerdown', onPointerTap);
  jumpBtn?.addEventListener('pointerdown', onPointerTap);
  window.addEventListener('keydown', onKeyDown);
  document.addEventListener('visibilitychange', onVisibilityChange);

  const themeObserver = new MutationObserver(() => {
    palette = readPalette();
    renderFrame();
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  window.addEventListener('pagehide', (e: PageTransitionEvent) => {
    persistBest();
    if (e.persisted) return;
    stopLoop();
    canvas.removeEventListener('pointerdown', onPointerTap);
    jumpBtn?.removeEventListener('pointerdown', onPointerTap);
    window.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    themeObserver.disconnect();
  });

  renderFrame();
}
