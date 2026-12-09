import gsap from 'gsap';
import { playCrtToggleSound } from './os-sound';
import { safeStorageSet } from './storage';

const reducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function showCrtOsd(osd: HTMLElement | null, label: string, reduce: boolean): void {
  if (!osd) return;
  gsap.killTweensOf(osd);
  osd.textContent = label;

  const tl = gsap.timeline();
  if (reduce) {
    tl.set(osd, { display: 'block', y: 0 })
      .fromTo(osd, { opacity: 0 }, { opacity: 1, duration: 0.14, ease: 'none' })
      .to(osd, { opacity: 0, duration: 0.2, delay: 0.75, ease: 'none' })
      .set(osd, { display: 'none' });
    return;
  }

  tl.set(osd, { display: 'block' })
    .fromTo(osd, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.2, ease: 'power2.out' })
    .to(osd, { opacity: 0, y: -4, duration: 0.3, delay: 0.75, ease: 'power2.in' })
    .set(osd, { display: 'none', clearProps: 'transform' });
}

/**
 * GSAP CRT Power-Off / Power-On animation + scanline & analog noise toggle.
 */
export function toggleCrtEffect(turnOff: boolean): void {
  const overlay = document.querySelector<HTMLElement>('.crt-overlay');
  const noise = document.querySelector<HTMLElement>('.crt-noise');
  const sweep = document.getElementById('crt-scan-sweep');
  const osd = document.getElementById('crt-osd');
  const main = document.querySelector<HTMLElement>('main');
  const reduce = reducedMotion();

  document.documentElement.classList.toggle('crt-off', turnOff);
  document.body.classList.toggle('crt-off', turnOff);
  safeStorageSet('os-crt-off', String(turnOff));
  playCrtToggleSound(turnOff);

  const statusLabel = turnOff ? 'CRT ○ OFF' : 'CRT ● ON';

  if (reduce || !sweep) {
    if (overlay) {
      overlay.style.opacity = '';
      overlay.style.clipPath = '';
    }
    if (noise) {
      noise.style.opacity = '';
      noise.style.clipPath = '';
    }
    showCrtOsd(osd, statusLabel, reduce);
    return;
  }

  gsap.killTweensOf([sweep, osd, overlay, noise, main]);
  showCrtOsd(osd, statusLabel, false);

  const sweepH = 96;
  const vh = window.innerHeight;

  if (turnOff) {
    const tl = gsap.timeline();
    tl.fromTo(
      overlay,
      { opacity: 1, clipPath: 'inset(0% 0% 0% 0%)' },
      { opacity: 1, clipPath: 'inset(100% 0% 0% 0%)', duration: 0.56, ease: 'power2.inOut', clearProps: 'clipPath,opacity' },
      0
    )
      .fromTo(
        noise,
        { opacity: 0.045, clipPath: 'inset(0% 0% 0% 0%)' },
        {
          opacity: 0.045,
          clipPath: 'inset(100% 0% 0% 0%)',
          duration: 0.56,
          ease: 'power2.inOut',
          clearProps: 'clipPath,opacity',
        },
        0
      )
      .fromTo(
        sweep,
        { display: 'block', y: -sweepH, opacity: 0.72 },
        { y: vh - sweepH, duration: 0.56, ease: 'power2.inOut' },
        0
      )
      .to(sweep, { opacity: 0, duration: 0.14, ease: 'power2.out' }, 0.45)
      .fromTo(
        main,
        { filter: 'brightness(1.1)' },
        { filter: 'brightness(1)', duration: 0.45, ease: 'power2.out', clearProps: 'filter' },
        0
      )
      .set(sweep, { display: 'none' });
  } else {
    const tl = gsap.timeline();
    tl.fromTo(
      overlay,
      { opacity: 1, clipPath: 'inset(0% 0% 100% 0%)' },
      { opacity: 1, clipPath: 'inset(0% 0% 0% 0%)', duration: 0.68, ease: 'power2.inOut', clearProps: 'clipPath,opacity' },
      0
    )
      .fromTo(
        noise,
        { opacity: 0.11, clipPath: 'inset(0% 0% 100% 0%)' },
        {
          opacity: 0.045,
          clipPath: 'inset(0% 0% 0% 0%)',
          duration: 0.68,
          ease: 'power2.inOut',
          clearProps: 'clipPath,opacity',
        },
        0
      )
      .fromTo(
        sweep,
        { display: 'block', y: -sweepH, opacity: 0.95 },
        { y: vh - sweepH, duration: 0.68, ease: 'power2.inOut' },
        0
      )
      .to(sweep, { opacity: 0, duration: 0.16, ease: 'power2.out' }, 0.56)
      .fromTo(
        main,
        { filter: 'brightness(1.22) contrast(1.08)' },
        {
          filter: 'brightness(1) contrast(1)',
          duration: 0.65,
          ease: 'power2.out',
          clearProps: 'filter',
        },
        0
      )
      .set(sweep, { display: 'none' });
  }
}

/**
 * Crisp GSAP micro-glitch (horizontal jitter + brief phosphor brightness spike).
 */
export function triggerMicroGlitch(target?: HTMLElement | null): void {
  if (reducedMotion()) return;
  const el = target || document.querySelector<HTMLElement>('main');
  if (!el) return;

  gsap.killTweensOf(el, 'x,filter');
  const tl = gsap.timeline();
  tl.to(el, { x: -2, filter: 'brightness(1.22)', duration: 0.035, ease: 'steps(1)' })
    .to(el, { x: 2, filter: 'brightness(1.08)', duration: 0.035, ease: 'steps(1)' })
    .to(el, { x: 0, filter: 'brightness(1)', duration: 0.06, ease: 'power2.out', clearProps: 'x,filter' });
}

/**
 * Subtle phosphor pulse when switching themes.
 */
export function pulseThemeSwitch(): void {
  if (reducedMotion()) return;
  const main = document.querySelector('main');
  if (!main) return;
  gsap.fromTo(
    main,
    { filter: 'brightness(1.45) contrast(1.1)' },
    { filter: 'brightness(1) contrast(1)', duration: 0.28, ease: 'power2.out', clearProps: 'filter' }
  );
}

/**
 * Crisp dropdown menu reveal.
 */
export function animateMenuOpen(panel: HTMLElement): void {
  if (reducedMotion()) return;
  gsap.fromTo(
    panel,
    { opacity: 0, y: -6 },
    { opacity: 1, y: 0, duration: 0.16, ease: 'power2.out', clearProps: 'transform,opacity' }
  );
}

/**
 * Modal / Command Palette entrance.
 */
export function animateDialogOpen(dialog: HTMLElement): void {
  if (reducedMotion()) return;
  gsap.fromTo(
    dialog,
    { opacity: 0, scale: 0.97, y: 8 },
    { opacity: 1, scale: 1, y: 0, duration: 0.2, ease: 'power2.out', clearProps: 'transform,opacity' }
  );
}
