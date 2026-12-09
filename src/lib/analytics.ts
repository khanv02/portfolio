type PostHogInstance = (typeof import('posthog-js'))['default'];

let initialized = false;
let phClient: PostHogInstance | null = null;

export async function initPostHog(apiKey?: string, apiHost?: string): Promise<void> {
  if (initialized || typeof window === 'undefined') return;
  if (!apiKey || apiKey === 'phc_your_project_api_key_here') return;

  const { default: posthog } = await import('posthog-js');
  posthog.init(apiKey, {
    api_host: apiHost || 'https://us.i.posthog.com',
    person_profiles: 'identified_only',
    autocapture: false,
    capture_pageview: true,
    capture_pageleave: true,
    respect_dnt: true,
  });

  phClient = posthog;
  initialized = true;
}

function safeCapture(event: string, properties: Record<string, unknown>): void {
  if (!initialized || !phClient) return;
  phClient.capture(event, properties);
}

/**
 * 1. Scroll Depth Tracking (25%, 50%, 75%, 100% milestones, once per page load).
 */
export function setupScrollDepthTracking(): () => void {
  const milestones = [25, 50, 75, 100];
  const reached = new Set<number>();
  let ticking = false;

  const checkDepth = () => {
    ticking = false;
    const doc = document.documentElement;
    const scrollable = doc.scrollHeight - window.innerHeight;
    if (scrollable <= 0) return;

    const percent = Math.min(100, Math.round((window.scrollY / scrollable) * 100));
    for (const milestone of milestones) {
      if (percent >= milestone && !reached.has(milestone)) {
        reached.add(milestone);
        safeCapture('scroll_depth_reached', {
          depth_percent: milestone,
          path: window.location.pathname,
        });
      }
    }
  };

  const onScroll = () => {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(checkDepth);
    }
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  return () => window.removeEventListener('scroll', onScroll);
}

/**
 * 2. Branch Navigation Interaction Tracking.
 */
export function trackBranchNavigation(payload: {
  branch_name: string;
  commit_hash?: string;
  project_id?: string;
  source: 'branch_pill' | 'commit_node' | 'workflow_step';
}): void {
  safeCapture('branch_nav_clicked', {
    ...payload,
    path: window.location.pathname,
  });
}

export function trackProjectDwell(payload: {
  project_id: string;
  project_title: string;
  branch: string;
  duration_seconds: number;
  flush_reason: string;
}): void {
  safeCapture('project_section_time_spent', payload);
}

/**
 * 3. Project Section Dwell Time Tracking via IntersectionObserver.
 * Flushes duration_seconds when a section leaves view, tab hides, or page unloads.
 */
export function setupProjectDwellTracking(): () => void {
  const sections = document.querySelectorAll<HTMLElement>('article[data-project-id]');
  if (!sections.length) return () => {};

  const activeStart = new Map<string, number>();
  const metaMap = new Map<string, { title: string; branch: string }>();

  sections.forEach((el) => {
    const id = el.dataset.projectId;
    if (!id) return;
    metaMap.set(id, {
      title: el.dataset.projectTitle || id,
      branch: el.dataset.projectBranch || 'main',
    });
  });

  const flushProject = (id: string, reason: string) => {
    const startedAt = activeStart.get(id);
    if (!startedAt) return;
    activeStart.delete(id);

    const durationSeconds = Number(((performance.now() - startedAt) / 1000).toFixed(2));
    if (durationSeconds < 0.5) return;

    const meta = metaMap.get(id);
    trackProjectDwell({
      project_id: id,
      project_title: meta?.title || id,
      branch: meta?.branch || 'main',
      duration_seconds: durationSeconds,
      flush_reason: reason,
    });
  };

  const flushAll = (reason: string) => {
    for (const id of Array.from(activeStart.keys())) {
      flushProject(id, reason);
    }
  };

  const observer = new IntersectionObserver(
    (entries) => {
      const now = performance.now();
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.projectId;
        if (!id) continue;

        if (entry.isIntersecting) {
          if (!activeStart.has(id)) {
            activeStart.set(id, now);
          }
        } else {
          flushProject(id, 'scroll_out');
        }
      }
    },
    { threshold: 0.45 }
  );

  sections.forEach((el) => observer.observe(el));

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      flushAll('tab_hidden');
    }
  };
  const onPageHide = () => flushAll('page_hide');

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', onPageHide);

  return () => {
    flushAll('cleanup');
    observer.disconnect();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pagehide', onPageHide);
  };
}

/**
 * 4. Project Link Click Tracking.
 */
export function setupProjectLinkTracking(): () => void {
  const onClick = (event: MouseEvent) => {
    const target = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>(
      '[data-project-link]'
    );
    if (!target) return;

    safeCapture('project_link_clicked', {
      project_id: target.dataset.projectId || 'unknown',
      project_title: target.dataset.projectTitle || 'unknown',
      link_type: target.dataset.linkType || 'live',
      destination_url: target.href,
    });
  };

  document.addEventListener('click', onClick);
  return () => document.removeEventListener('click', onClick);
}
