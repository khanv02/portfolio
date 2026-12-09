import gsap from 'gsap';
import type { ProjectItem } from '../data/types';
import { trackBranchNavigation, trackProjectDwell } from '../lib/analytics';
import { triggerMicroGlitch } from './crt-fx';
import { playClickSound } from './os-sound';
import {
  initProjectsStage,
  type ProjectsStageController,
  type ProjectsViewMode,
} from './three/projects-stage';

/**
 * Interactive 3-mode desktop stage + overview grid & detail overlay for /projects:
 * Sphere (default) · Index (clean 3-project list) · Gallery (diagonal stack)
 */
export function initProjectsView(): void {
  if (document.documentElement.classList.contains('is-mobile-gate')) return;
  const dataEl = document.getElementById('projects-data');
  const stageCanvas = document.getElementById('projects-stage-canvas') as HTMLCanvasElement | null;
  if (!dataEl || !stageCanvas) return;

  let projects: ProjectItem[] = [];
  try {
    projects = JSON.parse(dataEl.textContent || '[]') as ProjectItem[];
  } catch {
    return;
  }
  if (!projects.length) return;

  const projectCount = projects.length;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Sub-topbar controls (from OsTopBar when breadcrumbMode="projects")
  const modeBtns = document.querySelectorAll<HTMLButtonElement>('[data-projects-mode]');
  const switcherEl = document.querySelector<HTMLElement>('[data-projects-switcher]');
  const breadcrumbRoot = document.querySelector<HTMLAnchorElement>('[data-breadcrumb-root]');
  const breadcrumbProject = document.querySelector<HTMLElement>('[data-breadcrumb-project]');
  const breadcrumbEsc = document.querySelector<HTMLAnchorElement>('[data-breadcrumb-esc]');

  // View DOM overlays
  const labelsRoot = document.querySelector<HTMLElement>('[data-sphere-labels]');
  const indexWheel = document.querySelector<HTMLElement>('[data-index-wheel]');
  const indexRows = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-index-row]'));
  const galleryCaption = document.querySelector<HTMLElement>('[data-gallery-caption]');
  const galleryCounter = document.querySelector<HTMLElement>('[data-gallery-counter]');
  const galleryOpenBtn = document.querySelector<HTMLButtonElement>('[data-gallery-open]');

  // All-3-projects SVG trigger & grid overview overlay
  const overviewToggleBtn = document.querySelector<HTMLButtonElement>('[data-overview-toggle]');
  const overviewEl = document.querySelector<HTMLElement>('[data-projects-overview]');
  const overviewCloseBtn = document.querySelector<HTMLButtonElement>('[data-overview-close]');
  const overviewOpenBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-overview-open]'));
  const overviewCards = Array.from(document.querySelectorAll<HTMLElement>('[data-overview-card]'));

  // Project Detail Overlay elements
  const detailEl = document.querySelector<HTMLElement>('[data-project-detail]');
  const detailImg = document.querySelector<HTMLImageElement>('[data-detail-img]');
  const detailShowcase = document.querySelector<HTMLImageElement>('[data-detail-showcase]');
  const detailIndex = document.querySelector<HTMLElement>('[data-detail-index]');
  const detailTitle = document.querySelector<HTMLElement>('[data-detail-title]');
  const detailSummary = document.querySelector<HTMLElement>('[data-detail-summary]');
  const detailRole = document.querySelector<HTMLElement>('[data-detail-role]');
  const detailYear = document.querySelector<HTMLElement>('[data-detail-year]');
  const detailBranch = document.querySelector<HTMLElement>('[data-detail-branch]');
  const detailStack = document.querySelector<HTMLElement>('[data-detail-stack]');
  const detailLink = document.querySelector<HTMLAnchorElement>('[data-detail-link]');
  const detailClose = document.querySelector<HTMLButtonElement>('[data-detail-close]');
  const detailModeLabel = document.querySelector<HTMLElement>('[data-detail-mode-label]');
  const detailNext = document.querySelector<HTMLButtonElement>('[data-detail-next]');
  const detailNextNum = document.querySelector<HTMLElement>('[data-detail-next-num]');
  const detailNextMeta = document.querySelector<HTMLElement>('[data-detail-next-meta]');
  const detailNextTitle = document.querySelector<HTMLElement>('[data-detail-next-title]');

  let currentMode: ProjectsViewMode = 'sphere';
  let activeProjectIdx = 0;
  let detailOpen = false;
  let overviewOpen = false;
  let returnToOverview = false;
  let activeStartedAt = performance.now();
  let lastIndexWheelAt = 0;

  const modProject = (n: number) => ((n % projectCount) + projectCount) % projectCount;

  const syncGalleryCaption = (projIdx: number) => {
    const safeIdx = modProject(projIdx);
    const p = projects[safeIdx];
    if (!p) return;

    if (galleryCounter) {
      galleryCounter.textContent = `${String(safeIdx + 1).padStart(2, '0')} / ${String(projectCount).padStart(2, '0')}`;
    }
    if (galleryOpenBtn) {
      galleryOpenBtn.textContent = p.title;
    }
  };

  const syncIndexHighlight = (slot: number) => {
    indexRows.forEach((btn, i) => {
      btn.dataset.active = String(i === slot);
    });
  };

  const flushActiveDwell = (reason: string) => {
    const p = projects[activeProjectIdx];
    if (!p || !activeStartedAt) return;
    const durationSeconds = Number(((performance.now() - activeStartedAt) / 1000).toFixed(2));
    activeStartedAt = performance.now();
    if (durationSeconds < 0.5) return;

    trackProjectDwell({
      project_id: p.id,
      project_title: p.title,
      branch: p.branch,
      duration_seconds: durationSeconds,
      flush_reason: reason,
    });
  };

  let stageCtrl: ProjectsStageController | undefined;

  const setActiveProject = (projIdx: number, playAudio = false) => {
    const safeIdx = modProject(projIdx);
    if (safeIdx !== activeProjectIdx) {
      flushActiveDwell('project_switch');
    }
    activeProjectIdx = safeIdx;
    if (playAudio) playClickSound();

    stageCtrl?.setActiveProject(safeIdx);
    syncGalleryCaption(safeIdx);
  };

  const selectIndexProject = (projIdx: number, playAudio = false) => {
    const safeIdx = modProject(projIdx);
    syncIndexHighlight(safeIdx);
    setActiveProject(safeIdx, playAudio);
  };

  const syncOverlayUi = () => {
    stageCtrl?.setPaused(detailOpen || overviewOpen);
    overviewToggleBtn?.classList.toggle('hidden', detailOpen || overviewOpen);
    overviewToggleBtn?.setAttribute('aria-expanded', String(overviewOpen));
  };

  const openDetail = (projIdx: number, fromOverview = false) => {
    const safeIdx = modProject(projIdx);
    const p = projects[safeIdx];
    if (!p || !detailEl) return;

    setActiveProject(safeIdx, true);
    triggerMicroGlitch(document.getElementById('projects-stage'));
    trackBranchNavigation({
      branch_name: p.branch,
      commit_hash: p.hash,
      project_id: p.id,
      source: 'commit_node',
    });

    returnToOverview = fromOverview;
    if (fromOverview && overviewEl) {
      overviewOpen = false;
      overviewEl.classList.add('hidden');
    }

    detailOpen = true;
    syncOverlayUi();
    detailEl.classList.remove('hidden');
    detailEl.scrollTop = 0;

    if (detailImg) {
      if (p.image) {
        detailImg.src = p.image;
        detailImg.alt = p.title;
        detailImg.classList.remove('hidden');
      } else {
        detailImg.classList.add('hidden');
      }
    }
    if (detailShowcase) {
      if (p.image) {
        detailShowcase.src = p.image;
        detailShowcase.alt = p.title;
        detailShowcase.classList.remove('hidden');
      } else {
        detailShowcase.classList.add('hidden');
      }
    }
    if (detailIndex) detailIndex.textContent = `${p.index} · ⎇ ${p.branch}`;
    if (detailTitle) detailTitle.textContent = p.title;
    if (detailSummary) detailSummary.textContent = p.summary;
    if (detailRole) detailRole.textContent = p.role;
    if (detailYear) detailYear.textContent = `${p.year} · #${p.hash}`;
    if (detailBranch) detailBranch.textContent = `⎇ ${p.branch}`;
    if (detailModeLabel) detailModeLabel.textContent = fromOverview ? 'overview' : currentMode;

    if (detailStack) {
      detailStack.replaceChildren(
        ...p.stack.map((tech) => {
          const pill = document.createElement('span');
          pill.className = 'os-pill px-2.5 py-1 text-xs';
          pill.textContent = tech;
          return pill;
        })
      );
    }

    if (detailLink) {
      detailLink.href = p.repoUrl || p.liveUrl || '#';
      detailLink.dataset.projectId = p.id;
      detailLink.dataset.projectTitle = p.title;
    }

    const nextIdx = modProject(safeIdx + 1);
    const nextProj = projects[nextIdx];
    if (nextProj) {
      if (detailNextNum) detailNextNum.textContent = String(nextIdx + 1).padStart(2, '0');
      if (detailNextMeta) detailNextMeta.textContent = `${nextProj.index} · ⎇ ${nextProj.branch}`;
      if (detailNextTitle) detailNextTitle.textContent = nextProj.title;
      if (detailNext) detailNext.dataset.nextIdx = String(nextIdx);
    }

    switcherEl?.classList.add('hidden');
    if (breadcrumbProject) {
      breadcrumbProject.textContent = ` / ${p.title}`;
      breadcrumbProject.classList.remove('hidden');
    }
    if (breadcrumbEsc) breadcrumbEsc.textContent = 'ESC — close project';

    if (!reduced) {
      gsap.fromTo(detailEl, { opacity: 0 }, { opacity: 1, duration: 0.24, ease: 'power2.out' });
    }
  };

  const closeDetail = (withAudio = true) => {
    if (!detailOpen || !detailEl) return;
    if (withAudio) playClickSound();
    flushActiveDwell('detail_close');
    detailOpen = false;
    detailEl.classList.add('hidden');

    switcherEl?.classList.remove('hidden');
    breadcrumbProject?.classList.add('hidden');

    if (returnToOverview && overviewEl) {
      returnToOverview = false;
      overviewOpen = true;
      overviewEl.classList.remove('hidden');
      if (breadcrumbEsc) breadcrumbEsc.textContent = 'ESC — close overview';
    } else if (breadcrumbEsc) {
      breadcrumbEsc.textContent = 'ESC — back to desktop';
    }
    syncOverlayUi();
  };

  const openOverview = () => {
    if (overviewOpen || !overviewEl) return;
    if (detailOpen) {
      returnToOverview = false;
      closeDetail(false);
    }

    playClickSound();
    triggerMicroGlitch(document.getElementById('projects-stage'));
    trackBranchNavigation({
      branch_name: 'overview',
      source: 'branch_pill',
    });

    overviewOpen = true;
    overviewEl.classList.remove('hidden');
    overviewEl.scrollTop = 0;
    if (breadcrumbEsc) breadcrumbEsc.textContent = 'ESC — close overview';
    syncOverlayUi();

    if (!reduced) {
      gsap.fromTo(overviewEl, { opacity: 0 }, { opacity: 1, duration: 0.22, ease: 'power2.out' });
      if (overviewCards.length) {
        gsap.fromTo(
          overviewCards,
          { opacity: 0, y: 14 },
          { opacity: 1, y: 0, duration: 0.3, stagger: 0.06, ease: 'power2.out', clearProps: 'transform' }
        );
      }
    }
  };

  const closeOverview = (withAudio = true) => {
    if (!overviewOpen || !overviewEl) return;
    if (withAudio) playClickSound();
    overviewOpen = false;
    overviewEl.classList.add('hidden');
    if (!detailOpen && breadcrumbEsc) {
      breadcrumbEsc.textContent = 'ESC — back to desktop';
    }
    syncOverlayUi();
  };

  stageCtrl = initProjectsStage(stageCanvas, {
    projects,
    labelsRoot,
    onOpenProject: openDetail,
    onActiveChange: (projIdx) => {
      activeProjectIdx = modProject(projIdx);
      syncIndexHighlight(activeProjectIdx);
      syncGalleryCaption(activeProjectIdx);
    },
  });

  const switchMode = (nextMode: ProjectsViewMode, withFeedback = true) => {
    returnToOverview = false;
    if (detailOpen) closeDetail(false);
    if (overviewOpen) closeOverview(false);
    if (nextMode === currentMode && withFeedback) return;
    currentMode = nextMode;

    if (withFeedback) {
      playClickSound();
      triggerMicroGlitch(document.getElementById('projects-stage'));
      trackBranchNavigation({
        branch_name: nextMode,
        source: 'branch_pill',
      });
    }

    modeBtns.forEach((btn) => {
      const isMatch = btn.dataset.projectsMode === nextMode;
      btn.dataset.active = String(isMatch);
      btn.setAttribute('aria-pressed', String(isMatch));
    });

    stageCtrl?.setMode(nextMode);
    indexWheel?.classList.toggle('hidden', nextMode !== 'index');
    galleryCaption?.classList.toggle('hidden', nextMode !== 'gallery');

    if (nextMode === 'index') {
      selectIndexProject(activeProjectIdx, false);
    } else if (nextMode === 'gallery') {
      stageCtrl?.setActiveProject(activeProjectIdx);
      syncGalleryCaption(activeProjectIdx);
    }
  };

  // Topbar Switcher
  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = (btn.dataset.projectsMode as ProjectsViewMode) || 'sphere';
      switchMode(next, true);
    });
  });

  // Clean 3-Project Index List Interactions
  indexRows.forEach((btn, idx) => {
    btn.addEventListener('pointerenter', () => selectIndexProject(idx, false));
    btn.addEventListener('focus', () => selectIndexProject(idx, false));
    btn.addEventListener('click', () => openDetail(idx));
  });

  const onIndexWheel = (e: WheelEvent) => {
    if (currentMode !== 'index' || detailOpen || overviewOpen) return;
    if (document.querySelector('dialog[open]')) return;
    e.preventDefault();

    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (!delta) return;

    const now = performance.now();
    if (now - lastIndexWheelAt < 160) return;
    lastIndexWheelAt = now;

    selectIndexProject(activeProjectIdx + (delta > 0 ? 1 : -1), false);
  };
  indexWheel?.addEventListener('wheel', onIndexWheel, { passive: false });

  // Gallery Caption Open
  galleryOpenBtn?.addEventListener('click', () => openDetail(activeProjectIdx));

  // Overview SVG Trigger & Grid Interactions
  overviewToggleBtn?.addEventListener('click', openOverview);
  overviewCloseBtn?.addEventListener('click', () => closeOverview(true));
  overviewOpenBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.overviewOpen || '0');
      openDetail(idx, true);
    });
  });

  // Detail Overlay Listeners
  detailClose?.addEventListener('click', () => closeDetail(true));
  detailNext?.addEventListener('click', () => {
    const idx = Number(detailNext.dataset.nextIdx || '0');
    openDetail(idx, returnToOverview);
  });

  const onBreadcrumbRootClick = (e: MouseEvent) => {
    if (detailOpen) {
      e.preventDefault();
      closeDetail();
      return;
    }
    if (overviewOpen) {
      e.preventDefault();
      closeOverview();
    }
  };
  const onBreadcrumbEscClick = (e: MouseEvent) => {
    if (detailOpen) {
      e.preventDefault();
      closeDetail();
      return;
    }
    if (overviewOpen) {
      e.preventDefault();
      closeOverview();
    }
  };
  breadcrumbRoot?.addEventListener('click', onBreadcrumbRootClick);
  breadcrumbEsc?.addEventListener('click', onBreadcrumbEscClick);

  const onKeyDown = (e: KeyboardEvent) => {
    if (document.querySelector('dialog[open]')) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.key === 'Escape') {
      if (detailOpen) {
        e.preventDefault();
        closeDetail();
        return;
      }
      if (overviewOpen) {
        e.preventDefault();
        closeOverview();
        return;
      }
    }

    if (detailOpen || overviewOpen) return;

    if (currentMode === 'index') {
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        selectIndexProject(activeProjectIdx + 1, true);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        selectIndexProject(activeProjectIdx - 1, true);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        openDetail(activeProjectIdx);
      }
    } else if (currentMode === 'gallery') {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        stageCtrl?.stepGallery(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        stageCtrl?.stepGallery(-1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        openDetail(activeProjectIdx);
      }
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      flushActiveDwell('tab_hidden');
    } else {
      activeStartedAt = performance.now();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  // Initialize default Sphere view & counters
  syncGalleryCaption(0);
  switchMode('sphere', false);

  window.addEventListener('pagehide', (e: PageTransitionEvent) => {
    flushActiveDwell('page_hide');
    if (e.persisted) return;
    indexWheel?.removeEventListener('wheel', onIndexWheel);
    breadcrumbRoot?.removeEventListener('click', onBreadcrumbRootClick);
    breadcrumbEsc?.removeEventListener('click', onBreadcrumbEscClick);
    window.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    stageCtrl?.dispose();
  });
}
