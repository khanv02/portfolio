import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { playClickSound } from './os-sound';
import type { WorkflowController } from './three/workflow-cube';
import { trackBranchNavigation } from '../lib/analytics';

gsap.registerPlugin(ScrollTrigger);

export function initAnimations(workflowController?: WorkflowController): () => void {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx = gsap.context(() => {
    if (!reducedMotion) {
      // Hero entrance stagger
      gsap.from('[data-hero-stagger]', {
        y: 22,
        opacity: 0,
        duration: 0.75,
        stagger: 0.1,
        ease: 'power3.out',
      });

      // Scroll-triggered section reveals
      gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
        gsap.from(el, {
          y: 26,
          opacity: 0,
          duration: 0.65,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: el,
            start: 'top 84%',
            once: true,
          },
        });
      });
    }
  });

  // AI Workflow 3-scene switcher (clicks, canvas tap & left/right arrows)
  const workflowSection = document.getElementById('workflow');
  const workflowCanvas = document.getElementById('ai-workflow-canvas');
  const sceneButtons = document.querySelectorAll<HTMLButtonElement>('[data-workflow-btn]');
  const scenePanels = document.querySelectorAll<HTMLElement>('[data-workflow-panel]');
  const diagramLabel = document.querySelector<HTMLElement>('[data-diagram-label]');
  const diagramSublabel = document.querySelector<HTMLElement>('[data-diagram-sublabel]');
  const progressBar = document.querySelector<HTMLElement>('[data-workflow-progress]');

  const workflowCount = sceneButtons.length || 3;
  let currentWorkflowIdx = 0;

  const activateWorkflowScene = (index: number, trackClick = false, stepDir?: 1 | -1) => {
    const safeIdx = ((index % workflowCount) + workflowCount) % workflowCount;
    if (safeIdx === currentWorkflowIdx) return;

    const dir: 1 | -1 = stepDir ?? (safeIdx > currentWorkflowIdx ? 1 : -1);
    currentWorkflowIdx = safeIdx;
    if (trackClick) playClickSound();
    workflowController?.setScene(safeIdx, dir);

    sceneButtons.forEach((btn, idx) => {
      btn.dataset.active = String(idx === safeIdx);
    });

    scenePanels.forEach((panel, idx) => {
      const isMatch = idx === safeIdx;
      panel.classList.toggle('hidden', !isMatch);
      if (isMatch && !reducedMotion) {
        gsap.fromTo(
          panel,
          { opacity: 0, y: 10 },
          { opacity: 1, y: 0, duration: 0.38, ease: 'power2.out' }
        );
      }
      if (isMatch) {
        if (diagramLabel) diagramLabel.textContent = panel.dataset.diagramLabel || '';
        if (diagramSublabel) diagramSublabel.textContent = panel.dataset.diagramSublabel || '';
      }
    });

    if (progressBar) {
      const pct = ((safeIdx + 1) / Math.max(1, scenePanels.length)) * 100;
      progressBar.style.width = `${pct}%`;
    }

    if (trackClick) {
      const activeBtn = sceneButtons[safeIdx];
      trackBranchNavigation({
        branch_name: activeBtn?.dataset.sceneLabel || `scene-${safeIdx + 1}`,
        source: 'workflow_step',
      });
    }
  };

  sceneButtons.forEach((btn, idx) => {
    btn.addEventListener('click', () => activateWorkflowScene(idx, true));
  });

  const onCanvasStep = (e: Event) => {
    const rawDelta = (e as CustomEvent<{ delta?: number }>).detail?.delta;
    const delta: 1 | -1 = rawDelta === -1 ? -1 : 1;
    activateWorkflowScene(currentWorkflowIdx + delta, true, delta);
  };
  workflowCanvas?.addEventListener('workflow:step', onCanvasStep);

  const onWorkflowKeyDown = (e: KeyboardEvent) => {
    if (document.querySelector('dialog[open]')) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!workflowSection) return;

    const rect = workflowSection.getBoundingClientRect();
    const inView = rect.top < window.innerHeight * 0.72 && rect.bottom > window.innerHeight * 0.28;
    const hasFocus = workflowSection.contains(document.activeElement);
    if (!inView && !hasFocus) return;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      activateWorkflowScene(currentWorkflowIdx + 1, true, 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      activateWorkflowScene(currentWorkflowIdx - 1, true, -1);
    }
  };
  window.addEventListener('keydown', onWorkflowKeyDown);

  // Branch Navigation & Git Commit Checkout
  const branchBtns = document.querySelectorAll<HTMLButtonElement>('[data-branch-btn]');
  const commitBtns = document.querySelectorAll<HTMLButtonElement>('[data-commit-btn]');
  const projectCards = document.querySelectorAll<HTMLElement>('[data-project-id]');
  const gitCmdHash = document.querySelector<HTMLElement>('[data-git-hash]');
  const gitCmdBranch = document.querySelector<HTMLElement>('[data-git-branch]');

  const filterByBranch = (branchId: string) => {
    branchBtns.forEach((btn) => {
      btn.dataset.active = String(btn.dataset.branchBtn === branchId);
    });

    projectCards.forEach((card) => {
      const cardBranch = card.dataset.projectBranch || 'main';
      const visible = branchId === 'all' || cardBranch === branchId;
      card.classList.toggle('hidden', !visible);
      if (visible && !reducedMotion) {
        gsap.fromTo(
          card,
          { opacity: 0, y: 14 },
          { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' }
        );
      }
    });

    if (gitCmdBranch) {
      gitCmdBranch.textContent = branchId === 'all' ? 'main' : branchId;
    }
  };

  branchBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const branchId = btn.dataset.branchBtn || 'all';
      filterByBranch(branchId);
      trackBranchNavigation({
        branch_name: branchId,
        source: 'branch_pill',
      });
    });
  });

  commitBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const hash = btn.dataset.commitHash || '';
      const branch = btn.dataset.commitBranch || 'main';
      const projectId = btn.dataset.commitProject || '';

      commitBtns.forEach((b) => {
        b.dataset.active = String(b === btn);
      });

      // Ensure target branch is visible first, then restore selected commit branch label
      filterByBranch('all');
      if (gitCmdHash) gitCmdHash.textContent = hash;
      if (gitCmdBranch) gitCmdBranch.textContent = branch;
      const targetCard = document.querySelector<HTMLElement>(`[data-project-id="${projectId}"]`);
      if (targetCard) {
        targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (!reducedMotion) {
          gsap.fromTo(
            targetCard,
            { boxShadow: '0 0 0 1px rgba(230,159,64,0.9)' },
            { boxShadow: '0 0 0 1px rgba(230,159,64,0.2)', duration: 1.2, ease: 'power2.out' }
          );
        }
      }

      trackBranchNavigation({
        branch_name: branch,
        commit_hash: hash,
        project_id: projectId,
        source: 'commit_node',
      });
    });
  });

  return () => {
    workflowCanvas?.removeEventListener('workflow:step', onCanvasStep);
    window.removeEventListener('keydown', onWorkflowKeyDown);
    ctx.revert();
  };
}
