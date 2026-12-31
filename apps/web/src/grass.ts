// Tall grass in WebGL. It leans in the wind, and parts around the pointer.
import * as THREE from "three";

const cursorRadius = 0.7,
  windStrength = 0.75,
  tuftiness = 0.3,
  bladeCount = 42000;
const palette = { base: "#0f3a26", mid: "#3a7f2d", tip: "#a9d65c", dry: "#dcd98a", ground: "#163e20" };

const bendChunk = /* glsl */ `
  uniform float uTime;
  uniform vec2  uWindDir;
  uniform float uWind;
  uniform sampler2D uField;   // simulated spring-damper bend field (rg = bend, ba = velocity)
  uniform vec2  uFieldMin;
  uniform vec2  uFieldSize;

  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), u.x),
               mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), u.x), u.y);
  }

  vec2 computeBend(vec2 base, float rnd, float stiffness, out float push){
    float la = rnd * 6.28318;
    vec2 bend = vec2(cos(la), sin(la)) * (0.12 + 0.28 * fract(rnd * 7.13));

    float gust    = noise(base * 0.07 - uWindDir * uTime * 0.22);
    float ripple  = noise(base * 0.45 - uWindDir * uTime * 0.9);
    float flutter = sin(uTime * (2.5 + rnd * 2.5) + rnd * 40.0) * 0.05;
    bend += uWindDir * uWind * (gust * 0.55 + ripple * 0.35) + vec2(flutter, flutter * 0.6);

    vec2 fuv = (base - uFieldMin) / uFieldSize;
    float inside = step(0.0, fuv.x) * step(fuv.x, 1.0) * step(0.0, fuv.y) * step(fuv.y, 1.0);
    vec4 fs = texture2D(uField, clamp(fuv, 0.0, 1.0)) * inside;
    float give = 0.75 + 0.5 * fract(rnd * 3.17);
    vec2 phys = (fs.rg + fs.ba * (fract(rnd * 5.31) - 0.5) * 0.06) * give;
    push = clamp(length(fs.rg) / 1.4, 0.0, 1.0);
    return bend * stiffness + phys * mix(1.0, stiffness, 0.6);
  }

  vec2 computeTip(vec2 base, float rnd, float h, vec2 B, float flex){
    vec2 lean = length(B) > 1e-4 ? normalize(B) : vec2(cos(rnd * 6.28318), sin(rnd * 6.28318));
    float droop = (0.2 + 0.55 * fract(rnd * 2.71)) * smoothstep(0.18, 0.75, h);
    float phase = dot(base, uWindDir) * 1.3 - uTime * 1.6 + rnd * 6.2831;
    float sway  = (sin(phase) * 0.6 + sin(phase * 2.3 + 1.7) * 0.25) * (0.12 + 0.3 * uWind);
    vec2 side   = vec2(-uWindDir.y, uWindDir.x) * sin(uTime * 2.1 + rnd * 17.0) * 0.08;
    return (lean * droop + uWindDir * sway + side) * flex;
  }

  vec3 bladePoint(vec2 B, vec2 D, float h, float t, out vec2 tanV){
    vec3 p = vec3(0.0);
    const int N = 6;
    float dt = t / float(N);
    for (int i = 0; i < N; i++) {
      float tm = (float(i) + 0.5) * dt;
      vec2 V = B * tm + D * tm * tm;
      float a = length(V);
      vec2 dir = a > 1e-4 ? V / a : vec2(0.0);
      a = min(a, 1.55);
      p.xz += dir * sin(a) * dt * h;
      p.y  += cos(a) * dt * h;
    }
    tanV = B * t + D * t * t;
    return p;
  }
`;

const grassVertex = /* glsl */ `
  ${bendChunk}
  attribute vec3  aOffset;
  attribute float aAngle;
  attribute float aHeight;
  attribute float aWidth;
  attribute float aRand;

  varying float vT;
  varying float vRand;
  varying vec3  vNormal;
  varying float vDepth;
  varying float vPush;

  void main() {
    float t = position.y;
    vT = t;
    vRand = aRand;

    float side = abs(position.x) < 1e-5 ? 0.0 : sign(position.x);
    vec3 local = vec3(position.x * aWidth, 0.0, position.z * aWidth * 0.35);
    float c = cos(aAngle), s = sin(aAngle);
    local = vec3(c * local.x + s * local.z, 0.0, -s * local.x + c * local.z);
    vec3 n = vec3(side * 0.6, 0.0, 1.0);
    n = vec3(c * n.x + s * n.z, 0.0, -s * n.x + c * n.z);

    float push;
    vec2 bend = computeBend(aOffset.xz, aRand, 1.0, push);
    vPush = push;
    float bl = length(bend);
    if (bl > 1.45) bend *= 1.45 / bl;
    float h = aHeight * (1.0 - push * 0.25);
    vec2 D = computeTip(aOffset.xz, aRand, h, bend, 1.0 - push * 0.5);

    vec2 tanV;
    vec3 p = aOffset + local + bladePoint(bend, D, h, t, tanV);
    float ang = min(length(tanV), 1.55);
    n = normalize(n + vec3(0.0, sin(ang) * 0.9 + 0.25, 0.0));
    vNormal = n;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const grassFragment = /* glsl */ `
  uniform vec3  uBase;
  uniform vec3  uMid;
  uniform vec3  uTip;
  uniform vec3  uDry;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform vec3  uLight;

  varying float vT;
  varying float vRand;
  varying vec3  vNormal;
  varying float vDepth;
  varying float vPush;

  void main() {
    float r1 = fract(vRand * 13.71);
    float r2 = fract(vRand * 91.37);
    float r3 = fract(vRand * 53.13);

    vec3 tip = mix(uTip, uTip * vec3(1.12, 1.06, 0.72), r1);
    vec3 col = mix(uBase, uMid, smoothstep(0.0, 0.45, vT));
    col = mix(col, tip, smoothstep(0.35, 1.0, vT));
    col *= 0.8 + 0.36 * r2;
    if (r3 > 0.955) col = mix(col, uDry, 0.65 * smoothstep(0.2, 1.0, vT));

    vec3 n = normalize(vNormal);
    if (!gl_FrontFacing) n = -n;
    float diff  = max(dot(n, uLight), 0.0) * 0.55 + 0.6;
    float trans = pow(max(dot(-n, uLight), 0.0), 2.0) * 0.4 * vT;
    float spec  = pow(max(dot(n, normalize(uLight + vec3(0,0,1))), 0.0), 24.0) * 0.1 * vT;

    col = col * diff + tip * 0.35 * trans + spec;
    col *= mix(0.25, 1.0, pow(vT, 0.65));
    col *= 1.0 - vPush * 0.12 * (1.0 - vT);

    float fog = smoothstep(uFogNear, uFogFar, vDepth);
    gl_FragColor = vec4(col * (1.0 - fog), 1.0 - fog);
  }
`;

const simVertex = /* glsl */ `
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const simFragment = /* glsl */ `
  uniform sampler2D uPrev;
  uniform vec2  uTexel;
  uniform vec2  uFieldMin;
  uniform vec2  uFieldSize;
  uniform vec2  uA;
  uniform vec2  uB;
  uniform vec2  uVel;
  uniform float uActive;
  uniform float uRadius;
  uniform float uDt;
  uniform float uK;
  uniform float uC;
  varying vec2 vUv;

  void main(){
    vec4 st = texture2D(uPrev, vUv);
    vec2 d = st.rg, v = st.ba;

    vec2 n = texture2D(uPrev, vUv + vec2(0.0, uTexel.y)).rg;
    vec2 s = texture2D(uPrev, vUv - vec2(0.0, uTexel.y)).rg;
    vec2 e = texture2D(uPrev, vUv + vec2(uTexel.x, 0.0)).rg;
    vec2 w = texture2D(uPrev, vUv - vec2(uTexel.x, 0.0)).rg;
    vec2 lap = (n + s + e + w) * 0.25 - d;

    vec2 force = -uK * d - uC * v + lap * 60.0;

    vec2 P = uFieldMin + vUv * uFieldSize;
    vec2 sc = vec2(1.0, 0.45);
    vec2 pa = (P - uA) * sc, ba = (uB - uA) * sc;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    vec2 off = pa - ba * h;
    float dist = length(off);
    float infl = (1.0 - smoothstep(0.0, uRadius, dist)) * uActive;
    if (infl > 0.0) {
      vec2 away = dist > 1e-4 ? normalize(off) : vec2(0.0, -1.0);
      float core = 1.0 - smoothstep(0.0, uRadius * 0.55, dist);
      vec2 target = away * (1.0 + 0.45 * core) + uVel * 0.22;
      float L = length(target);
      if (L > 1.45) target *= 1.45 / L;
      force += (target - d) * 140.0 * infl;
      v *= 1.0 - 0.15 * infl;
    }

    v += force * uDt;
    d += v * uDt;
    float Ld = length(d);
    if (Ld > 1.5) d *= 1.5 / Ld;
    gl_FragColor = vec4(d, v);
  }
`;

const groundVertex = /* glsl */ `
  varying float vDepth;
  varying vec2 vP;
  void main(){
    vP = position.xy;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const groundFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uFogNear;
  uniform float uFogFar;
  varying float vDepth;
  varying vec2 vP;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main(){
    vec3 col = uColor * (hash(floor(vP * 40.0)) * 0.25 + 0.75);
    float fog = smoothstep(uFogNear, uFogFar, vDepth);
    gl_FragColor = vec4(col * (1.0 - fog), 1.0 - fog);
  }
`;

const hex = (h: string): [number, number, number] => {
  const v = h.replace("#", "");
  const s =
    v.length === 3
      ? v
          .split("")
          .map(c => c + c)
          .join("")
      : v;
  const n = parseInt(s, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const vec3 = (h: string) => new THREE.Vector3(...hex(h));

function createBladeGeometry(segments = 7) {
  const geo = new THREE.InstancedBufferGeometry();
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const w = i === segments ? 0 : Math.pow(1 - t, 1.35) * (0.78 + 0.22 * Math.min(t * 6, 1));
    pos.push(-0.5 * w, t, 0, 0, t, 1, 0.5 * w, t, 0);
  }
  for (let i = 0; i < segments; i++) {
    const a = i * 3;
    const b = (i + 1) * 3;
    idx.push(a, a + 1, b, a + 1, b + 1, b, a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
  }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  return geo;
}

type Field = { zNear: number; zFar: number };

const visibleHalfWidth = (camera: THREE.PerspectiveCamera, z: number) =>
  (camera.position.z - z) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect * 1.08 + 0.4;

function gauss() {
  return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
}

function scatterGrass(
  geo: THREE.InstancedBufferGeometry,
  count: number,
  camera: THREE.PerspectiveCamera,
  field: Field,
  tuftiness: number,
) {
  const offsets = new Float32Array(count * 3);
  const angles = new Float32Array(count);
  const heights = new Float32Array(count);
  const widths = new Float32Array(count);
  const rands = new Float32Array(count);

  const tufts: { x: number; z: number; h: number; r: number }[] = [];
  const tuftCount = Math.round(25 + camera.aspect * 14);
  for (let i = 0; i < tuftCount; i++) {
    const z = THREE.MathUtils.lerp(field.zNear, field.zFar, Math.pow(Math.random(), 0.9));
    const half = visibleHalfWidth(camera, z);
    tufts.push({ x: (Math.random() * 2 - 1) * half, z, h: 0.5 + Math.random() * 0.9, r: 0.2 + Math.random() * 0.3 });
  }

  for (let i = 0; i < count; i++) {
    let x: number, z: number, h: number;
    let w = 0.018 + Math.random() * 0.018;
    if (Math.random() < 0.25 + tuftiness * 0.3) {
      const tf = tufts[(Math.random() * tufts.length) | 0];
      x = tf.x + gauss() * tf.r;
      z = tf.z + gauss() * tf.r * 0.7;
      const fall = 1 - Math.min(1, Math.hypot(x - tf.x, z - tf.z) / (tf.r * 1.6));
      h = (0.2 + Math.random() * 0.2) * (1 + tuftiness * tf.h * fall * 1.3);
    } else {
      const u = Math.pow(Math.random(), 0.8);
      z = THREE.MathUtils.lerp(field.zNear, field.zFar, u);
      x = (Math.random() * 2 - 1) * visibleHalfWidth(camera, z);
      h = 0.16 + Math.random() * 0.2 * (1 - tuftiness * 0.3);
      if (Math.random() < 0.18 * tuftiness) {
        h *= 0.55;
        w = 0.04 + Math.random() * 0.03;
      }
    }
    offsets.set([x, 0, z], i * 3);
    angles[i] = Math.random() * Math.PI * 2;
    heights[i] = h;
    widths[i] = w;
    rands[i] = Math.random();
  }

  geo.setAttribute("aOffset", new THREE.InstancedBufferAttribute(offsets, 3));
  geo.setAttribute("aAngle", new THREE.InstancedBufferAttribute(angles, 1));
  geo.setAttribute("aHeight", new THREE.InstancedBufferAttribute(heights, 1));
  geo.setAttribute("aWidth", new THREE.InstancedBufferAttribute(widths, 1));
  geo.setAttribute("aRand", new THREE.InstancedBufferAttribute(rands, 1));
  geo.instanceCount = count;
}

export function mountGrass(wrap: HTMLElement) {
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reduced = motion.matches;

  const light = window.innerWidth < 768;
  const renderer = new THREE.WebGLRenderer({
    antialias: !light,
    alpha: true,
    // Only a full-page meadow is worth waking a laptop's discrete card for.
    powerPreference: light ? "default" : "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, light ? 1.25 : 2));
  renderer.setClearColor(0x000000, 0);
  Object.assign(renderer.domElement.style, { width: "100%", height: "100%", display: "block" });
  wrap.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 40);
  camera.position.set(0, 0.78, 4.4);
  camera.lookAt(0, 0.42, 0);

  const field: Field = { zNear: 2.9, zFar: -6 };
  const fogNear = 4.5;
  const fogFar = 10.5;

  const SIM_W = 512;
  const SIM_H = 128;
  const FIELD_Z: [number, number] = [-1.2, 3.3];
  const rtOpts = {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
  } as const;
  let rtA = new THREE.WebGLRenderTarget(SIM_W, SIM_H, rtOpts);
  let rtB = new THREE.WebGLRenderTarget(SIM_W, SIM_H, rtOpts);
  for (const rt of [rtA, rtB]) {
    renderer.setRenderTarget(rt);
    renderer.clear();
  }
  renderer.setRenderTarget(null);
  const fieldMin = new THREE.Vector2(-8, FIELD_Z[0]);
  const fieldSize = new THREE.Vector2(16, FIELD_Z[1] - FIELD_Z[0]);
  const simMat = new THREE.ShaderMaterial({
    vertexShader: simVertex,
    fragmentShader: simFragment,
    uniforms: {
      uPrev: { value: rtA.texture },
      uTexel: { value: new THREE.Vector2(1 / SIM_W, 1 / SIM_H) },
      uFieldMin: { value: fieldMin },
      uFieldSize: { value: fieldSize },
      uA: { value: new THREE.Vector2(0, 100) },
      uB: { value: new THREE.Vector2(0, 100) },
      uVel: { value: new THREE.Vector2() },
      uActive: { value: 0 },
      uRadius: { value: cursorRadius },
      uDt: { value: 1 / 120 },
      uK: { value: 34 },
      uC: { value: 3.6 },
    },
    depthTest: false,
    depthWrite: false,
  });
  const simScene = new THREE.Scene();
  simScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), simMat));
  const simCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const shared = {
    uTime: { value: 0 },
    uField: { value: rtA.texture },
    uFieldMin: { value: fieldMin },
    uFieldSize: { value: fieldSize },
    uWindDir: { value: new THREE.Vector2(1, 0.35).normalize() },
    uWind: { value: windStrength },
    uFogNear: { value: fogNear },
    uFogFar: { value: fogFar },
  };

  const groundMat = new THREE.ShaderMaterial({
    transparent: true,
    premultipliedAlpha: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: groundVertex,
    fragmentShader: groundFragment,
    uniforms: { uColor: { value: vec3(palette.ground) }, uFogNear: shared.uFogNear, uFogFar: shared.uFogFar },
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 30), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -8;
  scene.add(ground);

  const grassGeo = createBladeGeometry(5);
  const grassMat = new THREE.ShaderMaterial({
    transparent: true,
    premultipliedAlpha: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: grassVertex,
    fragmentShader: grassFragment,
    side: THREE.DoubleSide,
    uniforms: {
      ...shared,
      uBase: { value: vec3(palette.base) },
      uMid: { value: vec3(palette.mid) },
      uTip: { value: vec3(palette.tip) },
      uDry: { value: vec3(palette.dry) },
      uLight: { value: new THREE.Vector3(0.35, 0.85, 0.4).normalize() },
    },
  });
  const grass = new THREE.Mesh(grassGeo, grassMat);
  grass.frustumCulled = false;
  scene.add(grass);

  let lastAspect = 0;
  const resize = () => {
    const { width, height } = wrap.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (Math.abs(camera.aspect - lastAspect) > 0.15) {
      lastAspect = camera.aspect;
      const xr = visibleHalfWidth(camera, FIELD_Z[0]);
      fieldMin.set(-xr, FIELD_Z[0]);
      fieldSize.set(xr * 2, FIELD_Z[1] - FIELD_Z[0]);
      const small = width < 768;
      scatterGrass(grassGeo, Math.round(bladeCount * (small ? 0.45 : 1)), camera, field, tuftiness);
    }
  };
  resize();
  const ro = new ResizeObserver(() => {
    resize();
    if (reduced) {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
    }
  });
  ro.observe(wrap);

  const CURSOR_Z = 1.9;
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -CURSOR_Z);
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hit = new THREE.Vector3();
  const target = new THREE.Vector3();
  const smooth = new THREE.Vector3(0, 0, 100);
  const prev = new THREE.Vector3(0, 0, 100);
  const vel = new THREE.Vector2();
  let active = false;
  let strength = 0;
  let simAcc = 0;
  const STEP = 1 / 120;

  const onMove = (e: PointerEvent) => {
    if (reduced) return;
    const r = wrap.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY > r.bottom || e.clientY < r.top - 40) {
      active = false;
      return;
    }
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const p = raycaster.ray.intersectPlane(plane, hit);
    if (p && p.y < 1.0) {
      p.y = 0;
      if (!active || strength < 0.05) {
        smooth.copy(p);
        prev.copy(p);
      }
      target.copy(p);
      active = true;
    } else active = false;
  };
  const onLeave = () => {
    active = false;
  };
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerdown", onMove, { passive: true });
  document.addEventListener("pointerleave", onLeave);

  let visible = true;
  const io = new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting;
    },
    { rootMargin: "100px" },
  );
  io.observe(wrap);

  let last = performance.now();
  let raf = 0;
  let drawn = -Infinity;
  const minFrame = 1000 / 61;
  const tick = (now: number) => {
    if (reduced) {
      if (!wrap.clientWidth) return;
    } else raf = requestAnimationFrame(tick);
    if ((!reduced && !visible) || (!reduced && now - drawn < minFrame)) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    drawn = now;
    shared.uTime.value += dt;

    strength = THREE.MathUtils.damp(strength, active ? 1 : 0, active ? 18 : 10, dt);
    prev.copy(smooth);
    if (active) smooth.lerp(target, 1 - Math.exp(-30 * dt));
    const vx = (smooth.x - prev.x) / Math.max(dt, 1e-3);
    const vz = (smooth.z - prev.z) / Math.max(dt, 1e-3);
    vel.x = THREE.MathUtils.damp(vel.x, THREE.MathUtils.clamp(vx, -6, 6), 10, dt);
    vel.y = THREE.MathUtils.damp(vel.y, THREE.MathUtils.clamp(vz, -6, 6), 10, dt);

    simAcc = Math.min(simAcc + dt, STEP * 6);
    // Nothing is touching the grass and it has stopped swaying back: the
    // field is already where it will stay, so leave it alone this frame.
    const settled = strength < 0.002 && Math.abs(vel.x) < 0.01 && Math.abs(vel.y) < 0.01;
    const steps = settled ? 0 : Math.floor(simAcc / STEP);
    const u = simMat.uniforms;
    u.uVel.value.copy(vel);
    u.uActive.value = strength;
    for (let i = 0; i < steps; i++) {
      const a = i / steps,
        b = (i + 1) / steps;
      u.uA.value.set(prev.x + (smooth.x - prev.x) * a, prev.z + (smooth.z - prev.z) * a);
      u.uB.value.set(prev.x + (smooth.x - prev.x) * b, prev.z + (smooth.z - prev.z) * b);
      u.uPrev.value = rtA.texture;
      renderer.setRenderTarget(rtB);
      renderer.render(simScene, simCam);
      [rtA, rtB] = [rtB, rtA];
    }
    simAcc -= steps * STEP;
    renderer.setRenderTarget(null);
    shared.uField.value = rtA.texture;

    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(tick);
  const onMotion = () => {
    reduced = motion.matches;
    active = false;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  };
  motion.addEventListener("change", onMotion);

  return () => {
    motion.removeEventListener("change", onMotion);
    cancelAnimationFrame(raf);
    ro.disconnect();
    io.disconnect();
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerdown", onMove);
    document.removeEventListener("pointerleave", onLeave);
    for (const item of [grassGeo, ground.geometry, grassMat, groundMat, simMat, rtA, rtB]) item.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
