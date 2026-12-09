import { setupProjectLinkTracking, setupScrollDepthTracking } from '../lib/analytics';
import {
  animateDialogOpen,
  animateMenuOpen,
  pulseThemeSwitch,
  toggleCrtEffect,
  triggerMicroGlitch,
} from './crt-fx';
import { playClickSound } from './os-sound';
import { safeStorageGet, safeStorageSet } from './storage';

/**
 * Initializes persistent OS chrome behaviors:
 * dropdown menus, 6 themes, sound state, CRT toggle, live clock,
 * Command Palette (⌘K), Contact modal, and keyboard shortcuts.
 */
export function initOsChrome(): void {
  const navigateRoute = (href: string, space?: string) => {
    const ev = new CustomEvent('os:desktop-leave', {
      cancelable: true,
      detail: { href, space },
    });
    if (window.dispatchEvent(ev)) {
      window.location.href = href;
    }
  };

  // 1. Dropdown menus
  const triggers = document.querySelectorAll<HTMLButtonElement>('[data-menu-trigger]');
  const panels = document.querySelectorAll<HTMLElement>('[data-menu-panel]');
  const submenuToggle = document.querySelector<HTMLElement>('[data-submenu-toggle]');
  const themeSubmenu = document.querySelector<HTMLElement>('[data-theme-submenu]');

  const closeAllMenus = () => {
    panels.forEach((p) => p.classList.add('hidden'));
    themeSubmenu?.classList.add('hidden');
    submenuToggle?.setAttribute('aria-expanded', 'false');
    triggers.forEach((t) => {
      t.setAttribute('aria-expanded', 'false');
      const base = t.dataset.menuLabel || t.textContent?.replace(/^\[\s*|\s*\]$/g, '').trim() || '';
      t.dataset.menuLabel = base;
      t.textContent = base;
    });
  };

  triggers.forEach((trigger) => {
    trigger.dataset.menuLabel = trigger.textContent?.trim() || '';
    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      playClickSound();
      const targetName = trigger.dataset.menuTrigger;
      const targetPanel = document.querySelector<HTMLElement>(`[data-menu-panel="${targetName}"]`);
      const wasHidden = targetPanel?.classList.contains('hidden');
      closeAllMenus();
      if (wasHidden && targetPanel) {
        targetPanel.classList.remove('hidden');
        trigger.setAttribute('aria-expanded', 'true');
        trigger.textContent = `[ ${trigger.dataset.menuLabel} ]`;
        animateMenuOpen(targetPanel);
      }
    });
  });

  document.querySelectorAll('[data-close-menus]').forEach((el) => {
    el.addEventListener('click', closeAllMenus);
  });

  document.addEventListener('click', (e) => {
    if (!(e.target as HTMLElement | null)?.closest('[data-menu-group]')) {
      closeAllMenus();
    }
  });

  // 2. Theme submenu & persistence
  submenuToggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isNowHidden = themeSubmenu?.classList.toggle('hidden') ?? true;
    submenuToggle.setAttribute('aria-expanded', String(!isNowHidden));
  });

  const applyTheme = (themeId: string) => {
    document.documentElement.setAttribute('data-theme', themeId);
    safeStorageSet('os-theme', themeId);
    document.querySelectorAll<HTMLElement>('[data-theme-dot]').forEach((dot) => {
      dot.textContent = dot.dataset.themeDot === themeId ? '●' : '○';
    });
    document.querySelectorAll<HTMLElement>('[data-set-theme]').forEach((btn) => {
      btn.setAttribute('aria-checked', String(btn.dataset.setTheme === themeId));
    });
  };

  const savedTheme = safeStorageGet('os-theme');
  if (savedTheme) applyTheme(savedTheme);

  document.querySelectorAll<HTMLButtonElement>('[data-set-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playClickSound();
      applyTheme(btn.dataset.setTheme || 'phosphore');
      pulseThemeSwitch();
      triggerMicroGlitch();
    });
  });

  // 3. System actions (print, fullscreen, surprise, reboot)
  document.querySelectorAll<HTMLElement>('[data-menu-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.menuAction;
      if (action === 'print') {
        window.print();
      } else if (action === 'fullscreen') {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen?.().catch(() => {});
        } else {
          document.exitFullscreen?.().catch(() => {});
        }
      } else if (action === 'surprise') {
        navigateRoute('/projects', 'projects');
      } else if (action === 'reboot') {
        try {
          sessionStorage.setItem('os-force-boot', '1');
          sessionStorage.removeItem('os-booted');
        } catch {
          // Ignore storage errors
        }
        const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
        if (currentPath === '/') {
          window.location.reload();
        } else {
          window.location.href = '/';
        }
      }
    });
  });

  // 4. Sound toggle (read fresh from localStorage so BootScreen [S] stays in sync)
  const soundLabel = document.querySelector('[data-sound-label]');
  const syncSoundLabel = () => {
    const muted = safeStorageGet('os-muted') === 'true';
    if (soundLabel) soundLabel.textContent = muted ? 'Unmute sound' : 'Mute sound';
  };
  syncSoundLabel();

  document.querySelectorAll('[data-sound-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextMuted = safeStorageGet('os-muted') !== 'true';
      safeStorageSet('os-muted', String(nextMuted));
      syncSoundLabel();
    });
  });

  // 5. CRT toggle with GSAP
  const crtLabel = document.querySelector('[data-crt-label]');
  const syncCrtLabel = (isOff: boolean) => {
    if (crtLabel) crtLabel.textContent = isOff ? 'Turn on the CRT' : 'Turn off the CRT';
  };

  const isCrtOff =
    document.documentElement.classList.contains('crt-off') ||
    safeStorageGet('os-crt-off') === 'true';
  if (isCrtOff) {
    document.documentElement.classList.add('crt-off');
    document.body.classList.add('crt-off');
    syncCrtLabel(true);
  }

  document.querySelectorAll('[data-crt-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextOff = !document.body.classList.contains('crt-off');
      toggleCrtEffect(nextOff);
      syncCrtLabel(nextOff);
    });
  });

  // 6. Live OS Clock
  const clockEl = document.querySelector('[data-os-clock]');
  const updateClock = () => {
    if (!clockEl) return;
    const now = new Date();
    const day = now.toLocaleDateString('en-US', { weekday: 'short' });
    const date = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    clockEl.textContent = `${day} ${date} · ${hh}:${mm}`;
  };
  updateClock();
  const clockTimer = window.setInterval(updateClock, 30000);

  // 7. Contact Modal & Command Palette
  const contactModal = document.querySelector<HTMLDialogElement>('[data-contact-modal]');
  const palette = document.querySelector<HTMLDialogElement>('[data-command-palette]');
  const paletteInput = document.querySelector<HTMLInputElement>('[data-palette-input]');
  const paletteItems = document.querySelectorAll<HTMLElement>('[data-palette-item]');

  const openContact = () => {
    if (!contactModal || contactModal.open) return;
    playClickSound();
    contactModal.showModal();
    animateDialogOpen(contactModal);
  };

  const openPalette = () => {
    if (!palette || palette.open) return;
    playClickSound();
    palette.showModal();
    animateDialogOpen(palette);
    if (paletteInput) {
      paletteInput.value = '';
      paletteItems.forEach((item) => item.classList.remove('hidden'));
      paletteInput.focus();
    }
  };

  document.querySelectorAll('[data-open-contact]').forEach((btn) => {
    btn.addEventListener('click', openContact);
  });
  document.querySelectorAll('[data-close-contact]').forEach((btn) => {
    btn.addEventListener('click', () => contactModal?.close());
  });

  document.querySelectorAll('[data-open-palette]').forEach((btn) => {
    btn.addEventListener('click', openPalette);
  });
  document.querySelectorAll('[data-close-palette]').forEach((btn) => {
    btn.addEventListener('click', () => palette?.close());
  });

  paletteInput?.addEventListener('input', () => {
    const q = paletteInput.value.trim().toLowerCase();
    paletteItems.forEach((item) => {
      const match = (item.textContent || '').toLowerCase().includes(q);
      item.classList.toggle('hidden', !match);
    });
  });

  // 8. Global keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (document.documentElement.classList.contains('is-mobile-gate')) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (palette?.open) palette.close();
      else openPalette();
      return;
    }

    if (e.key === 'Escape' && !contactModal?.open && !palette?.open) {
      const hasOpenMenu = Array.from(panels).some((p) => !p.classList.contains('hidden'));
      if (hasOpenMenu) {
        closeAllMenus();
        return;
      }
      if (document.querySelector('[data-project-detail]:not(.hidden), [data-projects-overview]:not(.hidden)')) {
        return;
      }
      if (window.location.pathname !== '/') {
        window.location.href = '/';
      }
      return;
    }

    const openPanel = Array.from(panels).find((p) => !p.classList.contains('hidden'));
    if (openPanel && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End')) {
      const items = Array.from(
        openPanel.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemradio"]')
      ).filter((el) => el.offsetParent !== null);
      if (items.length) {
        e.preventDefault();
        const curIdx = items.indexOf(document.activeElement as HTMLElement);
        let nextIdx = 0;
        if (e.key === 'ArrowDown') nextIdx = curIdx < 0 ? 0 : (curIdx + 1) % items.length;
        else if (e.key === 'ArrowUp') nextIdx = curIdx <= 0 ? items.length - 1 : curIdx - 1;
        else if (e.key === 'End') nextIdx = items.length - 1;
        items[nextIdx]?.focus();
      }
      return;
    }

    if (document.getElementById('os-boot-screen')) return;
    if (contactModal?.open || palette?.open) return;

    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

    if (!e.metaKey && !e.ctrlKey && !e.altKey) {
      if (e.key === '1') navigateRoute('/projects', 'projects');
      else if (e.key === '2') navigateRoute('/experience', 'experience');
      else if (e.key === '3') navigateRoute('/profile', 'profile');
      else if (e.key === '4') openContact();
    }
  });

  // Trigger 3D particle dissolve when clicking menu/palette links from Home (/)
  const ROUTE_TO_SPACE: Record<string, string> = {
    '/projects': 'projects',
    '/experience': 'experience',
    '/profile': 'profile',
  };
  document.addEventListener('click', (e) => {
    if (!document.getElementById('desktop-stage') || document.getElementById('os-boot-screen')) {
      return;
    }
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }
    const link = (e.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href]');
    if (!link) return;
    if (link.target === '_blank' || link.hasAttribute('download')) return;

    const rawHref = link.getAttribute('href') || '';
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
      return;
    }

    let url: URL;
    try {
      url = new URL(link.href, window.location.origin);
    } catch {
      return;
    }
    if (url.origin !== window.location.origin) return;
    const normalized = url.pathname.replace(/\/+$/, '') || '/';
    const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
    if (normalized === currentPath) {
      e.preventDefault();
      closeAllMenus();
      palette?.close();
      return;
    }

    e.preventDefault();
    closeAllMenus();
    palette?.close();
    navigateRoute(url.href, ROUTE_TO_SPACE[normalized]);
  });

  // 9. Global PostHog scroll depth & outbound project link tracking
  const cleanupScroll = setupScrollDepthTracking();
  const cleanupLinks = setupProjectLinkTracking();
  window.addEventListener('pagehide', (e: PageTransitionEvent) => {
    if (e.persisted) return;
    window.clearInterval(clockTimer);
    cleanupScroll();
    cleanupLinks();
  });
}
