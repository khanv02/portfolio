import gsap from 'gsap';
import * as THREE from 'three';
import { getThemeColors } from './theme-colors';

export interface WorkflowController {
  setScene: (index: number, stepDir?: 1 | -1) => void;
  dispose: () => void;
}

const PARTICLE_COUNT = 1800;
const REST_PARTICLE_OPACITY = 0.26;
const CUBE_BOUND = 1.72;

interface SceneSample {
  positions: Float32Array;
  accents: Float32Array;
}

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleScenePoints(
  group: THREE.Group,
  count: number,
  seed: number,
  creamMaterials: Set<THREE.Material>
): SceneSample {
  group.updateMatrixWorld(true);

  const segments: Array<[number, number, number, number, number, number, number, number]> = [];
  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();

  const pushSeg = (p0: THREE.Vector3, p1: THREE.Vector3, accent: number, minLen = 0.0001) => {
    const len = p0.distanceTo(p1);
    if (len > minLen) {
      segments.push([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, accent, len]);
    }
  };

  group.traverse((obj) => {
    if (obj instanceof THREE.LineSegments) {
      const pos = obj.geometry.getAttribute('position');
      if (!pos) return;
      const accent = creamMaterials.has(obj.material as THREE.Material) ? 1 : 0;
      for (let i = 0; i + 1 < pos.count; i += 2) {
        va.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
        vb.fromBufferAttribute(pos, i + 1).applyMatrix4(obj.matrixWorld);
        pushSeg(va, vb, accent);
      }
    } else if (obj instanceof THREE.Mesh) {
      const pos = obj.geometry.getAttribute('position');
      if (!pos) return;
      const idx = obj.geometry.getIndex();
      const accent = creamMaterials.has(obj.material as THREE.Material) ? 1 : 0;
      const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
      for (let t = 0; t < triCount; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        va.fromBufferAttribute(pos, i0).applyMatrix4(obj.matrixWorld);
        vb.fromBufferAttribute(pos, i1).applyMatrix4(obj.matrixWorld);
        vc.fromBufferAttribute(pos, i2).applyMatrix4(obj.matrixWorld);
        pushSeg(va, vb, accent, 0.035);
        pushSeg(vb, vc, accent, 0.035);
        pushSeg(vc, va, accent, 0.035);
      }
    }
  });

  const positions = new Float32Array(count * 3);
  const accents = new Float32Array(count);
  if (!segments.length) {
    return { positions, accents };
  }

  const cumLen = new Float32Array(segments.length);
  let totalLen = 0;
  for (let i = 0; i < segments.length; i++) {
    totalLen += segments[i][7];
    cumLen[i] = totalLen;
  }

  const rng = createRng(seed);
  for (let i = 0; i < count; i++) {
    const u = ((i + 0.5) / count) * totalLen;
    let lo = 0;
    let hi = segments.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumLen[mid] < u) lo = mid + 1;
      else hi = mid;
    }
    const seg = segments[lo];
    const t = rng();
    positions[i * 3] = seg[0] + (seg[3] - seg[0]) * t;
    positions[i * 3 + 1] = seg[1] + (seg[4] - seg[1]) * t;
    positions[i * 3 + 2] = seg[2] + (seg[5] - seg[2]) * t;
    accents[i] = seg[6];
  }

  // Deterministic Fisher-Yates shuffle so morphing disperses naturally instead of coherent chunks
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    if (i === j) continue;
    const i3 = i * 3;
    const j3 = j * 3;
    const tx = positions[i3];
    const ty = positions[i3 + 1];
    const tz = positions[i3 + 2];
    positions[i3] = positions[j3];
    positions[i3 + 1] = positions[j3 + 1];
    positions[i3 + 2] = positions[j3 + 2];
    positions[j3] = tx;
    positions[j3 + 1] = ty;
    positions[j3 + 2] = tz;

    const ta = accents[i];
    accents[i] = accents[j];
    accents[j] = ta;
  }

  return { positions, accents };
}

/**
 * Isometric 3D wireframe cube & 3 morphing workflow scenes with hybrid particle dispersion.
 */
export function initWorkflowScene(canvas: HTMLCanvasElement): WorkflowController {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const pixelRatio = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(pixelRatio);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(6.2, 4.6, 6.2);
  camera.lookAt(0, -0.1, 0);

  let colors = getThemeColors();
  const root = new THREE.Group();
  scene.add(root);

  const cubeGeo = new THREE.BoxGeometry(3.8, 3.8, 3.8);
  const cubeEdges = new THREE.EdgesGeometry(cubeGeo);
  cubeGeo.dispose();
  const cubeMat = new THREE.LineBasicMaterial({
    color: colors.rust,
    transparent: true,
    opacity: 0.48,
  });
  root.add(new THREE.LineSegments(cubeEdges, cubeMat));

  // Isometric glowing floor grid (6x6 spanning [-1.8, 1.8] at y = -1.86)
  const gridVerts: number[] = [];
  const half = 1.8;
  const divs = 6;
  const step = (half * 2) / divs;
  for (let i = 0; i <= divs; i++) {
    const p = -half + i * step;
    gridVerts.push(-half, -1.86, p, half, -1.86, p);
    gridVerts.push(p, -1.86, -half, p, -1.86, half);
  }
  const floorGeo = new THREE.BufferGeometry();
  floorGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridVerts, 3));
  const floorMat = new THREE.LineBasicMaterial({
    color: colors.primary,
    transparent: true,
    opacity: 0.28,
  });
  root.add(new THREE.LineSegments(floorGeo, floorMat));

  // Scene 0: Layered planes + octahedron
  const scene0 = new THREE.Group();
  const planeMat = new THREE.LineBasicMaterial({
    color: colors.primary,
    transparent: true,
    opacity: 0.72,
  });
  for (let i = -1; i <= 1; i++) {
    const pGeo = new THREE.BoxGeometry(2.3, 0.08, 2.3);
    const eGeo = new THREE.EdgesGeometry(pGeo);
    pGeo.dispose();
    const mesh = new THREE.LineSegments(eGeo, planeMat);
    mesh.position.y = i * 0.75;
    scene0.add(mesh);
  }
  const coreOctGeo = new THREE.OctahedronGeometry(0.65, 0);
  const coreOctWire = new THREE.WireframeGeometry(coreOctGeo);
  coreOctGeo.dispose();
  const coreOctMat = new THREE.LineBasicMaterial({
    color: colors.cream,
    transparent: true,
    opacity: 0.9,
  });
  const coreOct = new THREE.LineSegments(coreOctWire, coreOctMat);
  scene0.add(coreOct);
  root.add(scene0);

  // Scene 1: Geodesic sphere + orbiters + radar rings
  const scene1 = new THREE.Group();
  const sphereGeo = new THREE.IcosahedronGeometry(0.82, 2);
  const sphereWire = new THREE.WireframeGeometry(sphereGeo);
  sphereGeo.dispose();
  const sphereMat = new THREE.LineBasicMaterial({
    color: colors.primary,
    transparent: true,
    opacity: 0.88,
  });
  const sphere = new THREE.LineSegments(sphereWire, sphereMat);
  sphere.position.y = 0.72;
  scene1.add(sphere);

  const orbiters = new THREE.Group();
  orbiters.position.y = 0.72;
  const orbiterBox = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  const orbiterGeo = new THREE.EdgesGeometry(orbiterBox);
  orbiterBox.dispose();
  const orbiterMat = new THREE.LineBasicMaterial({
    color: colors.cream,
    transparent: true,
    opacity: 0.95,
  });
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const node = new THREE.LineSegments(orbiterGeo, orbiterMat);
    node.position.set(Math.cos(angle) * 1.35, Math.sin(angle * 2) * 0.25, Math.sin(angle) * 1.35);
    orbiters.add(node);
  }
  scene1.add(orbiters);

  const ringMat = new THREE.LineBasicMaterial({
    color: colors.primary,
    transparent: true,
    opacity: 0.6,
  });
  const radarRingMat = new THREE.MeshBasicMaterial({
    color: colors.primary,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.55,
  });
  for (const r of [0.55, 1.0, 1.48]) {
    const rGeo = new THREE.RingGeometry(r - 0.015, r, 48);
    rGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(rGeo, radarRingMat);
    ring.position.y = -1.25;
    scene1.add(ring);
  }
  const baseDomeGeo = new THREE.IcosahedronGeometry(0.42, 1);
  const baseDomeWire = new THREE.WireframeGeometry(baseDomeGeo);
  baseDomeGeo.dispose();
  const baseDome = new THREE.LineSegments(baseDomeWire, ringMat);
  baseDome.position.y = -1.08;
  scene1.add(baseDome);
  scene1.visible = false;
  root.add(scene1);

  // Scene 2: Dual-path wireframe gates
  const scene2 = new THREE.Group();
  const gateBox = new THREE.BoxGeometry(0.85, 2.1, 0.85);
  const gateGeo = new THREE.EdgesGeometry(gateBox);
  gateBox.dispose();
  const gateLeftMat = new THREE.LineBasicMaterial({
    color: colors.primary,
    transparent: true,
    opacity: 0.85,
  });
  const gateLeft = new THREE.LineSegments(gateGeo, gateLeftMat);
  gateLeft.position.set(-0.78, 0, 0);
  const gateRightMat = new THREE.LineBasicMaterial({
    color: colors.cream,
    transparent: true,
    opacity: 0.85,
  });
  const gateRight = new THREE.LineSegments(gateGeo, gateRightMat);
  gateRight.position.set(0.78, 0, 0);
  scene2.add(gateLeft, gateRight);
  scene2.visible = false;
  root.add(scene2);

  const sceneGroups = [scene0, scene1, scene2];
  const sceneMaterials: Array<Array<{ mat: THREE.Material & { opacity: number }; baseOpacity: number }>> = [
    [
      { mat: planeMat, baseOpacity: 0.72 },
      { mat: coreOctMat, baseOpacity: 0.9 },
    ],
    [
      { mat: sphereMat, baseOpacity: 0.88 },
      { mat: orbiterMat, baseOpacity: 0.95 },
      { mat: ringMat, baseOpacity: 0.6 },
      { mat: radarRingMat, baseOpacity: 0.55 },
    ],
    [
      { mat: gateLeftMat, baseOpacity: 0.85 },
      { mat: gateRightMat, baseOpacity: 0.85 },
    ],
  ];

  const groupFactors = [1, 0, 0];
  const setGroupOpacity = (idx: number, factor: number) => {
    const clamped = Math.max(0, Math.min(1, factor));
    groupFactors[idx] = clamped;
    sceneGroups[idx].visible = clamped > 0.005;
    for (const entry of sceneMaterials[idx]) {
      entry.mat.opacity = entry.baseOpacity * clamped;
    }
  };

  // Sample edge targets while all 3 scenes sit at their rest pose (t = 0)
  const creamMaterials = new Set<THREE.Material>([coreOctMat, orbiterMat, gateRightMat]);
  const sceneSamples = [
    sampleScenePoints(scene0, PARTICLE_COUNT, 101, creamMaterials),
    sampleScenePoints(scene1, PARTICLE_COUNT, 202, creamMaterials),
    sampleScenePoints(scene2, PARTICLE_COUNT, 303, creamMaterials),
  ];

  // Precompute scatter vectors & ambient shimmer phases
  const scatterRng = createRng(909);
  const scatterDirs = new Float32Array(PARTICLE_COUNT * 3);
  const scatterRads = new Float32Array(PARTICLE_COUNT);
  const phases = new Float32Array(PARTICLE_COUNT);
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const theta = scatterRng() * Math.PI * 2;
    const z = scatterRng() * 2 - 1;
    const r = Math.sqrt(Math.max(0, 1 - z * z));
    scatterDirs[i * 3] = Math.cos(theta) * r;
    scatterDirs[i * 3 + 1] = z;
    scatterDirs[i * 3 + 2] = Math.sin(theta) * r;
    scatterRads[i] = 0.55 + scatterRng() * 0.6;
    phases[i] = scatterRng() * Math.PI * 2;
  }

  // Hybrid phosphor particle cloud
  const currentPositions = new Float32Array(sceneSamples[0].positions);
  const currentAccents = new Float32Array(sceneSamples[0].accents);
  const fromPositions = new Float32Array(sceneSamples[0].positions);
  const fromAccents = new Float32Array(sceneSamples[0].accents);

  const particleGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(currentPositions, 3);
  const accentAttr = new THREE.BufferAttribute(currentAccents, 1);
  particleGeo.setAttribute('position', posAttr);
  particleGeo.setAttribute('aAccent', accentAttr);
  particleGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const particleMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPrimary: { value: new THREE.Color(colors.primary) },
      uCream: { value: new THREE.Color(colors.cream) },
      uOpacity: { value: REST_PARTICLE_OPACITY },
      uBurst: { value: 0 },
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: /* glsl */ `
      attribute float aAccent;
      attribute float aPhase;
      uniform float uTime;
      uniform float uBurst;
      uniform float uPixelRatio;
      varying float vAccent;
      varying float vPhase;

      void main() {
        vAccent = aAccent;
        vPhase = aPhase;
        float amp = 0.022 + 0.018 * uBurst;
        vec3 shimmer = vec3(
          sin(uTime * 1.9 + aPhase),
          cos(uTime * 1.5 + aPhase * 1.3),
          sin(uTime * 1.7 - aPhase)
        ) * amp;
        vec4 mvPosition = modelViewMatrix * vec4(position + shimmer, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = (3.4 + 2.4 * uBurst) * uPixelRatio * (18.0 / max(1.0, -mvPosition.z));
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uPrimary;
      uniform vec3 uCream;
      uniform float uOpacity;
      uniform float uTime;
      varying float vAccent;
      varying float vPhase;

      void main() {
        float dist = length(gl_PointCoord - vec2(0.5));
        float circle = smoothstep(0.5, 0.08, dist);
        if (circle <= 0.01) discard;
        vec3 col = mix(uPrimary, uCream, clamp(vAccent, 0.0, 1.0));
        float flicker = 0.78 + 0.22 * sin(uTime * 2.4 + vPhase);
        gl_FragColor = vec4(col, circle * uOpacity * flicker);
      }
    `,
  });
  const particles = new THREE.Points(particleGeo, particleMat);
  root.add(particles);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let prevIndex = 0;
  let prevStartFactor = 1;
  let activeIndex = 0;
  let isMorphing = false;
  let morphDir: 1 | -1 = 1;
  const morphState = { progress: 1 };
  const spinState = { y: 0 };
  let morphTween: gsap.core.Tween | undefined;
  let spinTween: gsap.core.Tween | undefined;

  const updateMorph = () => {
    const p = morphState.progress;
    const smoothT = p * p * (3 - 2 * p);
    const burst = Math.sin(p * Math.PI);

    setGroupOpacity(prevIndex, prevStartFactor * Math.max(0, Math.min(1, 1 - p / 0.34)));
    setGroupOpacity(activeIndex, Math.max(0, Math.min(1, (p - 0.62) / 0.38)));

    particleMat.uniforms.uOpacity.value = REST_PARTICLE_OPACITY + 0.72 * Math.pow(burst, 0.72);
    particleMat.uniforms.uBurst.value = burst;

    const toPos = sceneSamples[activeIndex].positions;
    const toAcc = sceneSamples[activeIndex].accents;
    const swirl = burst * morphDir * 0.92;
    const cosS = Math.cos(swirl);
    const sinS = Math.sin(swirl);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const lx = fromPositions[i3] + (toPos[i3] - fromPositions[i3]) * smoothT;
      const ly = fromPositions[i3 + 1] + (toPos[i3 + 1] - fromPositions[i3 + 1]) * smoothT;
      const lz = fromPositions[i3 + 2] + (toPos[i3 + 2] - fromPositions[i3 + 2]) * smoothT;

      const rad = scatterRads[i] * burst;
      const sx = lx + scatterDirs[i3] * rad;
      const sy = ly + scatterDirs[i3 + 1] * rad;
      const sz = lz + scatterDirs[i3 + 2] * rad;

      const rx = sx * cosS - sz * sinS;
      const rz = sx * sinS + sz * cosS;

      currentPositions[i3] = Math.max(-CUBE_BOUND, Math.min(CUBE_BOUND, rx));
      currentPositions[i3 + 1] = Math.max(-CUBE_BOUND, Math.min(CUBE_BOUND, sy));
      currentPositions[i3 + 2] = Math.max(-CUBE_BOUND, Math.min(CUBE_BOUND, rz));
      currentAccents[i] = fromAccents[i] + (toAcc[i] - fromAccents[i]) * smoothT;
    }

    posAttr.needsUpdate = true;
    accentAttr.needsUpdate = true;
  };

  const finishMorph = () => {
    currentPositions.set(sceneSamples[activeIndex].positions);
    currentAccents.set(sceneSamples[activeIndex].accents);
    posAttr.needsUpdate = true;
    accentAttr.needsUpdate = true;

    for (let idx = 0; idx < sceneGroups.length; idx++) {
      setGroupOpacity(idx, idx === activeIndex ? 1 : 0);
    }

    particleMat.uniforms.uOpacity.value = REST_PARTICLE_OPACITY;
    particleMat.uniforms.uBurst.value = 0;
    isMorphing = false;
  };

  const setScene = (index: number, stepDir?: 1 | -1) => {
    const next = Math.max(0, Math.min(2, index));
    if (next === activeIndex && !isMorphing) return;

    const dir: 1 | -1 = stepDir ?? (next > activeIndex ? 1 : -1);
    fromPositions.set(currentPositions);
    fromAccents.set(currentAccents);

    prevIndex = activeIndex;
    prevStartFactor = groupFactors[prevIndex];
    activeIndex = next;
    morphDir = dir;

    morphTween?.kill();
    spinTween?.kill();

    if (reducedMotion) {
      finishMorph();
      return;
    }

    for (let idx = 0; idx < sceneGroups.length; idx++) {
      if (idx !== prevIndex && idx !== activeIndex) {
        setGroupOpacity(idx, 0);
      }
    }

    isMorphing = true;
    morphState.progress = 0;

    morphTween = gsap.to(morphState, {
      progress: 1,
      duration: 0.85,
      ease: 'power2.inOut',
      onUpdate: updateMorph,
      onComplete: finishMorph,
    });

    spinTween = gsap.to(spinState, {
      y: spinState.y + dir * (Math.PI / 4),
      duration: 0.85,
      ease: 'power3.out',
    });
  };

  const pointer = { x: 0, y: 0 };
  const drag = { active: false, moved: false, downX: 0, downY: 0, lastX: 0, lastY: 0, rotX: 0, rotY: 0 };
  canvas.classList.add('os-cursor-grab');

  const onPointerMove = (e: PointerEvent) => {
    pointer.x = (e.clientX / window.innerWidth - 0.5) * 0.35;
    pointer.y = (e.clientY / window.innerHeight - 0.5) * 0.25;
    if (drag.active) {
      if (!drag.moved && Math.hypot(e.clientX - drag.downX, e.clientY - drag.downY) >= 6) {
        drag.moved = true;
      }
      drag.rotY += (e.clientX - drag.lastX) * 0.008;
      drag.rotX = Math.max(-0.85, Math.min(0.85, drag.rotX + (e.clientY - drag.lastY) * 0.006));
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
    }
  };
  const onPointerDown = (e: PointerEvent) => {
    drag.active = true;
    drag.moved = false;
    drag.downX = e.clientX;
    drag.downY = e.clientY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    document.body.classList.add('os-cursor-grabbing');
  };
  const onPointerUp = () => {
    if (!drag.active) return;
    const wasClick = !drag.moved;
    drag.active = false;
    document.body.classList.remove('os-cursor-grabbing');
    if (wasClick) {
      canvas.dispatchEvent(new CustomEvent('workflow:step', { detail: { delta: 1 } }));
    }
  };
  const onPointerCancel = () => {
    if (!drag.active) return;
    drag.active = false;
    document.body.classList.remove('os-cursor-grabbing');
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);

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

  const syncTheme = () => {
    colors = getThemeColors();
    cubeMat.color.setHex(colors.rust);
    floorMat.color.setHex(colors.primary);
    planeMat.color.setHex(colors.primary);
    coreOctMat.color.setHex(colors.cream);
    sphereMat.color.setHex(colors.primary);
    orbiterMat.color.setHex(colors.cream);
    ringMat.color.setHex(colors.primary);
    radarRingMat.color.setHex(colors.primary);
    gateLeftMat.color.setHex(colors.primary);
    gateRightMat.color.setHex(colors.cream);
    (particleMat.uniforms.uPrimary.value as THREE.Color).setHex(colors.primary);
    (particleMat.uniforms.uCream.value as THREE.Color).setHex(colors.cream);
  };

  const themeObserver = new MutationObserver(syncTheme);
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
    particleMat.uniforms.uTime.value = t;

    root.rotation.y +=
      (Math.sin(t * 0.25) * 0.14 + pointer.x + drag.rotY + spinState.y - root.rotation.y) * 0.12;
    root.rotation.x += (pointer.y * 0.5 + drag.rotX - root.rotation.x) * 0.12;

    if (scene0.visible) {
      coreOct.rotation.y = t * 0.7;
      coreOct.rotation.x = t * 0.35;
    }
    if (scene1.visible) {
      sphere.rotation.y = t * 0.35;
      orbiters.rotation.y = -t * 0.55;
    }
    if (scene2.visible) {
      gateLeft.position.y = Math.sin(t * 1.1) * 0.15;
      gateRight.position.y = -Math.sin(t * 1.1) * 0.15;
    }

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

  return {
    setScene,
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      rafId = 0;
      morphTween?.kill();
      spinTween?.kill();
      observer.disconnect();
      visibilityObserver.disconnect();
      themeObserver.disconnect();
      document.body.classList.remove('os-cursor-grabbing');
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      root.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.LineSegments ||
          obj instanceof THREE.Points
        ) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      renderer.dispose();
    },
  };
}
