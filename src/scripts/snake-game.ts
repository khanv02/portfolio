import { safeStorageGet, safeStorageSet } from './storage';

/**
 * 320x200 pixelated CRT Snake engine for /snake.
 */
export function initSnakeGame(): void {
  if (document.documentElement.classList.contains('is-mobile-gate')) return;
  const canvas = document.getElementById('snake-canvas') as HTMLCanvasElement | null;
  const ctx = canvas?.getContext('2d');
  const overlay = document.querySelector<HTMLElement>('[data-snake-overlay]');
  const statusEl = document.querySelector<HTMLElement>('[data-snake-status]');
  const startBtn = document.querySelector<HTMLButtonElement>('[data-snake-start]');

  if (!canvas || !ctx) return;

  const cols = 32;
  const rows = 20;
  const tile = 10;

  let snake = [
    { x: 12, y: 10 },
    { x: 11, y: 10 },
    { x: 10, y: 10 },
  ];
  let dir = { x: 1, y: 0 };
  let nextDir = { x: 1, y: 0 };
  let food = { x: 22, y: 10 };
  let score = 0;
  let best = Number(safeStorageGet('crt-snake-best') || '0');
  let timer: number | undefined;
  let running = false;
  let paused = false;
  let tickMs = 95;

  const getColor = (name: string, fallback: string) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

  const updateStatus = (prefix?: string) => {
    if (!statusEl) return;
    statusEl.textContent = prefix
      ? `${prefix} · SCORE: ${score} · BEST: ${best}`
      : `SCORE: ${score} · BEST: ${best}`;
  };
  updateStatus();

  const spawnFood = () => {
    let pos = { x: 0, y: 0 };
    do {
      pos = {
        x: Math.floor(Math.random() * cols),
        y: 2 + Math.floor(Math.random() * (rows - 2)),
      };
    } while (snake.some((s) => s.x === pos.x && s.y === pos.y));
    food = pos;
  };

  const draw = () => {
    const bg = getColor('--bg', '#18130c');
    const amber = getColor('--amber', '#e29b45');
    const rust = getColor('--rust', '#d85a22');
    const cream = getColor('--cream', '#efe1c2');
    const gridColor = getColor('--grid', 'rgba(226, 155, 69, 0.14)');

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 0.5;
    for (let x = 0; x <= cols; x++) {
      ctx.beginPath();
      ctx.moveTo(x * tile, 20);
      ctx.lineTo(x * tile, canvas.height);
      ctx.stroke();
    }
    for (let y = 2; y <= rows; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * tile);
      ctx.lineTo(canvas.width, y * tile);
      ctx.stroke();
    }

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, 20);
    ctx.fillStyle = amber;
    ctx.fillRect(0, 19, canvas.width, 1);
    ctx.font = '10px "DotGothic16", monospace';
    ctx.fillStyle = cream;
    ctx.fillText(`SCORE ${String(score).padStart(4, '0')}`, 8, 13);
    ctx.fillStyle = rust;
    ctx.fillText(`BEST ${String(best).padStart(4, '0')}`, 248, 13);

    ctx.fillStyle = rust;
    ctx.fillRect(food.x * tile + 1, food.y * tile + 1, tile - 2, tile - 2);
    ctx.fillStyle = cream;
    ctx.fillRect(food.x * tile + 4, food.y * tile + 4, 2, 2);

    snake.forEach((seg, idx) => {
      ctx.fillStyle = idx === 0 ? cream : amber;
      ctx.fillRect(seg.x * tile + 1, seg.y * tile + 1, tile - 2, tile - 2);
    });
  };

  const stopGame = (msg: string) => {
    running = false;
    paused = false;
    if (timer) window.clearInterval(timer);
    updateStatus(msg);
    overlay?.classList.remove('hidden');
  };

  const step = () => {
    if (paused) return;
    dir = nextDir;
    const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

    if (
      head.x < 0 ||
      head.x >= cols ||
      head.y < 2 ||
      head.y >= rows ||
      snake.some((s) => s.x === head.x && s.y === head.y)
    ) {
      stopGame('GAME OVER');
      return;
    }

    snake.unshift(head);
    if (head.x === food.x && head.y === food.y) {
      score += 10;
      if (score > best) {
        best = score;
        safeStorageSet('crt-snake-best', String(best));
      }
      if (snake.length >= cols * (rows - 2)) {
        draw();
        stopGame('YOU WIN');
        return;
      }
      spawnFood();
    } else {
      snake.pop();
    }
    draw();
  };

  const startGame = () => {
    snake = [
      { x: 12, y: 10 },
      { x: 11, y: 10 },
      { x: 10, y: 10 },
    ];
    dir = { x: 1, y: 0 };
    nextDir = { x: 1, y: 0 };
    score = 0;
    tickMs = 95;
    paused = false;
    spawnFood();
    draw();
    overlay?.classList.add('hidden');
    if (timer) window.clearInterval(timer);
    running = true;
    timer = window.setInterval(step, tickMs);
  };

  const togglePause = () => {
    if (!running) return;
    paused = !paused;
    if (paused) {
      updateStatus('PAUSED');
      overlay?.classList.remove('hidden');
    } else {
      overlay?.classList.add('hidden');
    }
  };

  const toggleBoost = () => {
    if (!running) return;
    tickMs = tickMs === 95 ? 55 : 95;
    if (timer) window.clearInterval(timer);
    timer = window.setInterval(step, tickMs);
  };

  const setDirection = (name: string) => {
    if (name === 'up' && dir.y !== 1) nextDir = { x: 0, y: -1 };
    else if (name === 'down' && dir.y !== -1) nextDir = { x: 0, y: 1 };
    else if (name === 'left' && dir.x !== 1) nextDir = { x: -1, y: 0 };
    else if (name === 'right' && dir.x !== -1) nextDir = { x: 1, y: 0 };
  };

  startBtn?.addEventListener('click', startGame);

  document.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!running) startGame();
      setDirection(btn.dataset.dir || '');
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-ctrl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ctrl = btn.dataset.ctrl;
      if (ctrl === 'enter') {
        if (!running) startGame();
        else if (paused) togglePause();
      } else if (ctrl === 'pause') togglePause();
      else if (ctrl === 'boost') toggleBoost();
      else if (ctrl === 'reset') startGame();
    });
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (document.querySelector('dialog[open]')) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const k = e.key.toLowerCase();
    if (k === 'enter' && (!running || paused)) {
      e.preventDefault();
      if (!running) startGame();
      else togglePause();
      return;
    }
    if (k === ' ') {
      e.preventDefault();
      togglePause();
      return;
    }
    if (k === 'shift') {
      toggleBoost();
      return;
    }
    if (k === 'r') {
      startGame();
      return;
    }
    const map: Record<string, string> = {
      arrowup: 'up',
      w: 'up',
      arrowdown: 'down',
      s: 'down',
      arrowleft: 'left',
      a: 'left',
      arrowright: 'right',
      d: 'right',
    };
    if (map[k]) {
      e.preventDefault();
      if (!running) startGame();
      setDirection(map[k]);
    }
  };

  window.addEventListener('keydown', onKeyDown);

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden' && running && !paused) {
      togglePause();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  const themeObserver = new MutationObserver(draw);
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  window.addEventListener('pagehide', (e: PageTransitionEvent) => {
    if (e.persisted) return;
    if (timer) window.clearInterval(timer);
    themeObserver.disconnect();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('keydown', onKeyDown);
  });

  draw();
}
