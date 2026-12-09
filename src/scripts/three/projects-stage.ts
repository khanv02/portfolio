import * as THREE from 'three';
import type { ProjectItem } from '../../data/types';
import { getThemeColors } from './theme-colors';

export type ProjectsViewMode = 'sphere' | 'index' | 'gallery';

export interface ProjectsStageController {
  setMode: (mode: ProjectsViewMode) => void;
  setActiveProject: (projectIndex: number) => void;
  stepGallery: (dir: number) => void;
  setPaused: (paused: boolean) => void;
  dispose: () => void;
}

export interface ProjectsStageOptions {
  projects: ProjectItem[];
  labelsRoot: HTMLElement | null;
  onOpenProject: (projectIndex: number) => void;
  onActiveChange: (projectIndex: number) => void;
}

const TILE_VERT = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TILE_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uBg;
  uniform vec3 uRust;
  uniform vec3 uPrimary;
  uniform vec3 uCream;
  uniform vec2 uHoverUv;
  uniform float uHoverStrength;
  uniform float uFullColor;
  uniform float uOpacity;

  varying vec2 vUv;

  float bayer4(vec2 p) {
    float x = mod(floor(p.x), 4.0);
    float y = mod(floor(p.y), 4.0);
    float idx = x + y * 4.0;
    if (idx < 0.5) return 0.0 / 16.0;
    if (idx < 1.5) return 8.0 / 16.0;
    if (idx < 2.5) return 2.0 / 16.0;
    if (idx < 3.5) return 10.0 / 16.0;
    if (idx < 4.5) return 12.0 / 16.0;
    if (idx < 5.5) return 4.0 / 16.0;
    if (idx < 6.5) return 14.0 / 16.0;
    if (idx < 7.5) return 6.0 / 16.0;
    if (idx < 8.5) return 3.0 / 16.0;
    if (idx < 9.5) return 11.0 / 16.0;
    if (idx < 10.5) return 1.0 / 16.0;
    if (idx < 11.5) return 9.0 / 16.0;
    if (idx < 12.5) return 15.0 / 16.0;
    if (idx < 13.5) return 7.0 / 16.0;
    if (idx < 14.5) return 13.0 / 16.0;
    return 5.0 / 16.0;
  }

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    float luma = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
    float dither = bayer4(gl_FragCoord.xy * 0.5);
    float q = clamp(luma + (dither - 0.5) * 0.34, 0.0, 1.0);

    vec3 crtCol = uCream;
    if (q < 0.18) crtCol = uBg;
    else if (q < 0.45) crtCol = uRust;
    else if (q < 0.76) crtCol = uPrimary;

    float spotDist = length((vUv - uHoverUv) * vec2(1.5, 1.0));
    float spot = uHoverStrength * (1.0 - smoothstep(0.16, 0.44, spotDist));
    float colorMix = clamp(max(uFullColor, spot), 0.0, 1.0);

    vec3 col = mix(crtCol, tex.rgb, colorMix);
    float scan = 0.94 + 0.06 * sin(gl_FragCoord.y * 1.6);
    gl_FragColor = vec4(col * scan, uOpacity);
  }
`;

const CLOUD_VERT = /* glsl */ `
  attribute float aTone;
  attribute float aSeed;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec3 uPrimary;
  uniform vec3 uRust;
  uniform vec3 uCream;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float drift = fract(aSeed * 0.3183 + uTime * 0.06);
    p.x += (drift - 0.5) * 0.9;
    p.y -= (drift - 0.5) * 0.46;
    p.z += sin(uTime * 1.4 + aSeed) * 0.22;

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = clamp((2.2 + 1.4 * abs(sin(aSeed))) * uPixelRatio, 1.5, 6.0);

    vColor = aTone < 0.45 ? uRust : (aTone < 0.85 ? uPrimary : uCream);
    vAlpha = 0.42 + 0.35 * sin(uTime * 3.0 + aSeed);
  }
`;

const CLOUD_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    gl_FragColor = vec4(vColor, clamp(vAlpha, 0.12, 0.85));
  }
`;

function getBgColor(): THREE.Color {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  return new THREE.Color(raw && raw.startsWith('#') ? raw : '#18130c');
}

function loadProjectTextures(
  projects: ProjectItem[],
  isDisposed: () => boolean
): THREE.CanvasTexture[] {
  return projects.map((project) => {
    const offscreen = document.createElement('canvas');
    offscreen.width = 640;
    offscreen.height = 400;
    const ctx = offscreen.getContext('2d');

    if (ctx) {
      ctx.fillStyle = '#16120d';
      ctx.fillRect(0, 0, 640, 400);
      ctx.strokeStyle = '#e29b45';
      ctx.lineWidth = 3;
      ctx.strokeRect(20, 20, 600, 360);
      ctx.fillStyle = '#efe1c2';
      ctx.font = 'bold 24px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(project.title.toUpperCase(), 320, 208);
    }

    const texture = new THREE.CanvasTexture(offscreen);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.colorSpace = THREE.SRGBColorSpace;

    if (project.image) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.addEventListener(
        'load',
        () => {
          if (isDisposed() || !ctx || img.naturalWidth <= 0) return;
          ctx.clearRect(0, 0, 640, 400);
          ctx.drawImage(img, 0, 0, 640, 400);
          texture.needsUpdate = true;
        },
        { once: true }
      );
      img.src = project.image;
    }

    return texture;
  });
}

function createTileMaterial(
  texture: THREE.Texture,
  bg: THREE.Color,
  colors: ReturnType<typeof getThemeColors>,
  fullColor = 0
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: TILE_VERT,
    fragmentShader: TILE_FRAG,
    transparent: true,
    depthWrite: true,
    uniforms: {
      uMap: { value: texture },
      uBg: { value: bg.clone() },
      uRust: { value: new THREE.Color(colors.rust) },
      uPrimary: { value: new THREE.Color(colors.primary) },
      uCream: { value: new THREE.Color(colors.cream) },
      uHoverUv: { value: new THREE.Vector2(0.5, 0.5) },
      uHoverStrength: { value: 0 },
      uFullColor: { value: fullColor },
      uOpacity: { value: 1 },
    },
  });
}

function createGalleryCloud(
  centerX: number,
  centerY: number,
  centerZ: number,
  count: number,
  material: THREE.ShaderMaterial
): { points: THREE.Points; geometry: THREE.BufferGeometry } {
  const pos = new Float32Array(count * 3);
  const tone = new Float32Array(count);
  const seed = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const t = (Math.random() - 0.5) * 4.6;
    const spread = Math.random() * 1.7;
    const angle = Math.random() * Math.PI * 2;
    const i3 = i * 3;
    pos[i3] = centerX + t * 1.1 + Math.cos(angle) * spread * 0.85;
    pos[i3 + 1] = centerY - t * 0.58 + Math.sin(angle) * spread * 0.72;
    pos[i3 + 2] = centerZ + (Math.random() - 0.5) * 2.2;
    tone[i] = Math.random();
    seed[i] = Math.random() * Math.PI * 2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('aTone', new THREE.BufferAttribute(tone, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  return { points: new THREE.Points(geometry, material), geometry };
}

/**
 * Full-bleed WebGL stage for /projects supporting 3 desktop modes:
 * - Sphere (default): 15 looping CRT-dithered tiles on a 3D spherical lattice with hover spotlight
 * - Index: large right-aligned CRT-dithered backdrop synchronized with the vertical title wheel
 * - Gallery: diagonal 3D card stack dissolving into amber particle clouds at both ends
 */
export function initProjectsStage(
  canvas: HTMLCanvasElement,
  options: ProjectsStageOptions
): ProjectsStageController {
  const { projects, labelsRoot, onOpenProject, onActiveChange } = options;
  const safeCount = Math.max(1, projects.length);

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const pixelRatio = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(pixelRatio);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 100);

  let disposed = false;
  let mode: ProjectsViewMode = 'sphere';
  let colors = getThemeColors();
  let bgColor = getBgColor();

  const textures = loadProjectTextures(projects, () => disposed);
  const tileGeo = new THREE.PlaneGeometry(2.5, 1.56);

  // 1. SPHERE GROUP (15 tiles = 3 projects looped 5 times around 3 latitude bands)
  const sphereGroup = new THREE.Group();
  const sphereRoot = new THREE.Group();
  sphereGroup.add(sphereRoot);
  scene.add(sphereGroup);

  interface SphereTile {
    mesh: THREE.Mesh;
    mat: THREE.ShaderMaterial;
    projectIndex: number;
    labelEl: HTMLButtonElement | null;
    hoverTarget: number;
  }

  const sphereTiles: SphereTile[] = [];
  const radius = 6.2;
  const lats = [-0.52, 0, 0.52];
  const cols = 5;

  if (labelsRoot) {
    labelsRoot.replaceChildren();
  }

  for (let row = 0; row < lats.length; row++) {
    const lat = lats[row];
    for (let col = 0; col < cols; col++) {
      const idx = row * cols + col;
      const projectIndex = idx % safeCount;
      const project = projects[projectIndex];
      const lon = ((col + (row % 2) * 0.5) / cols) * Math.PI * 2;

      const mat = createTileMaterial(textures[projectIndex], bgColor, colors, 0.28);
      const mesh = new THREE.Mesh(tileGeo, mat);
      const px = radius * Math.cos(lat) * Math.sin(lon);
      const py = radius * Math.sin(lat);
      const pz = radius * Math.cos(lat) * Math.cos(lon);
      mesh.position.set(px, py, pz);
      mesh.lookAt(px * 2, py * 2, pz * 2);
      mesh.userData.sphereTileIndex = idx;
      sphereRoot.add(mesh);

      let labelEl: HTMLButtonElement | null = null;
      if (labelsRoot && project) {
        labelEl = document.createElement('button');
        labelEl.type = 'button';
        labelEl.className =
          'pointer-events-auto absolute left-0 top-0 flex items-baseline gap-2 whitespace-nowrap text-left transition-opacity duration-75 cursor-pointer hover:text-[var(--amber)] focus:outline-none';
        const titleSpan = document.createElement('span');
        titleSpan.className = 'font-display text-xl text-[var(--cream)] drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] sm:text-2xl';
        titleSpan.textContent = project.title;

        const codeSpan = document.createElement('span');
        codeSpan.className = 'text-[11px] tracking-wider text-[var(--rust)]';
        codeSpan.textContent = project.index;

        labelEl.replaceChildren(titleSpan, codeSpan);
        labelEl.addEventListener('click', () => onOpenProject(projectIndex));
        labelsRoot.appendChild(labelEl);
      }

      sphereTiles.push({
        mesh,
        mat,
        projectIndex,
        labelEl,
        hoverTarget: 0,
      });
    }
  }

  // 2. INDEX BACKDROP PLANE
  const indexGroup = new THREE.Group();
  indexGroup.visible = false;
  scene.add(indexGroup);

  const indexGeo = new THREE.PlaneGeometry(6.6, 4.12);
  const indexMat = createTileMaterial(textures[0], bgColor, colors, 0.78);
  const indexPlane = new THREE.Mesh(indexGeo, indexMat);
  indexPlane.position.set(1.75, 0, 2.0);
  indexGroup.add(indexPlane);

  // 3. GALLERY DIAGONAL STACK + PARTICLE CLOUDS
  const galleryGroup = new THREE.Group();
  galleryGroup.visible = false;
  scene.add(galleryGroup);

  const galleryCardGeo = new THREE.PlaneGeometry(3.4, 2.125);
  const gallerySlots: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; slotOffset: number; projIdx: number }[] = [];
  for (let slot = -4; slot <= 4; slot++) {
    const mat = createTileMaterial(textures[0], bgColor, colors, 0);
    mat.depthWrite = false;
    const mesh = new THREE.Mesh(galleryCardGeo, mat);
    mesh.userData.gallerySlotIdx = slot + 4;
    galleryGroup.add(mesh);
    gallerySlots.push({ mesh, mat, slotOffset: slot, projIdx: 0 });
  }

  const cloudMat = new THREE.ShaderMaterial({
    vertexShader: CLOUD_VERT,
    fragmentShader: CLOUD_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uPrimary: { value: new THREE.Color(colors.primary) },
      uRust: { value: new THREE.Color(colors.rust) },
      uCream: { value: new THREE.Color(colors.cream) },
    },
  });
  const topCloud = createGalleryCloud(-4.1, 2.15, -1.5, 900, cloudMat);
  const bottomCloud = createGalleryCloud(4.1, -2.15, -1.5, 900, cloudMat);
  galleryGroup.add(topCloud.points, bottomCloud.points);

  // State & interactions
  let rotY = 0;
  let targetRotY = 0;
  let rotX = 0;
  let targetRotX = 0;
  let galleryScroll = 0;
  let galleryTarget = 0;
  let gallerySnapTimer: number | undefined;
  let lastReportedGalleryIdx = 0;

  const pointerNdc = new THREE.Vector2(-99, -99);
  const pointerTilt = { x: 0, y: 0 };
  const drag = { active: false, moved: 0, lastX: 0, lastY: 0 };
  const raycaster = new THREE.Raycaster();
  const tmpWorld = new THREE.Vector3();
  const labelLocalAnchor = new THREE.Vector3(0, -0.88, 0);

  let viewWidth = canvas.clientWidth || window.innerWidth;
  let viewHeight = canvas.clientHeight || window.innerHeight;

  const updateCursorStyle = (hoveringInteractive: boolean) => {
    if (drag.active) {
      canvas.style.cursor = '';
      return;
    }
    if (hoveringInteractive) {
      canvas.style.cursor = 'pointer';
    } else {
      canvas.style.cursor = '';
    }
  };

  const setMode = (nextMode: ProjectsViewMode) => {
    mode = nextMode;
    sphereGroup.visible = nextMode === 'sphere';
    indexGroup.visible = nextMode === 'index';
    galleryGroup.visible = nextMode === 'gallery';

    if (labelsRoot) {
      labelsRoot.classList.toggle('hidden', nextMode !== 'sphere');
    }

    canvas.classList.toggle('os-cursor-grab', nextMode !== 'index');
    if (nextMode === 'index') {
      canvas.style.cursor = 'default';
    }
  };
  setMode('sphere');

  const setActiveProject = (projectIndex: number) => {
    const safeIdx = ((projectIndex % safeCount) + safeCount) % safeCount;
    indexMat.uniforms.uMap.value = textures[safeIdx];
    indexMat.uniforms.uOpacity.value = 0.68;

    const currentMod = ((Math.round(galleryTarget) % safeCount) + safeCount) % safeCount;
    if (currentMod !== safeIdx) {
      const diff = safeIdx - currentMod;
      galleryTarget = Math.round(galleryTarget) + diff;
      lastReportedGalleryIdx = safeIdx;
    }
  };

  const snapGalleryNearest = () => {
    galleryTarget = Math.round(galleryTarget);
    const snappedIdx = ((galleryTarget % safeCount) + safeCount) % safeCount;
    if (snappedIdx !== lastReportedGalleryIdx) {
      lastReportedGalleryIdx = snappedIdx;
      onActiveChange(snappedIdx);
    }
  };

  const scrollGallery = (delta: number) => {
    galleryTarget += delta;
    if (gallerySnapTimer) window.clearTimeout(gallerySnapTimer);
    gallerySnapTimer = window.setTimeout(snapGalleryNearest, 110);

    const previewIdx = ((Math.round(galleryTarget) % safeCount) + safeCount) % safeCount;
    if (previewIdx !== lastReportedGalleryIdx) {
      lastReportedGalleryIdx = previewIdx;
      onActiveChange(previewIdx);
    }
  };

  const stepGallery = (dir: number) => {
    if (gallerySnapTimer) window.clearTimeout(gallerySnapTimer);
    galleryTarget = Math.round(galleryTarget) + dir;
    snapGalleryNearest();
  };

  const onPointerMove = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointerNdc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    pointerTilt.x = pointerNdc.x * 0.14;
    pointerTilt.y = pointerNdc.y * 0.1;

    if (drag.active) {
      const dx = e.clientX - drag.lastX;
      const dy = e.clientY - drag.lastY;
      drag.moved += Math.hypot(dx, dy);
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;

      if (mode === 'sphere') {
        targetRotY += dx * 0.0055;
        targetRotX = Math.max(-0.55, Math.min(0.55, targetRotX + dy * 0.004));
      } else if (mode === 'gallery') {
        scrollGallery(-dx * 0.006 - dy * 0.004);
      }
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 || mode === 'index') return;
    drag.active = true;
    drag.moved = 0;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    document.body.classList.add('os-cursor-grabbing');
  };

  const onPointerUp = () => {
    if (!drag.active) return;
    const wasClick = drag.moved < 6;
    drag.active = false;
    document.body.classList.remove('os-cursor-grabbing');
    if (!wasClick) return;

    raycaster.setFromCamera(pointerNdc, camera);
    if (mode === 'sphere') {
      const hits = raycaster.intersectObjects(
        sphereTiles.map((t) => t.mesh),
        false
      );
      for (const hit of hits) {
        hit.object.getWorldPosition(tmpWorld);
        if (tmpWorld.z > 0.6) {
          const tileIdx = hit.object.userData.sphereTileIndex as number;
          const tile = sphereTiles[tileIdx];
          if (tile) onOpenProject(tile.projectIndex);
          break;
        }
      }
    } else if (mode === 'gallery') {
      const hits = raycaster.intersectObjects(
        gallerySlots.map((s) => s.mesh),
        false
      );
      if (hits.length) {
        const slotIdx = hits[0].object.userData.gallerySlotIdx as number;
        const slot = gallerySlots[slotIdx];
        if (slot) {
          if (Math.abs(slot.slotOffset) < 0.5) {
            onOpenProject(slot.projIdx);
          } else {
            stepGallery(Math.round(slot.slotOffset));
          }
        }
      }
    }
  };

  const onPointerLeave = () => {
    pointerNdc.set(-99, -99);
    updateCursorStyle(false);
  };

  const onWheel = (e: WheelEvent) => {
    if (mode === 'index') return;
    if (document.querySelector('dialog[open]')) return;
    if (document.querySelector('[data-project-detail]:not(.hidden), [data-projects-overview]:not(.hidden)')) return;
    e.preventDefault();

    if (mode === 'sphere') {
      targetRotY += (e.deltaY + e.deltaX) * 0.0022;
    } else if (mode === 'gallery') {
      const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      scrollGallery(d * 0.0024);
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  const syncTheme = () => {
    colors = getThemeColors();
    bgColor = getBgColor();

    const updateTileColors = (mat: THREE.ShaderMaterial) => {
      mat.uniforms.uBg.value.copy(bgColor);
      mat.uniforms.uRust.value.setHex(colors.rust);
      mat.uniforms.uPrimary.value.setHex(colors.primary);
      mat.uniforms.uCream.value.setHex(colors.cream);
    };

    sphereTiles.forEach((t) => updateTileColors(t.mat));
    updateTileColors(indexMat);
    gallerySlots.forEach((s) => updateTileColors(s.mat));

    cloudMat.uniforms.uPrimary.value.setHex(colors.primary);
    cloudMat.uniforms.uRust.value.setHex(colors.rust);
    cloudMat.uniforms.uCream.value.setHex(colors.cream);
  };

  const themeObserver = new MutationObserver(syncTheme);
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    viewWidth = rect.width;
    viewHeight = rect.height;
    renderer.setSize(viewWidth, viewHeight, false);
    camera.aspect = viewWidth / viewHeight;
    camera.position.z = camera.aspect < 1 ? 13.8 : 10.2;
    indexPlane.position.x = camera.aspect < 1 ? 0 : 1.75;
    camera.updateProjectionMatrix();
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  let rafId = 0;
  let elapsed = 0;
  let paused = false;
  let lastNow = performance.now();

  const animate = () => {
    if (paused || disposed) return;
    rafId = requestAnimationFrame(animate);
    const now = performance.now();
    const dt = Math.min((now - lastNow) / 1000, 0.05);
    lastNow = now;
    elapsed += dt;

    if (mode === 'sphere') {
      if (!drag.active) {
        targetRotY += dt * 0.04;
      }
      rotY += (targetRotY - rotY) * 0.08;
      rotX += (targetRotX - rotX) * 0.08;
      sphereRoot.rotation.y = rotY + pointerTilt.x * 0.35;
      sphereRoot.rotation.x = rotX - pointerTilt.y * 0.25;
      sphereRoot.updateMatrixWorld(true);

      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(
        sphereTiles.map((t) => t.mesh),
        false
      );

      let hoveredTileIdx = -1;
      for (const hit of hits) {
        hit.object.getWorldPosition(tmpWorld);
        if (tmpWorld.z > 0.6 && hit.uv) {
          hoveredTileIdx = hit.object.userData.sphereTileIndex as number;
          const hoveredTile = sphereTiles[hoveredTileIdx];
          if (hoveredTile) {
            hoveredTile.mat.uniforms.uHoverUv.value.copy(hit.uv);
          }
          break;
        }
      }
      updateCursorStyle(hoveredTileIdx >= 0);

      for (let i = 0; i < sphereTiles.length; i++) {
        const tile = sphereTiles[i];
        tile.hoverTarget = i === hoveredTileIdx ? 1 : 0;
        const cur = tile.mat.uniforms.uHoverStrength.value as number;
        tile.mat.uniforms.uHoverStrength.value = cur + (tile.hoverTarget - cur) * 0.16;

        tile.mesh.getWorldPosition(tmpWorld);
        const frontOpacity = Math.max(0, Math.min(1, (tmpWorld.z - 1.4) / 2.4));
        tile.mat.uniforms.uOpacity.value = 0.25 + 0.75 * Math.max(0, (tmpWorld.z + 1.5) / 7.5);

        if (tile.labelEl) {
          if (frontOpacity <= 0.04) {
            tile.labelEl.style.opacity = '0';
            tile.labelEl.style.pointerEvents = 'none';
          } else {
            tmpWorld.copy(labelLocalAnchor).applyMatrix4(tile.mesh.matrixWorld);
            tmpWorld.project(camera);
            const sx = (tmpWorld.x * 0.5 + 0.5) * viewWidth;
            const sy = (-tmpWorld.y * 0.5 + 0.5) * viewHeight;
            tile.labelEl.style.transform = `translate(-50%, 0) translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
            tile.labelEl.style.opacity = frontOpacity.toFixed(2);
            tile.labelEl.style.pointerEvents = 'auto';
          }
        }
      }
    } else if (mode === 'index') {
      indexPlane.rotation.y += (pointerTilt.x * 0.22 - 0.12 - indexPlane.rotation.y) * 0.08;
      indexPlane.rotation.x += (-pointerTilt.y * 0.16 - indexPlane.rotation.x) * 0.08;
      const curOp = indexMat.uniforms.uOpacity.value as number;
      indexMat.uniforms.uOpacity.value = curOp + (0.94 - curOp) * 0.14;
    } else if (mode === 'gallery') {
      galleryScroll += (galleryTarget - galleryScroll) * 0.12;
      cloudMat.uniforms.uTime.value = elapsed;
      const baseRound = Math.round(galleryScroll);

      galleryGroup.rotation.y = pointerTilt.x * 0.12;
      galleryGroup.rotation.x = -pointerTilt.y * 0.08;

      for (let i = 0; i < gallerySlots.length; i++) {
        const slot = gallerySlots[i];
        const rawIdx = baseRound + (i - 4);
        const offset = rawIdx - galleryScroll;
        const projIdx = ((rawIdx % safeCount) + safeCount) % safeCount;

        slot.slotOffset = offset;
        slot.projIdx = projIdx;

        slot.mesh.position.set(offset * 1.45, -offset * 0.74, 2.7 - Math.abs(offset) * 1.15);
        slot.mesh.rotation.set(0.08, -0.34, 0);
        slot.mesh.renderOrder = 20 - Math.round(Math.abs(offset) * 2);

        const absOff = Math.abs(offset);
        slot.mat.uniforms.uMap.value = textures[projIdx];
        slot.mat.uniforms.uFullColor.value = Math.max(0.32, 1 - absOff * 0.68);
        slot.mat.uniforms.uOpacity.value = Math.max(0, 1 - Math.max(0, absOff - 1.35) * 0.55);
      }

      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(
        gallerySlots.map((s) => s.mesh),
        false
      );
      updateCursorStyle(hits.length > 0);
    }

    renderer.render(scene, camera);
  };
  animate();

  const setPaused = (nextPaused: boolean) => {
    if (disposed || nextPaused === paused) return;
    paused = nextPaused;
    if (paused) {
      cancelAnimationFrame(rafId);
      rafId = 0;
      drag.active = false;
      document.body.classList.remove('os-cursor-grabbing');
    } else {
      lastNow = performance.now();
      animate();
    }
  };

  return {
    setMode,
    setActiveProject,
    stepGallery,
    setPaused,
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (gallerySnapTimer) window.clearTimeout(gallerySnapTimer);
      observer.disconnect();
      themeObserver.disconnect();
      document.body.classList.remove('os-cursor-grabbing');
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      tileGeo.dispose();
      indexGeo.dispose();
      galleryCardGeo.dispose();
      topCloud.geometry.dispose();
      bottomCloud.geometry.dispose();
      cloudMat.dispose();
      sphereTiles.forEach((t) => t.mat.dispose());
      indexMat.dispose();
      gallerySlots.forEach((s) => s.mat.dispose());
      textures.forEach((tex) => tex.dispose());
      labelsRoot?.replaceChildren();
      renderer.dispose();
    },
  };
}
