import gsap from 'gsap';
import { trackBranchNavigation } from '../lib/analytics';
import { playClickSound } from './os-sound';

interface YearDotTarget {
  x: number;
  y: number;
  tone: 0 | 1 | 2;
}

interface YearParticle {
  x: number;
  y: number;
  tx: number;
  ty: number;
  vx: number;
  vy: number;
  tone: 0 | 1 | 2;
  seed: number;
  alpha: number;
  active: boolean;
}

interface YearParticleController {
  setYear: (text: string, dir?: number) => void;
  setPointer: (clientX: number | null, clientY: number | null) => void;
  syncColors: () => void;
  dispose: () => void;
}

function sampleYearDots(canvas: HTMLCanvasElement, text: string): YearDotTarget[] {
  const cols = 68;
  const rows = 26;
  const off = document.createElement('canvas');
  off.width = cols;
  off.height = rows;
  const octx = off.getContext('2d');
  if (!octx) return [];

  octx.clearRect(0, 0, cols, rows);
  octx.fillStyle = '#ffffff';
  octx.font = 'bold 20px "DotGothic16", monospace';
  octx.textAlign = 'center';
  octx.textBaseline = 'middle';
  octx.fillText(text, cols / 2, rows / 2);

  const data = octx.getImageData(0, 0, cols, rows).data;
  const cellX = canvas.width / cols;
  const cellY = canvas.height / rows;
  const dots: YearDotTarget[] = [];

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const alpha = data[(y * cols + x) * 4 + 3];
      if (alpha < 90) continue;
      const tone: 0 | 1 | 2 = (x + y) % 5 === 0 ? 2 : (x + y) % 3 === 0 ? 1 : 0;
      dots.push({
        x: Math.floor(x * cellX),
        y: Math.floor(y * cellY),
        tone,
      });
    }
  }
  return dots;
}

function createYearParticleField(
  canvas: HTMLCanvasElement,
  reduced: boolean
): YearParticleController {
  const ctx = canvas.getContext('2d');
  let palette: [string, string, string] = ['#d85a22', '#e29b45', '#efe1c2'];

  const syncColors = () => {
    const styles = getComputedStyle(document.documentElement);
    palette = [
      styles.getPropertyValue('--rust').trim() || '#d85a22',
      styles.getPropertyValue('--amber').trim() || '#e29b45',
      styles.getPropertyValue('--cream').trim() || '#efe1c2',
    ];
    if (reduced && ctx && currentText) {
      drawStatic(sampleYearDots(canvas, currentText));
    }
  };

  let currentText = '';
  const drawStatic = (dots: YearDotTarget[]) => {
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const d of dots) {
      ctx.fillStyle = palette[d.tone];
      ctx.fillRect(d.x, d.y, 5, 3);
    }
  };

  syncColors();

  if (reduced || !ctx) {
    return {
      setYear: (text: string) => {
        currentText = text;
        drawStatic(sampleYearDots(canvas, text));
      },
      setPointer: () => {},
      syncColors,
      dispose: () => {},
    };
  }

  const particles: YearParticle[] = [];
  let pointerX: number | null = null;
  let pointerY: number | null = null;
  let rafId = 0;
  let t = 0;

  const setPointer = (clientX: number | null, clientY: number | null) => {
    if (clientX === null || clientY === null) {
      pointerX = null;
      pointerY = null;
      return;
    }
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointerX = ((clientX - rect.left) / rect.width) * canvas.width;
    pointerY = ((clientY - rect.top) / rect.height) * canvas.height;
  };

  const setYear = (text: string, dir = 1) => {
    const changed = text !== currentText;
    currentText = text;
    const targets = sampleYearDots(canvas, text);

    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      if (i < particles.length) {
        const p = particles[i];
        p.tx = target.x;
        p.ty = target.y;
        p.tone = target.tone;
        p.active = true;
        if (changed) {
          p.vx += (Math.random() - 0.5) * 9 + dir * (2.5 + Math.random() * 4.5);
          p.vy += (Math.random() - 0.5) * 8;
        } else if (dir !== 0) {
          p.vx += dir * (1.8 + Math.random() * 2.2);
          p.vy += (Math.random() - 0.5) * 2.2;
        }
      } else {
        particles.push({
          x: target.x + (Math.random() - 0.5) * 46,
          y: target.y + (Math.random() - 0.5) * 46,
          tx: target.x,
          ty: target.y,
          vx: (Math.random() - 0.5) * 4,
          vy: (Math.random() - 0.5) * 4,
          tone: target.tone,
          seed: Math.random() * Math.PI * 2,
          alpha: 0,
          active: true,
        });
      }
    }

    for (let i = targets.length; i < particles.length; i++) {
      const p = particles[i];
      p.active = false;
      if (changed) {
        p.vx += (Math.random() - 0.5) * 5 + dir * 2;
        p.vy += (Math.random() - 0.5) * 5;
      }
    }
  };

  const renderLoop = () => {
    rafId = requestAnimationFrame(renderLoop);
    t += 0.016;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const hasPointer = pointerX !== null && pointerY !== null;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.active) {
        const jx = p.tx + Math.cos(t * 2.4 + p.seed) * 0.9;
        const jy = p.ty + Math.sin(t * 2.8 + p.seed) * 0.9;
        p.vx = (p.vx + (jx - p.x) * 0.14) * 0.78;
        p.vy = (p.vy + (jy - p.y) * 0.14) * 0.78;
        p.alpha += (1 - p.alpha) * 0.16;
      } else {
        p.vx *= 0.92;
        p.vy *= 0.92;
        p.alpha *= 0.86;
      }

      if (hasPointer && p.active) {
        const dx = p.x - (pointerX as number);
        const dy = p.y - (pointerY as number);
        const dist = Math.hypot(dx, dy);
        if (dist < 68 && dist > 0.01) {
          const push = (1 - dist / 68) * 3.8;
          p.vx += (dx / dist) * push;
          p.vy += (dy / dist) * push;
        }
      }

      p.x += p.vx;
      p.y += p.vy;

      if (p.alpha < 0.03) continue;
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = palette[p.tone];
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 5, 3);
    }

    ctx.globalAlpha = 1;
  };
  renderLoop();

  return {
    setYear,
    setPointer,
    syncColors,
    dispose: () => cancelAnimationFrame(rafId),
  };
}

const HEX_CHARS = '0123456789abcdef';

/**
 * Interactive git-branch timeline controller for /experience.
 * Supports node clicks, arrow keys, wheel scrubbing, and click-and-drag hold with directional snap.
 */
export function initExperienceTimeline(): void {
  if (document.documentElement.classList.contains('is-mobile-gate')) return;
  const trackEl = document.querySelector<HTMLElement>('[data-pq-track]');
  const row = document.querySelector<HTMLElement>('[data-pq-row]');
  const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-pq-card]'));
  const nodes = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-pq-node]'));
  const headmark = document.querySelector<HTMLElement>('[data-pq-headmark]');
  const cmdWrap = document.querySelector<HTMLElement>('[data-pq-cmd]');
  const cmdText = document.querySelector<HTMLElement>('[data-pq-cmd-text]');
  const yearCanvas = document.querySelector<HTMLCanvasElement>('[data-pq-year-canvas]');
  const branchPaths = document.querySelectorAll<SVGPathElement>('[data-branch-path]');
  const branchLabels = document.querySelectorAll<HTMLElement>('[data-branch-label]');

  if (!trackEl || !row || !cards.length) return;

  const wheelRoot = trackEl.closest('section') || trackEl;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const yearField = yearCanvas ? createYearParticleField(yearCanvas, reduced) : null;
  let activeIndex = 0;
  let currentYear = cards[0]?.dataset.date || '2024';
  let currentX = 0;
  let wheelSnapTimer: number | undefined;
  let scrambleTimer: number | undefined;
  let suppressClick = false;
  let wheelActive = false;
  let wheelStartIndex = 0;
  let wheelAccum = 0;
  let dragging = false;
  // currentX must always mirror the row's real transform, not a tween destination,
  // otherwise wheel/drag interrupts compute nearest-index from a phantom position.
  const readRowX = (): number => Number(gsap.getProperty(row, 'x')) || 0;

  const getCardCenterX = (idx: number): number => {
    const card = cards[idx];
    if (!card) return 0;
    const containerWidth = trackEl.clientWidth || window.innerWidth;
    return containerWidth / 2 - (card.offsetLeft + card.offsetWidth / 2);
  };

  const clampTrackX = (x: number): number => {
    const maxX = getCardCenterX(0);
    const minX = getCardCenterX(cards.length - 1);
    return Math.max(minX, Math.min(maxX, x));
  };

  const findNearestIndex = (x: number): number => {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < cards.length; i++) {
      const dist = Math.abs(getCardCenterX(i) - x);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    return bestIdx;
  };

  const updateCmdWithScramble = (branch: string, hash: string, isTip: boolean, scramble: boolean) => {
    if (!cmdText || !cmdWrap) return;
    if (scrambleTimer) window.clearInterval(scrambleTimer);

    const buildLine = (h: string) =>
      isTip ? `git checkout ${branch} && git show ${h}` : `git checkout ${h} --detach && git show ${h}`;

    cmdWrap.classList.remove('pq-swap');
    void cmdWrap.offsetWidth;
    cmdWrap.classList.add('pq-swap');

    if (!scramble || reduced || !hash) {
      cmdText.textContent = buildLine(hash);
      return;
    }

    let frame = 0;
    scrambleTimer = window.setInterval(() => {
      frame++;
      if (frame >= 5) {
        window.clearInterval(scrambleTimer);
        cmdText.textContent = buildLine(hash);
        return;
      }
      const fake = Array.from(hash)
        .map((ch, idx) => (idx < frame ? ch : HEX_CHARS[Math.floor(Math.random() * 16)]))
        .join('');
      cmdText.textContent = buildLine(fake);
    }, 36);
  };

  const syncCommitUI = (safeIdx: number, animated: boolean) => {
    const prevIdx = activeIndex;
    activeIndex = safeIdx;

    const card = cards[safeIdx];
    const node = nodes[safeIdx];
    if (!card || !node) return;

    const hash = card.dataset.hash || '';
    const branch = card.dataset.branch || 'main';
    const isTip = card.dataset.tip === 'true';
    const dateLabel = card.dataset.date || '';
    currentYear = dateLabel;

    if (hash) {
      history.replaceState(null, '', `#${hash}`);
    }

    updateCmdWithScramble(branch, hash, isTip, animated);

    const dir = safeIdx === prevIdx ? 0 : safeIdx > prevIdx ? 1 : -1;
    yearField?.setYear(dateLabel, animated ? dir : 0);

    branchPaths.forEach((p) => {
      p.setAttribute('stroke-width', p.dataset.branchPath === branch ? '4.5' : '2');
    });
    branchLabels.forEach((lbl) => {
      const isMatch = lbl.dataset.branchLabel === branch;
      lbl.classList.toggle('text-[var(--cream)]', isMatch);
      lbl.classList.toggle('text-[var(--muted)]', !isMatch);
    });

    if (headmark) {
      headmark.style.left = `${node.dataset.nodeX}%`;
      headmark.style.top = `${node.dataset.nodeY}%`;
    }
    nodes.forEach((n, idx) => {
      n.classList.toggle('border-[var(--cream)]', idx === safeIdx);
    });

    cards.forEach((c, idx) => {
      c.classList.toggle('opacity-100', idx === safeIdx);
      c.classList.toggle('opacity-25', idx !== safeIdx);
    });
  };

  const selectCommit = (index: number, track = false) => {
    if (wheelSnapTimer) {
      window.clearTimeout(wheelSnapTimer);
      wheelSnapTimer = undefined;
    }

    const safeIdx = Math.max(0, Math.min(cards.length - 1, index));
    if (track) playClickSound();

    syncCommitUI(safeIdx, track);

    const card = cards[safeIdx];
    const hash = card?.dataset.hash || '';
    const branch = card?.dataset.branch || 'main';

    const targetX = getCardCenterX(safeIdx);

    if (reduced) {
      gsap.set(row, { x: targetX });
      currentX = targetX;
    } else {
      gsap.to(row, {
        x: targetX,
        duration: 0.45,
        ease: 'power3.out',
        overwrite: 'auto',
      });
    }

    if (track) {
      trackBranchNavigation({
        branch_name: branch,
        commit_hash: hash,
        project_id: hash,
        source: 'commit_node',
      });
    }
  };

  // Wheel horizontal scrub + directional snap so small wheel notches still advance cleanly
  const onWheel = (e: WheelEvent) => {
    if (dragging) return;
    if (document.querySelector('dialog[open]')) return;
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (!delta) return;
    e.preventDefault();

    if (!wheelActive) {
      wheelActive = true;
      wheelStartIndex = activeIndex;
      wheelAccum = 0;
    }
    wheelAccum += delta;

    gsap.killTweensOf(row);
    currentX = clampTrackX(readRowX() - delta);
    gsap.set(row, { x: currentX });

    const liveNearest = findNearestIndex(currentX);
    if (liveNearest !== activeIndex) {
      syncCommitUI(liveNearest, false);
    }

    if (wheelSnapTimer) window.clearTimeout(wheelSnapTimer);
    wheelSnapTimer = window.setTimeout(() => {
      let targetIdx = findNearestIndex(currentX);
      if (targetIdx === wheelStartIndex && Math.abs(wheelAccum) >= 45) {
        targetIdx = Math.max(
          0,
          Math.min(cards.length - 1, wheelStartIndex + Math.sign(wheelAccum))
        );
      }
      wheelActive = false;
      wheelAccum = 0;
      selectCommit(targetIdx, targetIdx !== wheelStartIndex);
    }, 150);
  };
  wheelRoot.addEventListener('wheel', onWheel, { passive: false });

  // Click-and-drag hold scrub + directional snap on release
  let dragStartClientX = 0;
  let dragStartRowX = 0;
  let dragStartIndex = 0;
  let lastDragDx = 0;

  trackEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest('a, button')) return;
    if (wheelSnapTimer) {
      window.clearTimeout(wheelSnapTimer);
      wheelSnapTimer = undefined;
    }
    wheelActive = false;
    wheelAccum = 0;
    gsap.killTweensOf(row);
    dragging = true;
    suppressClick = false;
    dragStartClientX = e.clientX;
    dragStartRowX = readRowX();
    currentX = dragStartRowX;
    dragStartIndex = activeIndex;
    lastDragDx = 0;
    document.body.classList.add('os-cursor-grabbing');
  });

  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - dragStartClientX;
    lastDragDx = dx;
    if (Math.abs(dx) > 6) suppressClick = true;
    currentX = clampTrackX(dragStartRowX + dx);
    gsap.set(row, { x: currentX });

    const liveNearest = findNearestIndex(currentX);
    if (liveNearest !== activeIndex) {
      syncCommitUI(liveNearest, false);
    }
  };

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    document.body.classList.remove('os-cursor-grabbing');
    if (suppressClick) {
      let nearest = findNearestIndex(currentX);
      if (nearest === dragStartIndex && Math.abs(lastDragDx) >= 60) {
        nearest = Math.max(
          0,
          Math.min(cards.length - 1, dragStartIndex - Math.sign(lastDragDx))
        );
      }
      selectCommit(nearest, nearest !== dragStartIndex);
      window.setTimeout(() => {
        suppressClick = false;
      }, 0);
    } else if (Math.abs(readRowX() - getCardCenterX(activeIndex)) > 1) {
      // Pointerdown killed an in-flight tween / grab without moving: snap back
      // so the visual position matches activeIndex instead of freezing mid-way.
      selectCommit(activeIndex, false);
    }
  };

  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  nodes.forEach((btn, idx) => {
    btn.addEventListener('click', () => selectCommit(idx, true));
  });

  cards.forEach((card, idx) => {
    card.addEventListener('click', (e) => {
      if (suppressClick) return;
      if ((e.target as HTMLElement | null)?.closest('a, button')) return;
      selectCommit(idx, true);
    });
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (document.querySelector('dialog[open]')) return;
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      selectCommit(activeIndex + 1, true);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      selectCommit(activeIndex - 1, true);
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const themeObserver = new MutationObserver(() => {
    yearField?.syncColors();
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  const onTrackPointerMove = (e: PointerEvent) => {
    yearField?.setPointer(e.clientX, e.clientY);
  };
  const onTrackPointerLeave = () => {
    yearField?.setPointer(null, null);
  };
  trackEl.addEventListener('pointermove', onTrackPointerMove, { passive: true });
  trackEl.addEventListener('pointerleave', onTrackPointerLeave);

  const initialHash = window.location.hash.replace('#', '');
  const hashIdx = cards.findIndex((c) => c.dataset.hash === initialHash);
  selectCommit(hashIdx >= 0 ? hashIdx : 0, false);

  document.fonts?.ready.then(() => {
    yearField?.setYear(currentYear, 0);
  });

  const onResize = () => selectCommit(activeIndex, false);
  window.addEventListener('resize', onResize);

  window.addEventListener('pagehide', (e: PageTransitionEvent) => {
    document.body.classList.remove('os-cursor-grabbing');
    if (e.persisted) return;
    themeObserver.disconnect();
    yearField?.dispose();
    trackEl.removeEventListener('pointermove', onTrackPointerMove);
    trackEl.removeEventListener('pointerleave', onTrackPointerLeave);
    wheelRoot.removeEventListener('wheel', onWheel);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', endDrag);
    window.removeEventListener('pointercancel', endDrag);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', onResize);
    if (wheelSnapTimer) window.clearTimeout(wheelSnapTimer);
    if (scrambleTimer) window.clearInterval(scrambleTimer);
  });
}
