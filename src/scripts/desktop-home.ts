import gsap from 'gsap';
import { trackBranchNavigation } from '../lib/analytics';
import { animateDialogOpen, triggerMicroGlitch } from './crt-fx';
import { renderCrtSlot } from './crt-image';
import { playClickSound } from './os-sound';
import { initDesktopScene } from './three/desktop-core';

function runTypeReveal(): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const targets = document.querySelectorAll<HTMLElement>('[data-type-reveal]');
  targets.forEach((el, idx) => {
    const fullText = (el.textContent || '').trim();
    if (!fullText) return;
    el.textContent = '';
    let i = 0;
    const delay = idx * 45;
    window.setTimeout(() => {
      const tick = window.setInterval(() => {
        i++;
        if (i <= fullText.length) {
          const done = fullText.slice(0, i - 1);
          const hot = fullText[i - 1] || '';
          const hotSpan = document.createElement('span');
          hotSpan.className = 'rv-hot';
          hotSpan.textContent = hot;
          el.replaceChildren(document.createTextNode(done), hotSpan);
        } else {
          el.textContent = fullText;
          window.clearInterval(tick);
        }
      }, 28);
    }, delay);
  });
}

/**
 * Initializes the Home (/) desktop 3D centerpiece, orbiting SVG route satellites,
 * boot-complete ignition + typewriter reveal, and 4 corner navigation spaces.
 */
export function initDesktopHome(): void {
  if (document.documentElement.classList.contains('is-mobile-gate')) return;
  const stage = document.getElementById('desktop-stage');
  const canvas = document.querySelector<HTMLCanvasElement>('#desktop-canvas');
  const controller = canvas ? initDesktopScene(canvas) : undefined;
  const masthead = stage?.querySelector<HTMLElement>(':scope > header') ?? null;
  const cornerNav = stage?.querySelector<HTMLElement>(':scope > nav') ?? null;
  const orbitBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-orbit-emblem]'));
  const emblemHint = document.querySelector<HTMLElement>('[data-emblem-hint]');

  const avatarCanvas = document.getElementById('desktop-avatar-canvas') as HTMLCanvasElement | null;
  const avatarSrc = avatarCanvas?.dataset.avatarSrc?.trim();

  let themeObserver: MutationObserver | undefined;
  if (avatarCanvas && avatarSrc) {
    const renderAvatar = () => {
      renderCrtSlot(avatarCanvas, {
        label: 'AVATAR',
        hint: 'public/images/avatar.png',
        imageSrc: avatarSrc,
      });
    };
    renderAvatar();
    themeObserver = new MutationObserver(renderAvatar);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
  }

  window.addEventListener('os:boot-complete', () => {
    stage?.classList.add('is-igniting');
    runTypeReveal();
  });

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let routeLeaving = false;
  let pendingNavTimer: number | undefined;
  let hoveredCornerSpace: string | null = null;
  let pinnedSpace: string | null = null;
  let hoveredOrbitButton = false;

  const getActiveFocus = () => hoveredCornerSpace || pinnedSpace;

  // Organic floating & gentle rotation state for the 4 SVG route emblems
  interface OrbitState {
    btn: HTMLButtonElement;
    id: string;
    focusBlend: number;
    floatX: number;
    floatY: number;
    vx: number;
    vy: number;
    floatRot: number;
    opacity: number;
    time: number;
    fx1: number;
    fx2: number;
    fy1: number;
    fy2: number;
    phaseX: number;
    phaseY: number;
    rotFreq: number;
    rotPhase: number;
    rotAmp: number;
  }

  const initAngles = [-Math.PI * 0.72, -Math.PI * 0.22, Math.PI * 0.78, Math.PI * 0.28];
  const orbitStates: OrbitState[] = orbitBtns.map((btn, idx) => {
    const startAngle = (initAngles[idx] ?? idx * 1.57) + (Math.random() - 0.5) * 0.28;
    const startR = 190 + Math.random() * 45;
    return {
      btn,
      id: btn.dataset.orbitEmblem || '',
      focusBlend: 0,
      floatX: Math.cos(startAngle) * startR,
      floatY: Math.sin(startAngle) * startR * 0.74,
      vx: 0,
      vy: 0,
      floatRot: (Math.random() - 0.5) * 28,
      opacity: 1,
      time: idx * 19.7 + Math.random() * 8,
      fx1: 0.29 + idx * 0.067,
      fx2: 0.67 + idx * 0.091,
      fy1: 0.25 + idx * 0.083,
      fy2: 0.59 - idx * 0.047,
      phaseX: idx * 2.1 + Math.random() * 1.4,
      phaseY: idx * 3.4 + Math.random() * 1.4,
      rotFreq: 0.34 + idx * 0.085,
      rotPhase: idx * 1.9 + Math.random() * 2,
      rotAmp: 17 + (idx % 2) * 6,
    };
  });

  const syncMastheadAndCore = () => {
    const active = getActiveFocus();
    controller?.setActiveSpace(active);
    emblemHint?.classList.toggle('hidden', !pinnedSpace || Boolean(hoveredCornerSpace));

    for (const s of orbitStates) {
      const isFocused = active === s.id;
      gsap.killTweensOf(s, 'focusBlend');
      if (reduced) {
        s.focusBlend = isFocused ? 1 : 0;
      } else {
        gsap.to(s, {
          focusBlend: isFocused ? 1 : 0,
          duration: isFocused ? 0.62 : 0.46,
          ease: isFocused ? 'power3.out' : 'power3.inOut',
          overwrite: true,
        });
      }
    }

    if (!masthead) return;
    gsap.killTweensOf(masthead);
    if (reduced) {
      gsap.set(masthead, { opacity: active ? 0 : 1 });
      return;
    }
    gsap.to(masthead, {
      opacity: active ? 0 : 1,
      scale: active ? 0.94 : 1,
      duration: 0.22,
      ease: 'power2.out',
    });
  };

  let orbitRaf = 0;
  let lastFrameTime = performance.now();

  const updateOrbit = (now: number) => {
    orbitRaf = requestAnimationFrame(updateOrbit);
    const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
    lastFrameTime = now;

    const active = getActiveFocus();
    const speedMul = reduced || routeLeaving ? 0 : hoveredOrbitButton ? 0.12 : active ? 0.35 : 1;

    const stageW = stage?.clientWidth || window.innerWidth;
    const stageH = stage?.clientHeight || window.innerHeight;
    const maxX = Math.min(300, stageW * 0.31);
    const maxY = Math.min(205, stageH * 0.29);
    const minCenterR = Math.max(155, Math.min(stageW, stageH) * 0.25);
    const minSep = 115;

    for (let i = 0; i < orbitStates.length; i++) {
      const s = orbitStates[i];
      if (!reduced && speedMul > 0) {
        s.time += dt * speedMul;

        // Multi-frequency organic wander target (non-circular)
        const tx =
          Math.sin(s.time * s.fx1 + s.phaseX) * maxX * 0.62 +
          Math.cos(s.time * s.fx2 - s.phaseY) * maxX * 0.38;
        const ty =
          Math.cos(s.time * s.fy1 + s.phaseY) * maxY * 0.60 +
          Math.sin(s.time * s.fy2 + s.phaseX) * maxY * 0.40;

        let ax = (tx - s.floatX) * 2.1;
        let ay = (ty - s.floatY) * 2.1;

        // Keep-out repulsion from center globe
        const distCenter = Math.hypot(s.floatX, s.floatY) || 1;
        if (distCenter < minCenterR) {
          const push = ((minCenterR - distCenter) / minCenterR) * 620;
          ax += (s.floatX / distCenter) * push;
          ay += (s.floatY / distCenter) * push;
        }

        // Pairwise separation from sibling emblems
        for (let j = 0; j < orbitStates.length; j++) {
          if (i === j) continue;
          const other = orbitStates[j];
          const dx = s.floatX - other.floatX;
          const dy = s.floatY - other.floatY;
          const d = Math.hypot(dx, dy) || 1;
          if (d < minSep) {
            const sepForce = ((minSep - d) / minSep) * 480;
            ax += (dx / d) * sepForce;
            ay += (dy / d) * sepForce;
          }
        }

        const stepDt = dt * speedMul;
        s.vx = (s.vx + ax * stepDt) * Math.exp(-3.2 * stepDt);
        s.vy = (s.vy + ay * stepDt) * Math.exp(-3.2 * stepDt);
        s.floatX = Math.max(-maxX, Math.min(maxX, s.floatX + s.vx * stepDt));
        s.floatY = Math.max(-maxY, Math.min(maxY, s.floatY + s.vy * stepDt));

        // Organic non-linear gentle rotation sway
        const targetRot =
          Math.sin(s.time * s.rotFreq + s.rotPhase) * s.rotAmp +
          Math.cos(s.time * s.rotFreq * 0.47 - s.rotPhase) * (s.rotAmp * 0.45);
        s.floatRot += (targetRot - s.floatRot) * Math.min(1, dt * 3.5);
      }

      const b = s.focusBlend;
      const isFocused = active === s.id;
      const targetOpacity = routeLeaving ? 0 : isFocused ? 0.98 : active ? 0.14 : 1;
      s.opacity += (targetOpacity - s.opacity) * (reduced ? 1 : 0.14);

      const x = s.floatX * (1 - b);
      const y = s.floatY * (1 - b);
      const rot = s.floatRot * (1 - b);
      const scale = 0.22 + (1 - 0.22) * b;
      const glowAlpha = Math.round(68 - 34 * b);
      const glowRadius = (14 - 5 * b).toFixed(1);
      const bright = (1.16 - 0.14 * b).toFixed(2);

      s.btn.style.transform = `translate3d(calc(-50% + ${x.toFixed(1)}px), calc(-50% + ${y.toFixed(1)}px), 0) rotate(${rot.toFixed(1)}deg) scale(${scale.toFixed(4)})`;
      s.btn.style.opacity = s.opacity.toFixed(3);
      s.btn.style.filter = `drop-shadow(0 0 ${glowRadius}px color-mix(in srgb, var(--amber) ${glowAlpha}%, transparent)) brightness(${bright})`;
      s.btn.style.zIndex = b > 0.15 || isFocused ? '2' : '1';
    }
  };
  orbitRaf = requestAnimationFrame(updateOrbit);

  const openContactModal = () => {
    const modal = document.querySelector<HTMLDialogElement>('[data-contact-modal]');
    if (!modal || modal.open) return;
    modal.showModal();
    animateDialogOpen(modal);
  };

  const leaveDesktopTo = (href: string, spaceId?: string | null) => {
    if (routeLeaving) return;
    playClickSound();
    triggerMicroGlitch(stage);

    if (reduced) {
      window.location.href = href;
      return;
    }

    routeLeaving = true;
    pinnedSpace = null;
    hoveredCornerSpace = null;
    for (const s of orbitStates) {
      gsap.killTweensOf(s, 'focusBlend');
      s.focusBlend = 0;
    }
    emblemHint?.classList.add('hidden');
    controller?.triggerScatterBurst(spaceId, true);

    const fadeTargets = [masthead, cornerNav].filter(Boolean) as HTMLElement[];
    if (fadeTargets.length) {
      gsap.to(fadeTargets, {
        opacity: 0,
        scale: 0.97,
        duration: 0.24,
        ease: 'power2.in',
      });
    }

    pendingNavTimer = window.setTimeout(() => {
      window.location.href = href;
    }, 520);
  };

  const onDesktopLeave = (e: Event) => {
    if (document.getElementById('os-boot-screen')) return;
    const detail = (e as CustomEvent<{ href?: string; space?: string }>).detail;
    if (!detail?.href) return;
    e.preventDefault();
    leaveDesktopTo(detail.href, detail.space ?? null);
  };
  window.addEventListener('os:desktop-leave', onDesktopLeave);

  const onPageShow = () => {
    routeLeaving = false;
    pinnedSpace = null;
    hoveredCornerSpace = null;
    for (const s of orbitStates) {
      gsap.killTweensOf(s, 'focusBlend');
      s.focusBlend = 0;
    }
    if (pendingNavTimer) {
      window.clearTimeout(pendingNavTimer);
      pendingNavTimer = undefined;
    }
    const targets = [masthead, cornerNav].filter(Boolean) as HTMLElement[];
    if (targets.length) {
      gsap.set(targets, { clearProps: 'opacity,transform' });
    }
    syncMastheadAndCore();
  };
  window.addEventListener('pageshow', onPageShow);

  // Orbiting emblem click / hover interactions
  orbitBtns.forEach((btn) => {
    const id = btn.dataset.orbitEmblem || '';
    const href = btn.dataset.orbitHref;
    const isContact = btn.dataset.orbitAction === 'contact';

    btn.addEventListener('pointerenter', () => {
      hoveredOrbitButton = true;
    });
    btn.addEventListener('pointerleave', () => {
      hoveredOrbitButton = false;
    });

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (routeLeaving || !id) return;

      if (pinnedSpace !== id) {
        playClickSound();
        pinnedSpace = id;
        hoveredCornerSpace = null;
        syncMastheadAndCore();
        return;
      }

      // Already pinned in center -> execute the route action
      trackBranchNavigation({
        branch_name: id,
        source: 'branch_pill',
      });

      if (isContact) {
        playClickSound();
        triggerMicroGlitch(stage);
        controller?.triggerScatterBurst('contact', false);
        openContactModal();
      } else if (href) {
        leaveDesktopTo(href, id);
      }
    });
  });

  // Clicking blank stage or pressing Escape clears pinned center emblem back to globe
  const onStageClick = (e: MouseEvent) => {
    if (!pinnedSpace) return;
    if ((e.target as HTMLElement | null)?.closest('button, a, dialog')) return;
    pinnedSpace = null;
    syncMastheadAndCore();
  };
  stage?.addEventListener('click', onStageClick);

  const onKeyDown = (e: KeyboardEvent) => {
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && pinnedSpace) {
      pinnedSpace = null;
      syncMastheadAndCore();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  // 4 Corner space hover & click
  const buttons = document.querySelectorAll<HTMLButtonElement>('[data-desktop-space]');
  buttons.forEach((btn) => {
    const spaceId = btn.dataset.desktopSpace || null;

    btn.addEventListener('pointerenter', () => {
      hoveredCornerSpace = spaceId;
      syncMastheadAndCore();
    });
    btn.addEventListener('pointerleave', () => {
      if (hoveredCornerSpace === spaceId) hoveredCornerSpace = null;
      syncMastheadAndCore();
    });
    btn.addEventListener('focus', () => {
      hoveredCornerSpace = spaceId;
      syncMastheadAndCore();
    });
    btn.addEventListener('blur', () => {
      if (hoveredCornerSpace === spaceId) hoveredCornerSpace = null;
      syncMastheadAndCore();
    });

    btn.addEventListener('click', () => {
      if (routeLeaving) return;
      trackBranchNavigation({
        branch_name: spaceId || 'unknown',
        source: 'branch_pill',
      });

      if (btn.dataset.spaceAction === 'contact') {
        playClickSound();
        triggerMicroGlitch(stage);
        controller?.triggerScatterBurst('contact', false);
        openContactModal();
        return;
      }

      const href = btn.dataset.spaceHref;
      if (href) {
        leaveDesktopTo(href, spaceId);
      }
    });
  });

  window.addEventListener('pagehide', (e: PageTransitionEvent) => {
    if (e.persisted) return;
    cancelAnimationFrame(orbitRaf);
    window.removeEventListener('os:desktop-leave', onDesktopLeave);
    window.removeEventListener('pageshow', onPageShow);
    window.removeEventListener('keydown', onKeyDown);
    stage?.removeEventListener('click', onStageClick);
    if (pendingNavTimer) window.clearTimeout(pendingNavTimer);
    controller?.dispose();
    themeObserver?.disconnect();
  });
}
