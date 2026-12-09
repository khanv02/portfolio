import * as THREE from 'three';
import { getThemeColors } from './theme-colors';

export interface DesktopController {
  setActiveSpace: (space: string | null) => void;
  triggerScatterBurst: (space?: string | null, dissolve?: boolean) => void;
  dispose: () => void;
}

type SpaceKey = 'projects' | 'experience' | 'profile' | 'contact';

interface ParticleShell {
  points: THREE.Points;
  geometry: THREE.BufferGeometry;
  count: number;
  basePos: Float32Array;
  baseNormals: Float32Array;
  targetPos: Float32Array;
  targetNormals: Float32Array;
  pos: Float32Array;
  vel: Float32Array;
  scatter: Float32Array;
  seed: Float32Array;
  isDirty: boolean;
}

const SOLID_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const SOLID_FRAG = /* glsl */ `
  uniform vec3 uPrimary;
  uniform vec3 uRust;
  uniform vec3 uCream;
  uniform vec3 uRayOrigin;
  uniform vec3 uRayDir;
  uniform float uRevealRadius;
  uniform float uOpacity;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec3 toFrag = vWorldPos - uRayOrigin;
    float proj = dot(toFrag, uRayDir);
    float rayDist = length(toFrag - uRayDir * proj);
    float reveal = uRevealRadius > 0.01
      ? (1.0 - smoothstep(uRevealRadius * 0.48, uRevealRadius * 1.05, rayDist))
      : 0.0;

    vec3 n = normalize(vWorldNormal);
    vec3 lightDir = normalize(vec3(0.55, 0.75, 0.85));
    float ndotl = clamp(dot(n, lightDir), 0.0, 1.0);

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 2.5);

    vec3 litColor = mix(uRust * 0.65, uPrimary, ndotl) + uCream * rim * 0.45;
    float alpha = reveal * (0.24 + 0.30 * ndotl + 0.32 * rim) * uOpacity;

    gl_FragColor = vec4(litColor, alpha);
  }
`;

const WIRE_VERT = /* glsl */ `
  varying vec3 vWorldPos;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const WIRE_FRAG = /* glsl */ `
  uniform vec3 uPrimary;
  uniform vec3 uCream;
  uniform vec3 uRayOrigin;
  uniform vec3 uRayDir;
  uniform float uRevealRadius;
  uniform float uOpacity;

  varying vec3 vWorldPos;

  void main() {
    vec3 toFrag = vWorldPos - uRayOrigin;
    float proj = dot(toFrag, uRayDir);
    float rayDist = length(toFrag - uRayDir * proj);
    float reveal = uRevealRadius > 0.01
      ? (1.0 - smoothstep(uRevealRadius * 0.48, uRevealRadius * 1.05, rayDist))
      : 0.0;

    float alpha = mix(0.24, 0.92, reveal) * uOpacity;
    vec3 color = mix(uPrimary, uCream, 0.4 * reveal);
    gl_FragColor = vec4(color, alpha);
  }
`;

const PARTICLE_VERT = /* glsl */ `
  attribute vec3 aNormal;
  attribute float aScatter;
  attribute float aTone;
  attribute float aSeed;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uJitterScale;
  uniform vec3 uPrimary;
  uniform vec3 uRust;
  uniform vec3 uCream;

  varying vec3 vColor;
  varying float vScatter;

  void main() {
    float jitter = sin(uTime * 2.6 + aSeed) * 0.01 * uJitterScale;
    vec3 displaced = position + aNormal * jitter;
    vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp((2.8 + 1.8 * aScatter) * uPixelRatio, 2.0, 9.0);

    vec3 baseColor = aTone < 0.5 ? uRust : (aTone < 1.5 ? uPrimary : uCream);
    float flicker = 0.86 + 0.14 * sin(uTime * 6.0 + aSeed);
    vColor = baseColor * flicker;
    vScatter = aScatter;
  }
`;

const PARTICLE_FRAG = /* glsl */ `
  uniform float uAlphaScale;

  varying vec3 vColor;
  varying float vScatter;

  void main() {
    float alpha = mix(0.92, 0.42, vScatter) * uAlphaScale;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

function makePolygonShape(points: Array<[number, number]>): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();
  return shape;
}

function createCodeGlyphGeometries(): [
  THREE.ExtrudeGeometry,
  THREE.ExtrudeGeometry,
  THREE.ExtrudeGeometry,
] {
  const extrudeOptions: THREE.ExtrudeGeometryOptions = {
    depth: 0.12,
    bevelEnabled: false,
    curveSegments: 1,
  };

  const leftShape = makePolygonShape([
    [-0.67, 0],
    [-0.29, 0.34],
    [-0.2, 0.25],
    [-0.48, 0],
    [-0.2, -0.25],
    [-0.29, -0.34],
  ]);

  const slashShape = makePolygonShape([
    [-0.14, -0.38],
    [-0.02, -0.38],
    [0.14, 0.38],
    [0.02, 0.38],
  ]);

  const rightShape = makePolygonShape([
    [0.67, 0],
    [0.29, 0.34],
    [0.2, 0.25],
    [0.48, 0],
    [0.2, -0.25],
    [0.29, -0.34],
  ]);

  const leftGeo = new THREE.ExtrudeGeometry(leftShape, extrudeOptions);
  const slashGeo = new THREE.ExtrudeGeometry(slashShape, extrudeOptions);
  const rightGeo = new THREE.ExtrudeGeometry(rightShape, extrudeOptions);

  leftGeo.translate(0, 0, -0.06);
  slashGeo.translate(0, 0, -0.06);
  rightGeo.translate(0, 0, -0.06);

  return [leftGeo, slashGeo, rightGeo];
}

function createParticleShell(
  geometries: THREE.BufferGeometry[],
  count: number,
  material: THREE.ShaderMaterial,
  offsetMin: number,
  offsetMax: number
): ParticleShell {
  const tempGeos: THREE.BufferGeometry[] = [];
  const sources: THREE.BufferAttribute[] = [];
  const triStarts: number[] = [];
  let totalTris = 0;

  for (const g of geometries) {
    let sourceGeo = g;
    if (g.index) {
      sourceGeo = g.toNonIndexed();
      tempGeos.push(sourceGeo);
    }
    const posAttr = sourceGeo.getAttribute('position') as THREE.BufferAttribute;
    const tris = Math.floor(posAttr.count / 3);
    if (tris > 0) {
      sources.push(posAttr);
      triStarts.push(totalTris);
      totalTris += tris;
    }
  }

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();

  const cdf = new Float32Array(totalTris);
  let totalArea = 0;

  for (let s = 0; s < sources.length; s++) {
    const posAttr = sources[s];
    const tris = Math.floor(posAttr.count / 3);
    const start = triStarts[s];
    for (let t = 0; t < tris; t++) {
      const idx = t * 3;
      a.fromBufferAttribute(posAttr, idx);
      b.fromBufferAttribute(posAttr, idx + 1);
      c.fromBufferAttribute(posAttr, idx + 2);
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      const area = cross.crossVectors(ab, ac).length() * 0.5;
      totalArea += area;
      cdf[start + t] = totalArea;
    }
  }

  const basePos = new Float32Array(count * 3);
  const baseNormals = new Float32Array(count * 3);
  const pos = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3);
  const scatter = new Float32Array(count);
  const tone = new Float32Array(count);
  const seed = new Float32Array(count);

  const n = new THREE.Vector3();
  const p = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    const targetArea = Math.random() * totalArea;
    let lo = 0;
    let hi = totalTris - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < targetArea) lo = mid + 1;
      else hi = mid;
    }

    let sourceIdx = sources.length - 1;
    while (sourceIdx > 0 && lo < triStarts[sourceIdx]) {
      sourceIdx--;
    }

    const posAttr = sources[sourceIdx];
    const localTri = lo - triStarts[sourceIdx];
    const idx = localTri * 3;
    a.fromBufferAttribute(posAttr, idx);
    b.fromBufferAttribute(posAttr, idx + 1);
    c.fromBufferAttribute(posAttr, idx + 2);

    let r1 = Math.random();
    let r2 = Math.random();
    if (r1 + r2 > 1) {
      r1 = 1 - r1;
      r2 = 1 - r2;
    }

    ab.subVectors(b, a);
    ac.subVectors(c, a);
    n.crossVectors(ab, ac).normalize();

    p.copy(a).addScaledVector(ab, r1).addScaledVector(ac, r2);
    const offset = offsetMin + Math.random() * (offsetMax - offsetMin);
    p.addScaledVector(n, offset);

    const i3 = i * 3;
    basePos[i3] = p.x;
    basePos[i3 + 1] = p.y;
    basePos[i3 + 2] = p.z;

    pos[i3] = p.x;
    pos[i3 + 1] = p.y;
    pos[i3 + 2] = p.z;

    baseNormals[i3] = n.x;
    baseNormals[i3 + 1] = n.y;
    baseNormals[i3 + 2] = n.z;

    const roll = Math.random();
    tone[i] = roll < 0.25 ? 0 : roll < 0.72 ? 1 : 2;
    seed[i] = Math.random() * Math.PI * 2;
  }

  for (const tempGeo of tempGeos) {
    tempGeo.dispose();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('aNormal', new THREE.BufferAttribute(baseNormals, 3));
  geometry.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 1));
  geometry.setAttribute('aTone', new THREE.BufferAttribute(tone, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));

  const points = new THREE.Points(geometry, material);

  return {
    points,
    geometry,
    count,
    basePos,
    baseNormals,
    targetPos: basePos,
    targetNormals: baseNormals,
    pos,
    vel,
    scatter,
    seed,
    isDirty: false,
  };
}

interface StrokeSegment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  weight: number;
}

interface StrokeArc {
  cx: number;
  cy: number;
  r: number;
  a0: number;
  a1: number;
  weight: number;
}

function buildEmblemTargets(
  key: SpaceKey,
  count: number
): { pos: Float32Array; normals: Float32Array } {
  const segs: StrokeSegment[] = [];
  const arcs: StrokeArc[] = [];

  const addSeg = (ax: number, ay: number, bx: number, by: number, mult = 1) => {
    const len = Math.hypot(bx - ax, by - ay);
    if (len > 0) segs.push({ ax, ay, bx, by, weight: len * mult });
  };
  const addRect = (x: number, y: number, w: number, h: number, mult = 1) => {
    addSeg(x, y, x + w, y, mult);
    addSeg(x + w, y, x + w, y + h, mult);
    addSeg(x + w, y + h, x, y + h, mult);
    addSeg(x, y + h, x, y, mult);
  };
  const addCircle = (cx: number, cy: number, r: number, mult = 1) => {
    arcs.push({ cx, cy, r, a0: 0, a1: Math.PI * 2, weight: Math.PI * 2 * r * mult });
  };
  const addCubic = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
    steps = 14,
    mult = 1
  ) => {
    let px = x0;
    let py = y0;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const mt = 1 - t;
      const nx =
        mt * mt * mt * x0 + 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t * x3;
      const ny =
        mt * mt * mt * y0 + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t * y3;
      addSeg(px, py, nx, ny, mult);
      px = nx;
      py = ny;
    }
  };

  // Shared outer reticle ring & crosshair ticks
  addCircle(180, 180, 148, 0.72);
  addCircle(180, 180, 126, 0.25);
  addSeg(180, 16, 180, 36, 0.9);
  addSeg(180, 324, 180, 344, 0.9);
  addSeg(16, 180, 36, 180, 0.9);
  addSeg(324, 180, 344, 180, 0.9);

  if (key === 'projects') {
    addRect(88, 92, 124, 82, 1.1);
    addRect(118, 126, 128, 86, 1.3);
    addRect(134, 154, 96, 30, 0.9);
    addSeg(142, 178, 166, 162, 1.1);
    addSeg(166, 162, 186, 172, 1.1);
    addSeg(186, 172, 216, 158, 1.1);
    addRect(148, 162, 128, 88, 1.5);
    addRect(164, 192, 44, 40, 1.1);
    addCircle(186, 212, 10, 1.1);
    addSeg(218, 197, 260, 197, 0.9);
    addSeg(218, 208.5, 250, 208.5, 0.8);
    addSeg(218, 219.5, 256, 219.5, 0.8);
    addSeg(64, 180, 88, 180, 1.0);
    addSeg(276, 206, 300, 206, 1.0);
    addCircle(64, 180, 5, 1.1);
    addCircle(300, 206, 5, 1.1);
  } else if (key === 'experience') {
    addSeg(58, 180, 302, 180, 1.8);
    addSeg(126, 180, 154, 128, 1.4);
    addSeg(154, 128, 246, 128, 1.4);
    addSeg(126, 180, 154, 232, 1.4);
    addSeg(154, 232, 262, 232, 1.4);
    addSeg(246, 128, 268, 180, 0.85);
    addCircle(84, 180, 9, 1.5);
    addSeg(126, 165.86, 140.14, 180, 1.4);
    addSeg(140.14, 180, 126, 194.14, 1.4);
    addSeg(126, 194.14, 111.86, 180, 1.4);
    addSeg(111.86, 180, 126, 165.86, 1.4);
    addCircle(182, 128, 8.5, 1.4);
    addCircle(246, 128, 8.5, 1.4);
    addCircle(192, 232, 8.5, 1.4);
    addCircle(262, 232, 8.5, 1.4);
    addRect(258, 170, 20, 20, 1.8);
    addCircle(298, 180, 8, 1.3);
  } else if (key === 'profile') {
    addRect(142, 142, 76, 76, 1.5);
    addRect(154, 154, 52, 52, 1.1);
    addSeg(180, 162, 198, 180, 1.4);
    addSeg(198, 180, 180, 198, 1.4);
    addSeg(180, 198, 162, 180, 1.4);
    addSeg(162, 180, 180, 162, 1.4);
    addSeg(150, 150, 116, 116, 1.2);
    addSeg(210, 150, 244, 116, 1.2);
    addSeg(150, 210, 116, 244, 1.2);
    addSeg(210, 210, 244, 244, 1.2);
    addSeg(180, 116, 180, 138, 1.1);
    addSeg(180, 222, 180, 244, 1.1);
    addSeg(116, 180, 138, 180, 1.1);
    addSeg(222, 180, 244, 180, 1.1);
    addRect(82, 82, 38, 38, 1.3);
    addRect(240, 82, 38, 38, 1.3);
    addRect(82, 240, 38, 38, 1.3);
    addRect(240, 240, 38, 38, 1.3);
  } else {
    addRect(96, 130, 168, 108, 1.5);
    addSeg(96, 130, 180, 192, 1.5);
    addSeg(180, 192, 264, 130, 1.5);
    addSeg(96, 238, 152, 186, 1.2);
    addSeg(264, 238, 208, 186, 1.2);
    addCubic(142, 104, 164, 88, 196, 88, 218, 104, 14, 1.4);
    addCubic(124, 88, 156, 64, 204, 64, 236, 88, 16, 1.3);
    addCircle(180, 112, 5.5, 1.2);
    addRect(148, 254, 64, 18, 1.1);
  }

  let totalWeight = 0;
  for (const s of segs) totalWeight += s.weight;
  for (const a of arcs) totalWeight += a.weight;

  const pos = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const toWorld = 1.34 / 180;

  for (let i = 0; i < count; i++) {
    let pick = Math.random() * totalWeight;
    let sx = 180;
    let sy = 180;

    let picked = false;
    for (const s of segs) {
      if (pick <= s.weight) {
        const u = Math.random();
        sx = s.ax + (s.bx - s.ax) * u;
        sy = s.ay + (s.by - s.ay) * u;
        picked = true;
        break;
      }
      pick -= s.weight;
    }

    if (!picked) {
      for (const a of arcs) {
        if (pick <= a.weight || a === arcs[arcs.length - 1]) {
          const ang = a.a0 + Math.random() * (a.a1 - a.a0);
          sx = a.cx + Math.cos(ang) * a.r;
          sy = a.cy + Math.sin(ang) * a.r;
          break;
        }
        pick -= a.weight;
      }
    }

    const wx = (sx - 180) * toWorld + (Math.random() - 0.5) * 0.01;
    const wy = -(sy - 180) * toWorld + (Math.random() - 0.5) * 0.01;
    const wz = (Math.random() - 0.5) * 0.008;

    const len = Math.hypot(wx, wy, 0.25) || 1;
    const i3 = i * 3;
    pos[i3] = wx;
    pos[i3 + 1] = wy;
    pos[i3 + 2] = wz;

    normals[i3] = wx / len;
    normals[i3 + 1] = wy / len;
    normals[i3 + 2] = 0.25 / len;
  }

  return { pos, normals };
}

function applyMorphKick(shell: ParticleShell, strength: number): void {
  const { count, targetNormals, vel, seed } = shell;
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const s = seed[i];
    const kick = strength * (0.6 + 0.8 * Math.abs(Math.sin(s * 2.1)));
    vel[i3] += targetNormals[i3] * kick + Math.cos(s * 3.1) * 0.05;
    vel[i3 + 1] += targetNormals[i3 + 1] * kick + Math.sin(s * 2.7) * 0.05;
    vel[i3 + 2] += Math.sin(s) * 0.04;
  }
}

function applyScatterVelocity(
  shell: ParticleShell,
  biasX: number,
  biasY: number,
  dissolve: boolean
): void {
  const { count, targetPos, targetNormals, vel, seed } = shell;
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const bx = targetPos[i3];
    const by = targetPos[i3 + 1];
    const bz = targetPos[i3 + 2];
    const bLen = Math.hypot(bx, by, bz) || 1;
    const rx = bx / bLen;
    const ry = by / bLen;
    const rz = bz / bLen;

    const nx = targetNormals[i3];
    const ny = targetNormals[i3 + 1];
    const nz = targetNormals[i3 + 2];
    const s = seed[i];

    if (dissolve) {
      const impulse = 0.24 + 0.34 * Math.abs(Math.sin(s * 1.7));
      const swirlX = Math.cos(s * 3.1) * 0.14;
      const swirlY = Math.sin(s * 2.7) * 0.14;
      const zBoost = 0.08 + 0.18 * Math.abs(Math.cos(s * 2.1));

      vel[i3] += (rx * 0.65 + nx * 0.35) * impulse + biasX * 0.22 + swirlX;
      vel[i3 + 1] += (ry * 0.65 + ny * 0.35) * impulse + biasY * 0.22 + swirlY;
      vel[i3 + 2] += (rz * 0.65 + nz * 0.35) * impulse + zBoost;
    } else {
      const swirlX = Math.cos(s * 2.3) * 0.08;
      const swirlY = Math.sin(s * 1.9) * 0.08;
      const impulse = 0.14 + 0.1 * Math.abs(Math.sin(s));

      vel[i3] += nx * impulse + biasX * 0.12 + swirlX;
      vel[i3 + 1] += ny * impulse + biasY * 0.12 + swirlY;
      vel[i3 + 2] += nz * impulse + Math.cos(s) * 0.07;
    }
  }
}

function resetParticleShell(shell: ParticleShell): void {
  shell.pos.set(shell.targetPos);
  shell.vel.fill(0);
  shell.scatter.fill(0);
  shell.isDirty = false;
  shell.geometry.attributes.position.needsUpdate = true;
  shell.geometry.attributes.aScatter.needsUpdate = true;
}

function updateParticleShell(
  shell: ParticleShell,
  matrixWorld: THREE.Matrix4,
  rayOrigin: THREE.Vector3,
  rayDir: THREE.Vector3,
  revealRadius: number,
  repelRadius: number,
  burstEnergy: number,
  dissolving: boolean,
  invMatrix: THREE.Matrix4,
  localOrigin: THREE.Vector3,
  localDir: THREE.Vector3
) {
  const canRepel = !dissolving && revealRadius > 0.02;
  if (!dissolving && !canRepel && burstEnergy <= 0.001 && !shell.isDirty) {
    return;
  }

  invMatrix.copy(matrixWorld).invert();
  localOrigin.copy(rayOrigin).applyMatrix4(invMatrix);
  localDir.copy(rayDir).transformDirection(invMatrix).normalize();

  const lox = localOrigin.x;
  const loy = localOrigin.y;
  const loz = localOrigin.z;
  const ldx = localDir.x;
  const ldy = localDir.y;
  const ldz = localDir.z;

  const { count, targetPos, targetNormals, pos, vel, scatter, geometry } = shell;
  const spring = dissolving ? 0 : 0.16 * (1 - burstEnergy * 0.82);
  const damping = dissolving ? 0.955 : 0.76 + burstEnergy * 0.16;
  let maxMotion = 0;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const bx = targetPos[i3];
    const by = targetPos[i3 + 1];
    const bz = targetPos[i3 + 2];
    const nx = targetNormals[i3];
    const ny = targetNormals[i3 + 1];
    const nz = targetNormals[i3 + 2];

    let tx = bx;
    let ty = by;
    let tz = bz;

    if (canRepel) {
      const rx = bx - lox;
      const ry = by - loy;
      const rz = bz - loz;
      const proj = rx * ldx + ry * ldy + rz * ldz;
      const px = rx - ldx * proj;
      const py = ry - ldy * proj;
      const pz = rz - ldz * proj;
      const dist = Math.hypot(px, py, pz);

      if (dist < repelRadius) {
        const norm = 1 - dist / repelRadius;
        const push = norm * norm * 1.15;
        let dirX: number;
        let dirY: number;
        let dirZ: number;
        if (dist > 0.0001) {
          dirX = px / dist;
          dirY = py / dist;
          dirZ = pz / dist;
        } else {
          dirX = ny !== 0 ? -ny : 1;
          dirY = nx;
          dirZ = 0;
        }
        tx += dirX * push + nx * norm * 0.24;
        ty += dirY * push + ny * norm * 0.24;
        tz += dirZ * push + nz * norm * 0.24;
      }
    }

    vel[i3] = (vel[i3] + (tx - pos[i3]) * spring) * damping;
    vel[i3 + 1] = (vel[i3 + 1] + (ty - pos[i3 + 1]) * spring) * damping;
    vel[i3 + 2] = (vel[i3 + 2] + (tz - pos[i3 + 2]) * spring) * damping;

    pos[i3] += vel[i3];
    pos[i3 + 1] += vel[i3 + 1];
    pos[i3 + 2] += vel[i3 + 2];

    const disp = Math.hypot(pos[i3] - bx, pos[i3 + 1] - by, pos[i3 + 2] - bz);
    scatter[i] = Math.min(1, disp / 0.85);
    const vMax = Math.max(Math.abs(vel[i3]), Math.abs(vel[i3 + 1]), Math.abs(vel[i3 + 2]));
    if (disp > maxMotion) maxMotion = disp;
    if (vMax > maxMotion) maxMotion = vMax;
  }

  if (!dissolving && !canRepel && burstEnergy <= 0.001 && maxMotion < 0.0012) {
    resetParticleShell(shell);
    return;
  }

  shell.isDirty = true;
  geometry.attributes.position.needsUpdate = true;
  geometry.attributes.aScatter.needsUpdate = true;
}

/**
 * Interactive 3D centerpiece for the 4-corner desktop home page (/).
 * Surface-clinging noise particles hug both the outer icosahedron and inner </>
 * emblem, scattering under the cursor to reveal crisp wireframe and lit facets.
 */
export function initDesktopScene(canvas: HTMLCanvasElement): DesktopController {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const pixelRatio = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(pixelRatio);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(0, 0, 7.5);

  let colors = getThemeColors();

  const root = new THREE.Group();
  scene.add(root);

  const coreGroup = new THREE.Group();
  root.add(coreGroup);

  const codeGlyphGroup = new THREE.Group();
  root.add(codeGlyphGroup);

  const rayOrigin = new THREE.Vector3(0, 0, 10);
  const rayDir = new THREE.Vector3(0, 0, -1);

  const baseGeo = new THREE.IcosahedronGeometry(1.36, 2);
  baseGeo.computeVertexNormals();

  const solidMat = new THREE.ShaderMaterial({
    vertexShader: SOLID_VERT,
    fragmentShader: SOLID_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uPrimary: { value: new THREE.Color(colors.primary) },
      uRust: { value: new THREE.Color(colors.rust) },
      uCream: { value: new THREE.Color(colors.cream) },
      uRayOrigin: { value: rayOrigin },
      uRayDir: { value: rayDir },
      uRevealRadius: { value: 0 },
      uOpacity: { value: 1 },
    },
  });
  const solidCore = new THREE.Mesh(baseGeo, solidMat);
  coreGroup.add(solidCore);

  const wireGeo = new THREE.WireframeGeometry(baseGeo);
  const wireMat = new THREE.ShaderMaterial({
    vertexShader: WIRE_VERT,
    fragmentShader: WIRE_FRAG,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uPrimary: { value: new THREE.Color(colors.primary) },
      uCream: { value: new THREE.Color(colors.cream) },
      uRayOrigin: { value: rayOrigin },
      uRayDir: { value: rayDir },
      uRevealRadius: { value: 0 },
      uOpacity: { value: 1 },
    },
  });
  const wireCore = new THREE.LineSegments(wireGeo, wireMat);
  wireCore.scale.setScalar(1.004);
  coreGroup.add(wireCore);

  const glyphGeos = createCodeGlyphGeometries();
  for (const geo of glyphGeos) {
    geo.scale(1.05, 1.05, 1.0);
  }
  const glyphFillPrimaryMat = new THREE.MeshBasicMaterial({
    color: colors.primary,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const glyphFillRustMat = new THREE.MeshBasicMaterial({
    color: colors.rust,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const glyphEdgeMat = new THREE.LineBasicMaterial({
    color: colors.cream,
    transparent: true,
    opacity: 0.58,
  });

  const glyphEdgeGeos: THREE.EdgesGeometry[] = [];
  glyphGeos.forEach((geo, idx) => {
    const fillMat = idx === 1 ? glyphFillRustMat : glyphFillPrimaryMat;
    codeGlyphGroup.add(new THREE.Mesh(geo, fillMat));

    const edgeGeo = new THREE.EdgesGeometry(geo);
    glyphEdgeGeos.push(edgeGeo);
    codeGlyphGroup.add(new THREE.LineSegments(edgeGeo, glyphEdgeMat));
  });

  const pMat = new THREE.ShaderMaterial({
    vertexShader: PARTICLE_VERT,
    fragmentShader: PARTICLE_FRAG,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uJitterScale: { value: 1 },
      uPrimary: { value: new THREE.Color(colors.primary) },
      uRust: { value: new THREE.Color(colors.rust) },
      uCream: { value: new THREE.Color(colors.cream) },
      uAlphaScale: { value: 1 },
    },
  });

  const sphereShell = createParticleShell([baseGeo], 3000, pMat, 0.02, 0.042);
  coreGroup.add(sphereShell.points);

  const emblemTargets: Record<SpaceKey, { pos: Float32Array; normals: Float32Array }> = {
    projects: buildEmblemTargets('projects', sphereShell.count),
    experience: buildEmblemTargets('experience', sphereShell.count),
    profile: buildEmblemTargets('profile', sphereShell.count),
    contact: buildEmblemTargets('contact', sphereShell.count),
  };

  const glyphShell = createParticleShell(glyphGeos, 520, pMat, 0.01, 0.024);
  codeGlyphGroup.add(glyphShell.points);

  const scanRingGeo = new THREE.RingGeometry(1.5, 1.53, 64);
  scanRingGeo.rotateX(Math.PI / 2);
  const scanRingMat = new THREE.MeshBasicMaterial({
    color: colors.cream,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.2,
  });
  const scanRing = new THREE.Mesh(scanRingGeo, scanRingMat);
  root.add(scanRing);

  let targetRotX = 0;
  let targetRotY = 0;
  let hasActiveSpace = false;
  let cursorActive = false;
  let revealRadius = 0;

  const pointer = { x: 0, y: 0 };
  const targetNdc = new THREE.Vector2(0, 0);
  const smoothNdc = new THREE.Vector2(0, 0);
  const raycaster = new THREE.Raycaster();
  const invMatrix = new THREE.Matrix4();
  const localOrigin = new THREE.Vector3();
  const localDir = new THREE.Vector3();
  const centerWorldPos = new THREE.Vector3();
  const tmpScale = new THREE.Vector3();

  const onPointerMove = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    pointer.x = ndcX * 0.2;
    pointer.y = -ndcY * 0.16;

    targetNdc.set(ndcX, ndcY);
    if (!cursorActive) {
      smoothNdc.copy(targetNdc);
    }
    cursorActive = true;
  };
  const onPointerLeave = () => {
    cursorActive = false;
  };

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('pointerleave', onPointerLeave);

  let activeSpaceKey: SpaceKey | null = null;
  let emblemScale = 1;

  const setActiveSpace = (space: string | null) => {
    let nextKey: SpaceKey | null = null;
    if (space === 'projects') nextKey = 'projects';
    else if (space === 'experience') nextKey = 'experience';
    else if (space === 'profile') nextKey = 'profile';
    else if (space === 'contact') nextKey = 'contact';

    if (nextKey === activeSpaceKey) return;
    activeSpaceKey = nextKey;
    hasActiveSpace = Boolean(nextKey);

    if (nextKey) {
      const tData = emblemTargets[nextKey];
      sphereShell.targetPos = tData.pos;
      sphereShell.targetNormals = tData.normals;
      sphereShell.isDirty = true;
      applyMorphKick(sphereShell, 0.16);
      targetRotX = 0;
      targetRotY = 0;
    } else {
      sphereShell.targetPos = sphereShell.basePos;
      sphereShell.targetNormals = sphereShell.baseNormals;
      sphereShell.isDirty = true;
      applyMorphKick(sphereShell, 0.09);
      targetRotX = 0;
      targetRotY = 0;
    }
  };

  const syncTheme = () => {
    colors = getThemeColors();

    solidMat.uniforms.uPrimary.value.setHex(colors.primary);
    solidMat.uniforms.uRust.value.setHex(colors.rust);
    solidMat.uniforms.uCream.value.setHex(colors.cream);

    wireMat.uniforms.uPrimary.value.setHex(colors.primary);
    wireMat.uniforms.uCream.value.setHex(colors.cream);

    pMat.uniforms.uPrimary.value.setHex(colors.primary);
    pMat.uniforms.uRust.value.setHex(colors.rust);
    pMat.uniforms.uCream.value.setHex(colors.cream);

    glyphFillPrimaryMat.color.setHex(colors.primary);
    glyphFillRustMat.color.setHex(colors.rust);
    glyphEdgeMat.color.setHex(colors.cream);

    scanRingMat.color.setHex(colors.cream);
  };

  const themeObserver = new MutationObserver(syncTheme);
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    renderer.setSize(rect.width, rect.height, false);
    camera.aspect = rect.width / rect.height;
    camera.updateProjectionMatrix();

    const visibleHeight = 2 * 7.5 * Math.tan((38 * Math.PI) / 360);
    const sampleEmblem = document.querySelector<HTMLElement>('[data-orbit-emblem]');
    const svgPx = sampleEmblem?.offsetWidth || (window.innerWidth >= 640 ? 440 : 380);
    emblemScale = (svgPx / rect.height) * visibleHeight / 2.68;
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  let rafId = 0;
  let elapsed = 0;
  let burstEnergy = 0;
  let dissolving = false;
  let dissolveProgress = 0;
  let spaceFocus = 0;
  let coreRotY = 0;
  let lastNow = performance.now();

  const triggerScatterBurst = (space?: string | null, dissolve = false) => {
    burstEnergy = 1;
    if (dissolve) {
      dissolving = true;
      dissolveProgress = 0;
    }

    let biasX = 0;
    let biasY = 0;
    if (space === 'projects') {
      biasX = -0.32;
      biasY = 0.28;
    } else if (space === 'experience') {
      biasX = 0.32;
      biasY = 0.28;
    } else if (space === 'profile') {
      biasX = -0.32;
      biasY = -0.28;
    } else if (space === 'contact') {
      biasX = 0.32;
      biasY = -0.28;
    }

    applyScatterVelocity(sphereShell, biasX, biasY, dissolve);
    applyScatterVelocity(glyphShell, biasX * 0.8, biasY * 0.8, dissolve);
    sphereShell.isDirty = true;
    glyphShell.isDirty = true;
  };

  const onPageShow = (e: PageTransitionEvent) => {
    if (e.persisted) {
      lastNow = performance.now();
      dissolving = false;
      dissolveProgress = 0;
      burstEnergy = 0;
      spaceFocus = 0;
      coreRotY = 0;
      activeSpaceKey = null;
      hasActiveSpace = false;
      sphereShell.targetPos = sphereShell.basePos;
      sphereShell.targetNormals = sphereShell.baseNormals;
      camera.position.z = 7.5;
      solidMat.uniforms.uOpacity.value = 1;
      wireMat.uniforms.uOpacity.value = 1;
      pMat.uniforms.uAlphaScale.value = 1;
      glyphShell.points.visible = true;
      resetParticleShell(sphereShell);
      resetParticleShell(glyphShell);
    }
  };
  window.addEventListener('pageshow', onPageShow);

  const animate = () => {
    rafId = requestAnimationFrame(animate);
    const now = performance.now();
    const dt = Math.min((now - lastNow) / 1000, 0.05);
    lastNow = now;
    elapsed += dt;
    const t = elapsed;
    burstEnergy = Math.max(0, burstEnergy - dt * 1.85);
    if (dissolving) {
      dissolveProgress = Math.min(1, dissolveProgress + dt / 0.52);
    }
    spaceFocus += ((hasActiveSpace && !dissolving ? 1 : 0) - spaceFocus) * 0.1;
    const geoFade = dissolving ? Math.max(0, 1 - dissolveProgress * 2.4) : 1;
    const globeFade = geoFade * (1 - spaceFocus);
    const glyphVisFactor = globeFade;
    const particleFade = dissolving
      ? dissolveProgress < 0.62
        ? 1
        : Math.max(0, 1 - (dissolveProgress - 0.62) / 0.38)
      : 1;

    const tiltWeight = hasActiveSpace ? 0 : 0.4;
    const rotLerp = hasActiveSpace ? 0.22 : 0.08;
    root.rotation.x += (targetRotX + pointer.y * tiltWeight - root.rotation.x) * rotLerp;
    root.rotation.y += (targetRotY + pointer.x * tiltWeight - root.rotation.y) * rotLerp;

    if (hasActiveSpace) {
      if (coreRotY > Math.PI) coreRotY -= Math.PI * 2;
      if (coreRotY < -Math.PI) coreRotY += Math.PI * 2;
      coreRotY += (0 - coreRotY) * 0.22;
      coreGroup.rotation.x += (0 - coreGroup.rotation.x) * 0.22;
      if (Math.abs(coreRotY) < 0.0005) coreRotY = 0;
      if (Math.abs(coreGroup.rotation.x) < 0.0005) coreGroup.rotation.x = 0;
      if (Math.abs(root.rotation.x) < 0.0005) root.rotation.x = 0;
      if (Math.abs(root.rotation.y) < 0.0005) root.rotation.y = 0;
    } else {
      coreRotY = (coreRotY + dt * 0.14) % (Math.PI * 2);
      coreGroup.rotation.x = Math.sin(t * 0.25) * 0.08;
    }
    coreGroup.rotation.y = coreRotY;

    codeGlyphGroup.rotation.y = Math.sin(t * 0.65) * 0.28;
    codeGlyphGroup.rotation.x = Math.cos(t * 0.5) * 0.08;
    codeGlyphGroup.position.y = Math.sin(t * 1.2) * 0.04;

    const targetReveal = cursorActive ? 0.78 : 0.0;
    revealRadius += (targetReveal - revealRadius) * 0.14;
    smoothNdc.lerp(targetNdc, 0.22);

    root.updateMatrixWorld(true);

    raycaster.setFromCamera(smoothNdc, camera);
    rayOrigin.copy(raycaster.ray.origin);
    rayDir.copy(raycaster.ray.direction);

    const effectiveReveal = Math.max(revealRadius, burstEnergy * 2.1);
    solidMat.uniforms.uRevealRadius.value = effectiveReveal;
    solidMat.uniforms.uOpacity.value = globeFade;
    wireMat.uniforms.uRevealRadius.value = effectiveReveal;
    wireMat.uniforms.uOpacity.value = globeFade;
    pMat.uniforms.uTime.value = t;
    pMat.uniforms.uAlphaScale.value = particleFade;
    pMat.uniforms.uJitterScale.value += ((hasActiveSpace ? 0.25 : 1) - pMat.uniforms.uJitterScale.value) * 0.14;

    codeGlyphGroup.getWorldPosition(centerWorldPos);
    const centerDist = raycaster.ray.distanceToPoint(centerWorldPos);
    const glyphHighlight = cursorActive ? Math.max(0, 1 - centerDist / 1.55) : 0;

    glyphFillPrimaryMat.opacity +=
      ((0.24 + 0.48 * glyphHighlight) * glyphVisFactor - glyphFillPrimaryMat.opacity) * 0.18;
    glyphFillRustMat.opacity +=
      ((0.3 + 0.5 * glyphHighlight) * glyphVisFactor - glyphFillRustMat.opacity) * 0.18;
    glyphEdgeMat.opacity +=
      ((0.58 + 0.42 * glyphHighlight) * glyphVisFactor - glyphEdgeMat.opacity) * 0.18;
    glyphShell.points.visible = dissolving || spaceFocus < 0.85;

    const repelRadius = revealRadius * 1.12;
    const sphereRepelRadius = hasActiveSpace
      ? (revealRadius * 1.05) / Math.max(0.5, coreGroup.scale.x)
      : repelRadius;
    updateParticleShell(
      sphereShell,
      coreGroup.matrixWorld,
      rayOrigin,
      rayDir,
      revealRadius,
      sphereRepelRadius,
      burstEnergy,
      dissolving,
      invMatrix,
      localOrigin,
      localDir
    );
    updateParticleShell(
      glyphShell,
      codeGlyphGroup.matrixWorld,
      rayOrigin,
      rayDir,
      revealRadius,
      repelRadius,
      burstEnergy,
      dissolving,
      invMatrix,
      localOrigin,
      localDir
    );

    if (dissolving) {
      camera.position.z = 7.5 - dissolveProgress * 1.15;
    }

    scanRing.position.y = Math.sin(t * 1.1) * 1.08;
    scanRing.scale.setScalar(
      dissolving ? 1 + dissolveProgress * 0.65 : 1 + burstEnergy * 0.32
    );
    const targetRingOpacity = Math.min(0.85, (hasActiveSpace ? 0.55 : 0.2) + burstEnergy * 0.55) * globeFade;
    scanRingMat.opacity += (targetRingOpacity - scanRingMat.opacity) * 0.14;

    const targetCoreScale = hasActiveSpace ? emblemScale : 1;
    tmpScale.set(targetCoreScale, targetCoreScale, targetCoreScale);
    coreGroup.scale.lerp(tmpScale, hasActiveSpace ? 0.22 : 0.1);
    const glyphScale = hasActiveSpace ? 1.06 : 1;
    tmpScale.set(glyphScale, glyphScale, glyphScale);
    codeGlyphGroup.scale.lerp(tmpScale, 0.08);

    renderer.render(scene, camera);
  };
  animate();

  return {
    setActiveSpace,
    triggerScatterBurst,
    dispose: () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      themeObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pageshow', onPageShow);
      baseGeo.dispose();
      solidMat.dispose();
      wireGeo.dispose();
      wireMat.dispose();
      for (const geo of glyphGeos) geo.dispose();
      for (const edgeGeo of glyphEdgeGeos) edgeGeo.dispose();
      glyphFillPrimaryMat.dispose();
      glyphFillRustMat.dispose();
      glyphEdgeMat.dispose();
      sphereShell.geometry.dispose();
      glyphShell.geometry.dispose();
      pMat.dispose();
      scanRingGeo.dispose();
      scanRingMat.dispose();
      renderer.dispose();
    },
  };
}
