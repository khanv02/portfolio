import * as THREE from 'three';
import { getThemeColors } from './theme-colors';

/**
 * Ambient interactive particle field for the Hero section.
 */
export function initHeroParticles(canvas: HTMLCanvasElement): () => void {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.z = 12;

  const colors = getThemeColors();
  const count = 420;
  const positions = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 22;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 11;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 8;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const material = new THREE.PointsMaterial({
    color: colors.primary,
    size: 0.065,
    transparent: true,
    opacity: 0.55,
  });

  const points = new THREE.Points(geometry, material);
  scene.add(points);

  const pointer = { x: 0, y: 0 };
  const onPointerMove = (e: PointerEvent) => {
    pointer.x = (e.clientX / window.innerWidth - 0.5) * 0.8;
    pointer.y = (e.clientY / window.innerHeight - 0.5) * 0.5;
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    renderer.setSize(rect.width, rect.height, false);
    camera.aspect = rect.width / rect.height;
    camera.updateProjectionMatrix();
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  const themeObserver = new MutationObserver(() => {
    material.color.setHex(getThemeColors().primary);
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  let rafId = 0;
  let inView = true;
  let disposed = false;
  const startTime = performance.now();

  const animate = () => {
    if (disposed || !inView) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(animate);
    const t = (performance.now() - startTime) / 1000;
    points.rotation.y = t * 0.03 + pointer.x * 0.25;
    points.rotation.x = Math.sin(t * 0.2) * 0.05 - pointer.y * 0.2;
    renderer.render(scene, camera);
  };

  const startLoop = () => {
    if (!rafId && inView && !disposed) {
      animate();
    }
  };

  const visibilityObserver = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      if (!entry) return;
      inView = entry.isIntersecting;
      if (inView) {
        startLoop();
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    },
    { threshold: 0.01 }
  );
  visibilityObserver.observe(canvas);
  startLoop();

  return () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    rafId = 0;
    observer.disconnect();
    visibilityObserver.disconnect();
    themeObserver.disconnect();
    window.removeEventListener('pointermove', onPointerMove);
    geometry.dispose();
    material.dispose();
    renderer.dispose();
  };
}
