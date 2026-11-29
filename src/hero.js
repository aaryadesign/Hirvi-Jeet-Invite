// The painted world, built from layers at real depths:
//   1. the garden — backdrop → ink haveli → fog → mist → banana plants → toran → flowers
//   2. the courtyard inside the haveli — courtyard → mist → marble arch → diyas
// The opening follows the reference (doors slide apart, the camera pulls back, the plants grow in);
// scrolling then carries the camera forward through the haveli's doorway into the courtyard.
// The courtyard is never faded in: it is always there, seen through the doorway's opening, and
// the camera simply flies through the arch into it.
import * as THREE from 'three';
import gsap from 'gsap';

const FOV = 40;
const T = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const HAV_Z = -8;        // the haveli's facade
const Z2 = -9.4;          // where the camera stands in the courtyard (past the facade, so we fly through)
const DOOR_Y = 0.76;      // the camera's way through the inner doorway, as a fraction of the painting from its top

const FILES = ['backdrop', 'haveli', 'side', 'toran', 'flowers', 'petals', 'courtyard', 'arch', 'diyas'];
const MASKS = ['door-mask'];
// ---- 3. the celebrations, as a timeline that travels to the right: every celebration has its own
// painted setting at its own hour, and its own light, shadow and petals
export const EVENTS = ['ganesh', 'haldi', 'sangeet', 'baraat', 'reception', 'pheras'];
const VIEW = 3;  // how far the camera stands from the vignettes
// petal atlas cells by colour (4 x 4 sheet, numbered left→right, top→bottom)
const ORANGE = [0, 5, 7, 12, 15], PINK = [1, 6, 9, 11, 14], YELLOW = [2, 4, 10, 13], RED = [3, 8];
// tint: the light falling on the vignette; shadow: offset (in widths), stretch and strength;
// glow: a pool of lamplight instead of a shadow (night); petals: which ones drift, or none
const SCENES = [
  { petals: [...ORANGE, ...PINK, ...YELLOW, ...RED] },                                                   // the courtyard
  { tint: [1.0, 0.985, 0.95], shadow: [0.22, 1.35, 0.3], petals: [...ORANGE, ...YELLOW] },               // Ganesh Pujan, 10 am
  { tint: [1.03, 1.0, 0.9], shadow: [0.04, 1.0, 0.36], petals: [...YELLOW, ...YELLOW, ...ORANGE] },       // Haldi, 2 pm
  { tint: [0.62, 0.6, 0.78], glow: 1, petals: null, night: 1 },                                          // Sangeet, 7:30 pm
  { tint: [1.02, 1.0, 0.97], shadow: [-0.1, 1.1, 0.32], petals: [...RED, ...RED, ...ORANGE] },            // Baraat, 11 am
  { tint: [1.0, 0.98, 0.96], shadow: [0.05, 1.0, 0.28], petals: [...PINK, ...PINK] },                     // Reception, 12:30 pm
  { tint: [1.04, 0.87, 0.76], shadow: [-0.32, 1.7, 0.26], petals: [...RED, ...PINK, ...ORANGE] },         // Pheras, 5 pm
];
// the walk pauses at each stop: w = 0 the courtyard, w = k the k-th celebration
const stair = (w) => { const f = Math.floor(w), g = clamp01((w - f - 0.08) / 0.84); return f + lerp(g, easeInOut(g), 0.7); };

const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = THREE.MathUtils.lerp;
const easeInOut = (x) => 0.5 - Math.cos(Math.PI * x) / 2;

// --- a painted layer that can sway, ripple and "grow" into place -----------------------------
// uGrow 0 → 1 scales the painting up from its anchor (its roots, or the top for hanging things)
// while a soft edge reveals it from that anchor outwards, so plants appear to grow, not slide.
const VERT = /* glsl */ `
  uniform float uTime, uAmp, uMode, uGrow;
  uniform vec2 uAnchor, uSize;
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec3 p = position;
    vec2 a = (uAnchor - 0.5) * uSize;
    p.xy = a + (p.xy - a) * vec2(mix(0.9, 1.0, uGrow), mix(0.72, 1.0, uGrow));
    if (uMode == 1.0) {            // hanging strands: the lower the point, the more it swings
      float w = pow(1.0 - uv.y, 1.7);
      p.x += (sin(uTime * 0.9 + uv.x * 13.0) + 0.5 * sin(uTime * 0.55 + uv.x * 5.0 + 1.7)) * uAmp * w;
    } else if (uMode == 2.0) {     // side plants: leaf tips toward the centre and top move most
      float w = uv.x * uv.x * (0.35 + uv.y);
      p.x += sin(uTime * 0.8 + uv.y * 4.0) * uAmp * w;
      p.y += sin(uTime * 0.6 + uv.x * 6.0) * uAmp * 0.4 * w;
    } else if (uMode == 3.0) {     // flower bed: blooms nod at the top
      float w = uv.y * uv.y;
      p.x += sin(uTime * 0.7 + uv.x * 9.0) * uAmp * w;
    }
    vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const FRAG = /* glsl */ `
  uniform sampler2D map;
  uniform float uOpacity, uGrow, uTime, uRipple, uHaze, uFeatherL, uFeatherT, uWipe, uDusk;
  uniform vec2 uRes;
  uniform vec3 uHazeColor, uTint;
  uniform vec2 uAnchor, uReveal, uUvOff, uEdge;
  // the portal: things behind the haveli are only seen through its doorway
  uniform sampler2D uPortalMap;
  uniform float uPortal, uPortalZ, uPortalScale;
  uniform vec2 uPortalC, uPortalS, uDoorUV;
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vec2 uv = vUv + uUvOff;
    // water: a slow shimmer across the lower part of the painting (the reflecting pool)
    float w = uRipple * smoothstep(0.42, 0.18, vUv.y);
    uv.x += sin(vUv.y * 160.0 - uTime * 1.4) * 0.0014 * w;
    vec4 c = texture2D(map, uv);
    c.rgb = mix(c.rgb, uHazeColor, uHaze) * uTint; // haze, then the light of the hour
    if (uDusk > 0.001) {
      // night comes down from the top of the sky; what was brightest and warmest stays lit as lamplight
      float fall = clamp(uDusk * 1.6 - (1.0 - vUv.y) * 0.6, 0.0, 1.0);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      vec3 night = c.rgb * vec3(0.16, 0.17, 0.32) + vec3(0.004, 0.005, 0.018);
      float warm = smoothstep(0.04, 0.22, c.r - c.b);
      float low = smoothstep(0.56, 0.46, vUv.y);           // lamps belong to the palace and the pool, not the sky
      float lit = smoothstep(0.28, 0.62, l) * warm * low;
      vec3 lamp = c.rgb * vec3(1.05, 0.78, 0.5);
      c.rgb = mix(c.rgb, mix(night, lamp, lit), fall);
    }
    float d = dot(abs(vUv - uAnchor), uReveal);          // distance from the roots
    float r = uGrow * 1.6 - 0.25;
    float a = c.a * uOpacity * smoothstep(r, r - 0.3, d) * smoothstep(0.0, 0.3, uGrow);
    // optional soft painted edges, so a framed painting melts into what is behind it
    a *= smoothstep(0.0, uEdge.x + 1e-4, min(vUv.x, 1.0 - vUv.x)) * smoothstep(0.0, uEdge.y + 1e-4, vUv.y);
    a *= smoothstep(0.0, uFeatherL + 1e-4, vUv.x); // a painting that melts into the one on its left
    a *= smoothstep(0.0, uFeatherT + 1e-4, 1.0 - vUv.y); // …or into the one above it
    if (uWipe < 0.999) {
      // the next hour arrives as a slow, wide wash of light from the right, with a soft painted edge
      vec2 sp = gl_FragCoord.xy / uRes;
      float edge = sp.x + 0.12 * (sp.y - 0.5) + 0.05 * sin(sp.y * 7.0 + uTime * 0.4) + 0.03 * sin(sp.y * 19.0 - uTime * 0.3);
      float soft = 0.6;
      float thr = 1.2 - uWipe * (1.4 + soft);
      a *= smoothstep(0.0, 1.0, (edge - thr) / soft);
    }
    if (uPortal > 0.5) {
      // follow the ray from the eye to this point back to the facade, and look up the doorway there
      vec3 dir = vWorld - cameraPosition;
      vec2 q = cameraPosition.xy + dir.xy * ((uPortalZ - cameraPosition.z) / dir.z);
      vec2 pu = (q - uPortalC) / uPortalS + 0.5;
      pu = uDoorUV + (pu - uDoorUV) / uPortalScale; // the arch opens wider as we step through it
      float inside = step(0.0, pu.x) * step(pu.x, 1.0) * step(0.0, pu.y) * step(pu.y, 1.0);
      a *= texture2D(uPortalMap, pu).r * inside;
    }
    if (a < 0.004) discard;
    gl_FragColor = vec4(c.rgb, a);
    #include <colorspace_fragment>
  }`;

function layerMaterial(map, { mode = 0, amp = 0, anchor = [0.5, 0], reveal = [0, 1], size = [1, 1], grow = 1, ripple = 0 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: map }, uTime: { value: 0 }, uAmp: { value: amp }, uMode: { value: mode }, uOpacity: { value: 1 },
      uGrow: { value: grow }, uAnchor: { value: new THREE.Vector2(...anchor) }, uReveal: { value: new THREE.Vector2(...reveal) },
      uSize: { value: new THREE.Vector2(...size) }, uUvOff: { value: new THREE.Vector2() }, uRipple: { value: ripple },
      uEdge: { value: new THREE.Vector2() },
      uFeatherL: { value: 0 }, uFeatherT: { value: 0 }, uWipe: { value: 1 }, uDusk: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uTint: { value: new THREE.Vector3(1, 1, 1) },
      uHaze: { value: 0 }, uHazeColor: { value: new THREE.Color(0xf4e6d2).convertSRGBToLinear() },
      uPortal: { value: 0 }, uPortalMap: { value: null }, uPortalZ: { value: HAV_Z },
      uPortalC: { value: new THREE.Vector2() }, uPortalS: { value: new THREE.Vector2(1, 1) },
      uPortalScale: { value: 1 }, uDoorUV: { value: new THREE.Vector2(0.4995, 1 - 754 / 1024) },
    },
    vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
  });
}

function canvasTexture(w, h, draw, repeat = false) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = THREE.RepeatWrapping;
  return t;
}

const radial = (stops) => canvasTexture(256, 256, (g) => {
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  stops.forEach(([o, c]) => r.addColorStop(o, c));
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
});
// a soft ivory glow that sits behind the words, the way mist hangs in the references
const mistTexture = () => radial([[0, 'rgba(252,245,234,0.95)'], [0.45, 'rgba(252,245,234,0.6)'], [1, 'rgba(252,245,234,0)']]);
// the warm halo around a diya flame
const glowTexture = () => radial([[0, 'rgba(255,214,140,0.85)'], [0.22, 'rgba(255,170,80,0.32)'], [1, 'rgba(255,150,60,0)']]);

// a band of soft fog wisps that tiles sideways, so it can drift forever across the haveli's base
const fogTexture = () => canvasTexture(1024, 256, (g, w, h) => {
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const x = rnd() * w, y = h * (0.35 + rnd() * 0.4), rx = 60 + rnd() * 160, a = 0.12 + rnd() * 0.18;
    for (const ox of [-w, 0, w]) {
      const r = g.createRadialGradient(x + ox, y, 0, x + ox, y, rx);
      r.addColorStop(0, `rgba(253,247,238,${a})`);
      r.addColorStop(1, 'rgba(253,247,238,0)');
      g.fillStyle = r;
      g.beginPath(); g.ellipse(x + ox, y, rx, rx * 0.38, 0, 0, Math.PI * 2); g.fill();
    }
  }
}, true);

export class Hero {
  constructor(canvas) {
    this.canvas = canvas;
    this.t = 0;
    // one value per layer: 0 = not there yet, 1 = fully grown
    this.g = { toran: 0, sideL: 0, sideR: 0, flowers: 0, mist: 0, fog: 0 };
    this.pull = 0;   // opening: 0 = close on the haveli (behind the doors), 1 = final framing
    this.travel = 0; // scroll: 0 = the garden, 1 = inside the courtyard (eased towards travelTarget)
    this.travelTarget = 0;
    this.walk = 0;   // scroll beyond the courtyard: 0 = courtyard, k = the k-th celebration
    this.walkTarget = 0;
    this.venue = 0;  // after the last celebration: 0 = the ghat, 1 = arrived at the palace
    this.venueTarget = 0;
    this.dusk = 0;   // after the venue: 0 = golden hour at the palace, 1 = night has fallen (the closing banner hangs in it)
    this.duskTarget = 0;
    this.look = { x: 0, y: 0, tx: 0, ty: 0 };
  }

  async load(onProgress = () => {}) {
    const loader = new THREE.TextureLoader();
    let done = 0;
    const [tex, diyas, masks, evTex, bgTex, evAspect, palaceTex] = await Promise.all([
      Promise.all(FILES.map((f) => loader.loadAsync(`/art/${f}.webp`).then((t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        onProgress(++done / FILES.length);
        return t;
      }))),
      fetch('/art/diyas.json').then((r) => r.json()),
      Promise.all(MASKS.map((f) => loader.loadAsync(`/art/${f}.png`))),
      Promise.all(EVENTS.map((n) => loader.loadAsync(`/art/ev-${n}.webp`).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }))),
      Promise.all(EVENTS.map((n) => loader.loadAsync(`/art/${innerWidth > innerHeight ? 'bgw' : 'bg'}-${n}.webp`).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }))),
      fetch('/art/events.json').then((r) => r.json()),
      loader.loadAsync(`/art/${innerWidth > innerHeight ? 'palacew' : 'palace'}.webp`).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }),
    ]);
    this.tex = Object.fromEntries(FILES.map((f, i) => [f, tex[i]]));
    this.tex.doorMask = masks[0];
    this.evTex = evTex;
    this.bgTex = bgTex;
    this.bgAspect = innerWidth > innerHeight ? 1.5 : 2 / 3;
    this.palaceTex = palaceTex;
    this.evAspect = EVENTS.map((n) => evAspect[n]);
    this.diyaInfo = diyas;
  }

  plane(map, aspect, opts, order, seg = 1) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1 / aspect, seg, seg), layerMaterial(map, { size: [1, 1 / aspect], ...opts }));
    m.renderOrder = order;
    this.scene.add(m);
    return m;
  }

  init() {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: false }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.setClearColor(0xf6ead8);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 60);
    this.scene.add(this.camera); // the petals ride with the camera, so they drift through every section

    const { tex } = this;
    // ---- 1. the garden
    this.bd = this.plane(tex.backdrop, 2 / 3, {}, 0);
    this.haveli = this.plane(tex.haveli, 1280 / 853, {}, 1);
    this.fog = this.plane(fogTexture(), 4, {}, 2);
    this.mist = this.plane(mistTexture(), 1, {}, 3);
    // the side plants root in their bottom-outer corner and grow up and inwards
    const side = { mode: 2, amp: 0.012, anchor: [0, 0], reveal: [0.45, 0.75], grow: 0 };
    this.sideL = this.plane(tex.side, 900 / 1350, side, 4, 24);
    this.sideR = this.plane(tex.side, 900 / 1350, side, 4, 24);
    this.torans = [];
    this.flowerBeds = [];
    this.tileOpts = {
      toran: { map: tex.toran, opts: { mode: 1, amp: 0.012, anchor: [0.5, 1], reveal: [0, 1.15], grow: 0 }, order: 6, seg: 40 },
      flowers: { map: tex.flowers, opts: { mode: 3, amp: 0.008, anchor: [0.5, 0], reveal: [0, 1.35], grow: 0 }, order: 7, seg: 24 },
    };

    // ---- 2. the courtyard: drawn right over the haveli, but only inside its doorway, so from the
    // garden it is a glimpse of lamplight through the arch; the camera then flies through the opening
    const c = (this.court = {});
    c.bd = this.plane(tex.courtyard, 2 / 3, { ripple: 1 }, 1.1);
    c.mist = this.plane(mistTexture(), 1, {}, 1.2);
    c.arch = this.plane(tex.arch, 1024 / 1536, {}, 1.3);
    c.diyas = this.plane(tex.diyas, this.diyaInfo.aspect, {}, 1.4);
    const glow = glowTexture();
    c.flames = this.diyaInfo.flames.map(() => {
      const f = this.plane(glow, 1, {}, 1.5);
      f.material.blending = THREE.AdditiveBlending;
      f.userData.ph = rand(0, 6.28);
      return f;
    });
    // the timeline: each celebration's painted setting continues the courtyard painting to the right,
    // melting into the one before it, like one long scroll painting from morning to night and back
    this.bgs = this.bgTex.map((t, i) => this.plane(t, this.bgAspect, {}, 1.1 + (i + 1) * 0.002));
    // ---- 4. the venue: one more hour on the same long painting. Varay Grande itself at golden
    // hour washes in after the ghat, and we keep drifting slowly toward its gateway.
    this.palace = this.plane(this.palaceTex, this.bgAspect, {}, 1.1 + (EVENTS.length + 1) * 0.002);
    this.bgs.push(this.palace);
    // a veil of light that passes over everything while the hour changes
    this.veil = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    this.veil.renderOrder = 1.7;
    this.camera.add(this.veil);
    // each celebration: a soft shadow (or, at night, a pool of lamplight) and its painted vignette
    const shadowTex = radial([[0, 'rgba(70,42,24,0.75)'], [0.5, 'rgba(70,42,24,0.35)'], [1, 'rgba(70,42,24,0)']]);
    this.events = EVENTS.map((n, i) => {
      const sc = SCENES[i + 1];
      const m = this.plane(this.evTex[i], this.evAspect[i], { anchor: [0.5, 0], reveal: [0, 1.25], grow: 0 }, 1.25 + i * 0.01);
      m.userData.k = i + 1;
      m.material.uniforms.uTint.value.set(...sc.tint);
      const sh = this.plane(sc.glow ? glow : shadowTex, 1, {}, 1.249 + i * 0.01);
      if (sc.glow) sh.material.blending = THREE.AdditiveBlending;
      m.userData.shadow = sh;
      return m;
    });
    // a soft haze behind each celebration's words: ivory by day, dusk-blue at night
    this.evMist = this.plane(mistTexture(), 1, {}, 1.2);
    this.evMistNight = this.plane(radial([[0, 'rgba(28,22,52,0.8)'], [0.45, 'rgba(28,22,52,0.5)'], [1, 'rgba(28,22,52,0)']]), 1, {}, 1.2);
    for (const m of [this.evMist, this.evMistNight]) { this.scene.remove(m); this.camera.add(m); }
    this.courtLayers = [c.bd, ...this.bgs, c.mist, c.arch, c.diyas, ...c.flames, ...this.events, ...this.events.map((m) => m.userData.shadow)];
    this.courtLayers.forEach((m) => {
      const u = m.material.uniforms;
      u.uPortal.value = 1;
      u.uPortalMap.value = tex.doorMask;
    });

    this.buildPetals();
    this.resize();
    addEventListener('resize', () => this.resize());
    this.listenTilt();

    this.clock = new THREE.Clock();
    this.renderer.setAnimationLoop(() => this.tick());
  }

  // ---------------------------------------------------------------- petals (sparse, unhurried)
  buildPetals() {
    const geo = new THREE.PlaneGeometry(1, 1, 4, 4);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, (x * x + y * y) * 0.35); } // cupped
    const mk = (count, near, far, order) => {
      const cells = new Float32Array(count * 2);
      for (let i = 0; i < count; i++) { const c = (Math.random() * 16) | 0; cells[i * 2] = c % 4; cells[i * 2 + 1] = 3 - ((c / 4) | 0); }
      const g = geo.clone();
      g.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
      const mat = new THREE.MeshBasicMaterial({ map: this.tex.petals, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, alphaTest: 0.05 });
      mat.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader
          .replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>\nattribute vec2 aCell;')
          .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (uv + aCell) * 0.25;');
      };
      const im = new THREE.InstancedMesh(g, mat, count);
      im.renderOrder = order;
      im.frustumCulled = false;
      this.camera.add(im);
      const data = Array.from({ length: count }, () => ({
        p: new THREE.Vector3(), d: rand(near, far), s: rand(0.05, 0.08), fall: rand(0.12, 0.22),
        ph: rand(0, 6.28), freq: rand(0.8, 1.4), amp: rand(0.06, 0.16), spin: rand(-0.7, 0.7), yaw: rand(0, 6.28), tilt: rand(-0.5, 0.5),
        alive: false, wake: Infinity,
      }));
      return { im, data };
    };
    this.petals = [mk(4, 4.2, 6.5, 3), mk(8, 1.4, 2.8, 8)];
    this.petalCells = SCENES[0].petals;
    // fireflies for the night: warm specks that drift and pulse instead of petals
    {
      const n = 18;
      const mat = new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
      const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, n);
      im.renderOrder = 6.9; // behind the closing banner
      im.frustumCulled = false;
      this.camera.add(im);
      this.flies = { im, data: Array.from({ length: n }, () => ({ d: rand(1.6, 5), x: rand(-1, 1), y: rand(-0.9, 0.5), ph: rand(0, 6.28), sp: rand(0.2, 0.5), s: rand(0.05, 0.11) })) };
    }
    this.dummy = new THREE.Object3D();
    this.dummy.rotation.order = 'YXZ';
    this.hide = new THREE.Matrix4().makeScale(0, 0, 0);
  }

  // positions are in the camera's own space: x right, y up, -z ahead
  spawnPetal(q, set, i) {
    const h = q.d * T;
    q.p.set(rand(-1.05, 1.05) * h * this.aspect, h * rand(1.05, 1.4), -q.d);
    if (set && this.petalCells) {
      const c = this.petalCells[(Math.random() * this.petalCells.length) | 0];
      const a = set.im.geometry.attributes.aCell;
      a.setXY(i, c % 4, 3 - ((c / 4) | 0));
      a.needsUpdate = true;
    }
  }

  tickFlies(dt, amount) {
    const { im, data } = this.flies;
    im.material.opacity = amount;
    im.visible = amount > 0.01;
    if (!im.visible) return;
    const d = this.dummy;
    data.forEach((f, i) => {
      f.ph += dt * f.sp;
      const h = f.d * T;
      d.position.set((f.x + Math.sin(f.ph * 1.3) * 0.12) * h * this.aspect, (f.y + Math.sin(f.ph) * 0.1) * h, -f.d);
      d.rotation.set(0, 0, 0);
      d.scale.setScalar(f.s * (0.6 + 0.4 * Math.sin(this.t * 2.2 + f.ph * 5)));
      d.updateMatrix();
      im.setMatrixAt(i, d.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
  }

  /** let the petals start drifting in one by one, never as a burst */
  startPetals(spread = 9) {
    this.petals.forEach((set) => set.data.forEach((q) => { q.wake = this.t + rand(0, spread); }));
  }

  tickPetals(dt) {
    const d = this.dummy;
    const wind = Math.sin(this.t * 0.15) * 0.05 + 0.025;
    for (const set of this.petals) {
      set.data.forEach((q, i) => {
        if (!q.alive) {
          if (this.t < q.wake) { set.im.setMatrixAt(i, this.hide); return; }
          if (!this.petalCells) { q.wake = this.t + rand(0.5, 3); set.im.setMatrixAt(i, this.hide); return; }
          q.alive = true;
          this.spawnPetal(q, set, i);
        }
        q.ph += dt * q.freq;
        q.p.x += (wind + Math.cos(q.ph) * q.amp) * dt;
        q.p.y -= q.fall * (0.55 + 0.45 * Math.abs(Math.cos(q.ph))) * dt;
        q.yaw += q.spin * dt;
        if (q.p.y < -q.d * T * 1.15) {
          // a petal that has fallen away returns as this celebration's flower — or not at all
          if (!this.petalCells) { q.alive = false; q.wake = this.t + rand(0.5, 3); set.im.setMatrixAt(i, this.hide); return; }
          this.spawnPetal(q, set, i);
        }
        d.position.copy(q.p);
        d.rotation.set(q.tilt + Math.cos(q.ph) * 0.6, q.yaw, Math.sin(q.ph) * 0.8);
        d.scale.setScalar(q.s);
        d.updateMatrix();
        set.im.setMatrixAt(i, d.matrix);
      });
      set.im.instanceMatrix.needsUpdate = true;
    }
  }

  // ---------------------------------------------------------------- the opening
  /** call as the doors begin to slide; returns the gsap timeline */
  open() {
    const g = this.g;
    const grow = { duration: 3.0, ease: 'power2.out' };
    return gsap.timeline()
      // the long, calm pull-back from the haveli to the full view
      .to(this, { pull: 1, duration: 5.2, ease: 'sine.inOut' }, 0.5)
      .to(g, { fog: 1, duration: 4, ease: 'sine.inOut' }, 2.4)
      // then the garden grows in, one layer after another
      .to(g, { toran: 1, ...grow, duration: 2.8 }, 2.6)
      .to(g, { sideL: 1, ...grow }, 3.0)
      .to(g, { sideR: 1, ...grow }, 3.3)
      .to(g, { flowers: 1, ...grow }, 3.6)
      .to(g, { mist: 1, duration: 2.4, ease: 'sine.inOut' }, 4.6)
      .call(() => this.startPetals(), null, 5.2);
  }

  /** skip the doors (used by ?open for quick previews) */
  skipIntro() {
    this.pull = 1;
    Object.keys(this.g).forEach((k) => (this.g[k] = 1));
    this.startPetals(4);
  }

  /** scroll position from the ghat (0) to arriving at the palace (1) */
  /** scroll position from golden hour at the palace (0) to night with the lamps lit (1) */
  setDusk(v, instant = false) {
    this.duskTarget = clamp01(v);
    if (instant) this.dusk = this.duskTarget;
  }

  setVenue(v, instant = false) {
    this.venueTarget = clamp01(v);
    if (instant) this.venue = this.venueTarget;
  }

  /** scroll position through the celebrations: 0 = courtyard, k = the k-th one */
  setWalk(w, instant = false) {
    this.walkTarget = Math.max(0, Math.min(EVENTS.length, w));
    if (instant) this.walk = this.walkTarget;
  }

  /** scroll position between the garden (0) and the courtyard (1) */
  setTravel(p, instant = false) {
    this.travelTarget = clamp01(p);
    if (instant) this.travel = this.travelTarget;
  }

  // ---------------------------------------------------------------- layout
  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.aspect = w / h;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    this.layout();
  }

  /** where the hero's words sit, as fractions of the screen height (0 = top) */
  setTextBox(top, bottom) {
    this.textBox = { top, bottom };
    if (this.renderer) this.layout();
  }
  /** where the invitation's words sit, as fractions of the screen height */
  setInviteBox(top, bottom) {
    this.inviteBox = { top, bottom };
    if (this.renderer) this.layoutCourt();
  }

  /** where a celebration's words sit, as fractions of the screen height */
  setEventBox(top, bottom) {
    this.eventBox = { top, bottom };
    if (this.renderer) this.layoutCourt();
  }

  /** visible half-height / half-width of the frame at depth d */
  hh(d) { return d * T; }
  hw(d) { return d * T * this.aspect; }

  placeTiles(list, key, aspect, d, maxW) {
    // wide screens get several copies side by side rather than one stretched painting
    const W = this.hw(d) * 2 * 1.12;
    const tileW = Math.min(W, maxW);
    // always an odd count, so a painting's centre (not two meeting corners) sits behind the names
    let n = Math.ceil(W / tileW);
    if (n % 2 === 0) n += 1;
    const { map, opts, order, seg } = this.tileOpts[key];
    while (list.length < n) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1 / aspect, seg, seg), layerMaterial(map, { size: [1, 1 / aspect], ...opts }));
      m.renderOrder = order;
      this.scene.add(m);
      list.push(m);
    }
    list.forEach((m, i) => {
      m.visible = i < n;
      m.userData.on = i < n;
      m.scale.set(tileW, tileW, 1);
      m.position.x = (i - (n - 1) / 2) * tileW * 0.96;
      m.userData.i = i - (n - 1) / 2;
    });
    return tileW / aspect;
  }

  layout() {
    const wide = this.aspect > 1;
    // backdrop: cover, with room to drift
    {
      const d = 12, H = this.hh(d) * 2, W = this.hw(d) * 2;
      this.bd.userData.w = Math.max(W, H * (2 / 3)) * 1.12;
      this.bd.position.z = -d;
    }
    // The text block (measured from the page, as fractions of the screen height) owns the upper
    // part of the frame; the haveli always starts below it, like the references, never behind it.
    const tb = this.textBox || { top: 0.15, bottom: 0.55 };
    let havY, havH;
    {
      const d = 8, H = this.hh(d) * 2, W = this.hw(d) * 2;
      const top = tb.bottom + 0.06;
      const room = (1 - top - 0.03) * H; // it may sink behind the flowers, but never rise into the text
      const fw = Math.min(W * 1.02, room / (853 / 1280));
      havH = fw * (853 / 1280);
      havY = H / 2 - top * H - havH / 2;
      this.haveli.scale.set(fw, fw, 1);
      this.haveli.position.set(0, havY, HAV_Z);
      // the close view the doors open onto: the camera sits in front of the haveli, framing it
      const camZ = HAV_Z + (havH / (2 * T)) * 1.35; // the haveli fills ~3/4 of the height, sides cropped
      const camY = havY * 0.85;
      this.startCam = { z: camZ, y: camY, ly: camY + (havY - camY) * ((camZ + 10) / (camZ + 8)) };
      // the doorway we walk through on scroll, and the portal that shows the courtyard through it
      this.doorY = havY + havH * (0.5 - DOOR_Y);
      // the inner doorway's half-size in the world (from the painting: 97 x 226 px of 1536 x 1024)
      this.door = { hw: (fw * 97) / 1536 / 2, hh: (havH * 226) / 1024 / 2 };
      (this.courtLayers || []).forEach((m) => {
        const u = m.material.uniforms;
        u.uPortalC.value.set(0, havY);
        u.uPortalS.value.set(fw, havH);
      });
    }
    // a drifting fog band along the haveli's base
    {
      const d = 6.5, W = this.hw(d) * 2;
      const w = W * 1.3;
      this.fog.scale.set(w, w, 1);
      this.fog.position.set(0, (havY - havH * 0.42) * (d / 8), -d);
    }
    // mist behind the names
    {
      const d = 6, H = this.hh(d) * 2, W = this.hw(d) * 2;
      const th = (tb.bottom - tb.top) * H;
      this.mist.scale.set(Math.min(W * 1.6, th * 1.9), th * 1.6, 1);
      this.mist.position.set(0, H / 2 - ((tb.top + tb.bottom) / 2) * H, -d);
    }
    // plants hugging both edges, rooted at the bottom
    {
      const d = 3.6, H = this.hh(d) * 2, W = this.hw(d) * 2;
      const w = Math.min(W * 0.7, H * 0.5);
      const h = w * 1.5;
      for (const [m, s] of [[this.sideL, -1], [this.sideR, 1]]) {
        m.scale.set(-s * w, w, 1); // the painting hugs its left edge; mirror it for the right side
        m.position.set(s * (W / 2 - w / 2 + w * 0.06), -H / 2 + h / 2 - H * 0.02, -d);
        m.userData.base = { x: m.position.x, y: m.position.y, dx: s * w * 0.9, dy: -h * 0.35 };
      }
    }
    // toran across the top
    {
      const d = 2.8, H = this.hh(d) * 2;
      const h = this.placeTiles(this.torans, 'toran', 1280 / 853, d, H * (wide ? 0.9 : 1.35));
      this.torans.forEach((m) => {
        m.position.set(m.position.x, H / 2 - h / 2 + h * (wide ? 0.2 : 0.12), -d);
        m.userData.base = { x: m.position.x, y: m.position.y, dx: 0, dy: h * 0.9 };
      });
    }
    // flower bed along the bottom
    {
      const d = 2.1, H = this.hh(d) * 2;
      const h = this.placeTiles(this.flowerBeds, 'flowers', 1280 / 853, d, H * (wide ? 0.75 : 1.2));
      this.flowerBeds.forEach((m) => {
        m.position.set(m.position.x, -H / 2 + h / 2 - h * (wide ? 0.14 : 0.06), -d);
        m.userData.base = { x: m.position.x, y: m.position.y, dx: 0, dy: -h * 1.05 };
      });
    }
    this.layoutCourt();
  }

  /** the courtyard, framed for a camera standing at (0, doorY, Z2) looking straight ahead */
  layoutCourt() {
    const c = this.court, oy = this.doorY, wide = this.aspect > 1;
    const at = (d) => ({ H: this.hh(d) * 2, W: this.hw(d) * 2, z: Z2 - d });
    {
      const { H, W, z } = at(12);
      const w = Math.max(W, H * (2 / 3)) * 1.1;
      c.bd.userData.w = w;
      c.bd.position.set(0, oy, z);
      // each hour's painting covers the frame (landscape paintings on wide screens), with room to drift
      const bw = Math.max(W * 1.14, H * this.bgAspect * 1.04);
      this.bgs.forEach((m) => { m.scale.set(bw, bw, 1); m.position.set(0, oy, z); });
      this.bgDrift = (bw - W) / 2 * 0.9; // how far a painting may drift before showing its edge
      this.pan = this.hw(VIEW) * 2 * 1.05;  // the vignettes pass by a little faster than a screen per stop
      const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      [c.bd, ...this.bgs].forEach((m) => m.material.uniforms.uRes.value.copy(size));
      this.veil.scale.set(this.hw(1) * 2.2, this.hh(1) * 2.2, 1);
      this.bgBase = { y: oy, w: bw, h: bw / this.bgAspect, H };
      this.veil.position.set(0, 0, -1);
    }
    // The marble arch frames the view, top-aligned. On tall phones it is stretched a little in
    // height (the columns take that gracefully) so it always reaches from the top edge to the ledge.
    {
      const { H, W, z } = at(3);
      const hNeed = H * 1.03;
      const w = wide ? (hNeed / 1.5) * 1.1 : Math.max(W * 1.16, hNeed / 1.5 / 1.22);
      const h = Math.max(hNeed, w * 1.5);
      c.arch.scale.set(w, h / 1.5, 1);
      c.arch.position.set(0, oy + H / 2 - h / 2 + H * 0.01, z);
      // where the screen is wider than the arch, its outer border fades into the courtyard
      c.arch.material.uniforms.uEdge.value.set(0.075, 0); // soft sides: it slides away sideways
      // the clear opening inside the arch, as fractions of the screen (for laying out the words)
      this.archInfo = { width: (0.708 * w) / W, top: (H * 0.01 * -1 + h * 0.116) / H };
    }
    // the diyas on the ledge at the foot of the arch, each flame with its own glow
    {
      const { H, W, z } = at(2.4);
      const w = Math.min(W * 1.06, H * 0.75);
      const h = w / this.diyaInfo.aspect;
      const y = oy - H / 2 + h / 2 - h * 0.06;
      c.diyas.scale.set(w, w, 1);
      c.diyas.position.set(0, y, z);
      c.diyas.material.uniforms.uEdge.value.set(0.05, 0); // soft ends: it slides away sideways
      this.diyaInfo.flames.forEach(([fx, fy], i) => {
        const s = c.flames[i];
        s.position.set((fx - 0.5) * w, y + (fy - 0.5) * h, z + 0.01);
        s.userData.size = h * 0.75;
      });
      this.archInfo.ledge = (h * 0.94) / H; // how much of the bottom the ledge takes
    }
    // the celebrations, one per stop along the timeline, each standing in front of its own painting
    {
      const H = this.hh(VIEW) * 2, W = this.hw(VIEW) * 2;
      let top = 0;
      this.events.forEach((m, i) => {
        const k = i + 1, asp = this.evAspect[i], sc = SCENES[k];
        const h = Math.min(0.4 * H, (0.8 * W) / asp), w = h * asp;
        const base = oy - 0.42 * H;
        m.scale.set(w, w, 1);
        m.position.set(k * this.pan, base + h / 2, Z2 - VIEW);
        const sh = m.userData.shadow;
        if (sc.glow) {
          sh.scale.set(w * 1.6, w * 1.1, 1);
          sh.position.set(k * this.pan, base + h * 0.3, Z2 - VIEW - 0.01);
        } else {
          const [dx, len] = sc.shadow;
          sh.scale.set(w * 1.05 * len, w * 0.2, 1);
          sh.position.set(k * this.pan + dx * w, base + h * 0.05, Z2 - VIEW - 0.01);
        }
        top = Math.max(top, 0.08 + h / H);
      });
      this.eventInfo = { top: 1 - top }; // the vignettes never rise above this (fraction from the top)
      // the haze behind the words rides with the camera
      const d = 5, Hm = this.hh(d) * 2, Wm = this.hw(d) * 2;
      const eb = this.eventBox || { top: 0.12, bottom: 0.42 };
      const th = (eb.bottom - eb.top) * Hm;
      for (const m of [this.evMist, this.evMistNight]) {
        m.scale.set(Math.min(Wm * 1.2, th * 3.2), th * 1.9, 1);
        m.position.set(0, Hm / 2 - ((eb.top + eb.bottom) / 2) * Hm, -d);
      }
    }
    // mist behind the invitation
    {
      const { H, W, z } = at(5);
      const ib = this.inviteBox || { top: 0.2, bottom: 0.78 };
      const th = (ib.bottom - ib.top) * H;
      c.mist.scale.set(Math.min(W * 1.25, th * 1.15), th * 1.3, 1);
      c.mist.position.set(0, oy + H / 2 - ((ib.top + ib.bottom) / 2) * H, z);
    }
  }

  // ---------------------------------------------------------------- input
  listenTilt() {
    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      this.look.tx = (e.clientX / innerWidth - 0.5) * 2;
      this.look.ty = (e.clientY / innerHeight - 0.5) * 2;
    });
    addEventListener('deviceorientation', (e) => {
      if (e.gamma == null) return;
      this.look.tx = THREE.MathUtils.clamp(e.gamma / 25, -1, 1);
      this.look.ty = THREE.MathUtils.clamp((e.beta - 45) / 25, -1, 1);
    });
  }

  /** iOS asks before sharing tilt; call from the tap that opens the doors */
  requestTilt() {
    const D = window.DeviceOrientationEvent;
    if (D && typeof D.requestPermission === 'function') D.requestPermission().catch(() => {});
  }

  // ---------------------------------------------------------------- frame
  tick() {
    const dt = Math.min(this.clock.getDelta(), 1 / 20);
    this.t += dt;
    const { g, t, court: c } = this;

    // ---- camera: the opening pull-back, then the walk to the doorway as you scroll
    this.look.x += (this.look.tx - this.look.x) * Math.min(1, dt * 2);
    this.look.y += (this.look.ty - this.look.y) * Math.min(1, dt * 2);
    const s = this.startCam, p = this.pull;
    // the scroll sets where we want to be; the camera glides there, even on a flick of the thumb
    this.travel += (this.travelTarget - this.travel) * Math.min(1, dt * 2.6);
    this.walk += (this.walkTarget - this.walk) * Math.min(1, dt * 2.2);
    const sw = stair(this.walk);
    this.sw = sw;
    this.venue += (this.venueTarget - this.venue) * Math.min(1, dt * 2.2);
    this.dusk += (this.duskTarget - this.dusk) * Math.min(1, dt * 1.8);
    const ve = easeInOut(this.venue);
    const sx = sw + ve;             // the venue is one more step along the same timeline
    const walkX = sx * this.pan; // the timeline runs to the right
    const e = easeInOut(this.travel);
    // the pointer's parallax is held still while we thread the doorway, then returns in the courtyard
    const sway = p * (1 - smooth(0.5, 0.72, e) + smooth(0.9, 1.0, e));
    const px = this.look.x * sway, py = this.look.y * sway;
    const cam = this.camera;
    const z0 = lerp(s.z, 0, p);
    const z = lerp(z0, Z2, e) + Math.sin(t * 0.3) * 0.03 * p;
    // the camera sinks to the doorway's height as it approaches, so it meets the opening head-on
    const u = clamp01((z0 - lerp(z0, Z2, e)) / (z0 - HAV_Z));
    const k = 1 - (1 - u) * (1 - u);
    const y = lerp(lerp(s.y, 0, p), this.doorY, k);
    cam.position.set(walkX + px * 0.09, y - py * 0.06, z);
    cam.lookAt(walkX + px * 0.02, lerp(lerp(s.ly, 0, p), this.doorY, k), z - 10);
    const through = z < HAV_Z; // past the facade: the courtyard is all there is

    // ---- the garden
    const bw = this.bd.userData.w * (1.02 + Math.sin(t * 0.06) * 0.02);
    this.bd.scale.set(bw, bw, 1);
    this.bd.position.x = Math.sin(t * 0.045) * 0.12;
    this.bd.visible = this.haveli.visible = !through;

    const textGone = 1 - smooth(0.02, 0.3, e);
    this.fog.material.uniforms.uUvOff.value.x = t * 0.006;
    this.fog.material.uniforms.uOpacity.value = g.fog * 0.6 * (1 - smooth(0.3, 0.65, e));
    this.mist.material.uniforms.uOpacity.value = g.mist * (0.85 + Math.sin(t * 0.35) * 0.08) * textGone;
    this.fog.visible = this.mist.visible = !through;

    // Foreground layers never fade in place (that shows them as see-through sheets with straight
    // edges). They ride down with the camera, so their cut edges stay outside the frame, and part
    // like a curtain as we walk through: flowers sink below the frame, plants open to the sides,
    // the toran lifts away, each one gone before the camera reaches it.
    const sink = y - lerp(s.y, 0, p);
    const set = (m, grow, phase = 0) => {
      const u = m.material.uniforms;
      u.uGrow.value = grow;
      u.uTime.value = t + phase;
      const b = m.userData.base;
      const reach = -m.position.z / -Z2;                 // the e at which the camera would reach it
      const out = smooth(0.0, reach * 0.8, e);
      const k2 = out * out * (3 - 2 * out);
      m.position.x = b.x + b.dx * k2;
      m.position.y = b.y + sink + b.dy * k2;
      u.uOpacity.value = 1;
      m.visible = out < 1 && m.userData.on !== false;
    };
    set(this.sideL, g.sideL);
    set(this.sideR, g.sideR, 2.1);
    this.torans.forEach((m) => set(m, g.toran, m.userData.i * 1.7));
    this.flowerBeds.forEach((m) => set(m, g.flowers, m.userData.i * 1.3));

    // ---- the courtyard
    // seen through the doorway until the camera crosses the facade, then simply the world
    // On a wide screen the doorway can't fill the view before we reach it, so its arch opens
    // outward as we step through: the courtyard takes the whole frame before any jamb gets close.
    const dd = Math.max(0.001, z - HAV_Z);
    const cover = 1.3 * Math.max((dd * T * this.aspect) / this.door.hw, (dd * T) / this.door.hh);
    const open = lerp(1, Math.max(1, cover), smooth(1.5, 0.35, dd));
    this.courtLayers.forEach((m) => {
      const u = m.material.uniforms;
      u.uPortal.value = through ? 0 : 1;
      u.uPortalScale.value = open;
    });
    // the mist behind the invitation gathers only once we are inside
    c.mist.material.uniforms.uOpacity.value = smooth(0.85, 1.0, e) * (1 - smooth(0.0, 0.35, sw)) * (0.8 + Math.sin(t * 0.4) * 0.08);
    c.mist.visible = e > 0.85 && sw < 0.35;
    // The paintings don't slide like photos: each hour stays behind the camera, drifting only a
    // little, and the next hour washes in over it as a slow, wide sweep of light from the right.
    const wipeOf = (k) => clamp01((sx - (k - 1) - 0.04) / 0.92);
    const drift = (k) => walkX - clamp01((sx - (k - 1)) / 2) * 2 * this.bgDrift + this.bgDrift; // right → left, gently
    c.bd.position.x = walkX - clamp01(sw) * this.bgDrift;
    c.bd.visible = wipeOf(1) < 1;
    this.bgs.forEach((m, i) => {
      const k = i + 1, u2 = m.material.uniforms;
      u2.uWipe.value = wipeOf(k);
      u2.uTime.value = t;
      m.position.x = drift(k);
      m.visible = wipeOf(k) > 0 && wipeOf(k + 1) < 1;
    });
    // arriving: the palace settles in, and we lean in toward its gateway a little
    {
      const bb = this.bgBase, grow = 1 + 0.06 * smooth(0.3, 1, this.venue);
      this.palace.scale.set(bb.w * grow, bb.w * grow, 1);
      const y0 = bb.y + bb.h * (grow - 1) * 0.22; // keep the gateway (low in the frame) in place
      // as night falls we look up into the sky a little, as far as the painting allows
      const room = Math.max(0, y0 + bb.h * grow / 2 - (bb.y + bb.H / 2) - bb.H * 0.02);
      this.palace.position.y = y0 - Math.min(bb.h * 0.1, room) * easeInOut(this.dusk);
      this.palace.material.uniforms.uDusk.value = easeInOut(this.dusk);
      // under the banner, the night scene answers the phone's tilt (or the pointer): the banner stays put
      const tilt = smooth(0.2, 1, this.dusk);
      this.palace.position.x += this.look.x * this.bgDrift * 0.55 * tilt;
      this.palace.position.y += -this.look.y * Math.min(room, bb.H * 0.02) * 0.6 * tilt;
    }
    // and while the hour changes, a veil of that hour's light passes over everything
    {
      const VEIL = [0xfff1d6, 0xffe08a, 0x6f5aa0, 0xffc4a6, 0xfff6ea, 0xffa866, 0xffc98a];
      const f = sx - Math.floor(sx), from = Math.min(6, Math.floor(sx));
      this.veil.material.color.setHex(VEIL[from]);
      this.veil.material.opacity = sx < 7 ? 0.24 * Math.sin(Math.PI * f) : 0;
      this.veil.visible = this.veil.material.opacity > 0.003;
    }
    // the arch, the ledge and its flames stay in the courtyard and slide away to the left
    const courtOn = sw < 1.2;
    for (const m of [c.arch, c.diyas, ...c.flames]) m.visible = courtOn;
    // each celebration grows up from its platform as it comes in from the right
    this.events.forEach((m) => {
      const k = m.userData.k, u2 = m.material.uniforms;
      const grow = smooth(k - 0.95, k - 0.3, sw);
      u2.uGrow.value = grow;
      m.visible = grow > 0 && Math.abs(sx - k) < 1.2;
      const sh = m.userData.shadow, sc = SCENES[k];
      sh.visible = m.visible;
      const flick = sc.glow ? 0.85 + Math.sin(t * 2.1 + k) * 0.08 : 1;
      sh.material.uniforms.uOpacity.value = grow * (sc.glow ? 0.9 * flick : sc.shadow[2]);
    });
    // the hour sets the petals: each celebration has its own, the night has fireflies instead
    const here = Math.round(sw);
    this.petalCells = this.dusk > 0.35 ? null : SCENES[here].petals;
    const night = Math.max(clamp01(1 - Math.abs(sw - 3) * 1.4), smooth(0.4, 1, this.dusk) * 0.8);
    this.night = night;
    this.petals.forEach((set) => set.im.material.color.setRGB(lerp(1, 0.62, night), lerp(1, 0.6, night), lerp(1, 0.78, night)));
    this.tickFlies(dt, night);
    // the haze gathers behind the words while we stand at a celebration
    const atStop = (sw >= 0.6 ? 1 - smooth(0.1, 0.4, Math.abs(sw - Math.round(sw))) : 0) * (1 - smooth(0.0, 0.15, this.venue));
    this.evMist.material.uniforms.uOpacity.value = atStop * (1 - night) * 0.95;
    this.evMistNight.material.uniforms.uOpacity.value = atStop * night * 0.85;
    this.evMist.visible = this.evMistNight.visible = atStop > 0;
    c.bd.material.uniforms.uTime.value = t;
    const cw = c.bd.userData.w * (1.03 + Math.sin(t * 0.05) * 0.02);
    c.bd.scale.set(cw, cw, 1);
    c.flames.forEach((f) => {
      const k = f.userData;
      const flick = 0.8 + Math.sin(t * 7.3 + k.ph) * 0.06 + Math.sin(t * 12.1 + k.ph * 2) * 0.05 + Math.sin(t * 2.3 + k.ph) * 0.08;
      f.material.uniforms.uOpacity.value = flick;
      f.scale.setScalar(k.size * (0.92 + flick * 0.12));
    });

    this.tickPetals(dt);
    this.tickBanner(t);
    this.renderer.render(this.scene, cam);
  }

  // ---------------------------------------------------------------- the closing banner
  /** hang the banner composed by banner.js (replacing any earlier one, e.g. after a resize) */
  setBannerArt(art) {
    if (this.banner) {
      this.camera.remove(this.banner.group);
      this.banner.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.uniforms?.map.value.dispose(); o.material.dispose(); } });
    }
    const tex = (c) => {
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      return t;
    };
    const flat = (c, w, h, order) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false, depthTest: true }));
      m.renderOrder = order;
      return m;
    };
    const group = new THREE.Group();
    // painted rods: the bottom one sits on the roll's axis, so the rolled silk covers its middle
    const top = flat(art.top, art.Wb, art.topH, 7.3);
    top.material.depthTest = false;
    const bottom = flat(art.bottom, art.Wb, art.botH, 7.0);
    // the silk: one long strip that hangs from the top rod and winds onto the bottom one
    const segL = Math.ceil(art.Lmax / 3.5);
    const cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(art.clothW, art.Lmax, 14, segL),
      new THREE.ShaderMaterial({
        uniforms: {
          map: { value: tex(art.cloth) }, uSilk: { value: tex(art.silk) }, uTileH: { value: art.tileH }, uL: { value: 0 }, uLmax: { value: art.Lmax }, uR: { value: art.rodR },
          uR0: { value: art.rodR }, uThick: { value: 1.6 }, uTime: { value: 0 }, uW: { value: art.clothW }, uWind: { value: 1 },
        },
        vertexShader: CLOTH_VERT, fragmentShader: CLOTH_FRAG,
        transparent: true, depthTest: true, depthWrite: true, side: THREE.DoubleSide,
      }),
    );
    cloth.renderOrder = 7.1;
    cloth.frustumCulled = false;
    group.add(bottom, cloth, top);
    this.camera.add(group);
    this.banner = { group, top, bottom, cloth, art, drop: 0, len: 0 };
  }

  /** drop: 0 = above the screen, 1 = hanging in place, rolled up; len: css px of silk unrolled */
  setBanner(drop, len) {
    if (!this.banner) return;
    this.banner.drop = clamp01(drop);
    this.banner.len = Math.max(0, Math.min(this.banner.art.Lmax, len));
  }

  tickBanner(t) {
    const b = this.banner;
    if (!b) return;
    const { group, top, bottom, cloth, art } = b;
    group.visible = b.drop > 0;
    if (!group.visible) return;
    // work in css pixels at a fixed distance in front of the camera
    const D = 3, VH = innerHeight, u = (2 * D * T) / VH;
    const L = b.len, Rem = art.Lmax - L, thick = cloth.material.uniforms.uThick.value;
    const R = Math.sqrt(art.rodR * art.rodR + (thick * Rem) / Math.PI); // the roll: what is left, wound on the rod
    const U = cloth.material.uniforms;
    U.uL.value = L; U.uR.value = R; U.uTime.value = t;
    // a heavy roll damps the wind; the open silk moves more freely
    U.uWind.value = 0.35 + 0.65 * smooth(60, 500, L);
    top.position.set(0, -art.topH / 2, 0.5);
    const top0 = art.topH - 4;                          // the silk starts tucked just under the rod's painting
    cloth.position.y = -top0 - art.Lmax / 2;
    bottom.position.set(0, -top0 - L + art.rodY - art.botH / 2, R); // on the roll's axis
    // place it: lowered in from above, then hanging near the top; when longer than the screen,
    // its foot stays near the bottom edge and the top rises away
    const ytop = bannerTop(VH);
    const foot = top0 + L + R + (art.botH - art.rodY) + BANNER_FOOT; // clear of the tap hint below
    const shift = Math.max(0, ytop + foot - VH);
    const lowered = (1 - easeInOut(b.drop)) * (foot + ytop + 40);
    const y = ytop - shift - lowered;                   // css px from the top of the screen to the banner's top
    group.scale.setScalar(u);
    group.position.set(0, (VH / 2 - y) * u, -D);
    // it hangs from the cord, swinging just a little
    group.rotation.z = Math.sin(t * 0.47) * 0.006 + Math.sin(t * 0.83 + 1.2) * 0.003;
    group.rotation.x = Math.sin(t * 0.61) * 0.012;
    b.top0 = top0;
  }

  /** where a point on the silk is on the screen (css px), or null if it is still rolled up.
   *  x: css px from the silk's left edge; s: css px down the silk from its top */
  bannerPoint(x, s) {
    const b = this.banner;
    if (!b || !b.group.visible || s > b.len || b.top0 === undefined) return null;
    const p = new THREE.Vector3(x - b.art.clothW / 2, -(b.top0 + s), 0);
    b.group.updateMatrixWorld(true);
    b.group.localToWorld(p).project(this.camera);
    return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight };
  }
}

/** where the banner's top rests, css px from the top of the screen */
export const bannerTop = (VH) => Math.max(VH * 0.055, 18);
/** room kept under the banner's tassels for the tap hint and back button */
export const BANNER_FOOT = 66;

// The silk: hanging flat from the top rod down to the roll, then wound around the bottom rod as a
// spiral (each turn one silk-thickness smaller). As on a real hanging scroll it leaves from the back
// of the roll, so the roll sits just in front and shows the silk's plain back. The breeze ripples
// the hanging part.
const CLOTH_VERT = /* glsl */ `
  uniform float uL, uLmax, uR, uR0, uThick, uTime, uW, uWind;
  varying vec2 vUv;
  varying vec3 vN;
  varying float vRoll, vS;
  void main() {
    vUv = uv;
    float s = (1.0 - uv.y) * uLmax;           // distance down the silk from the top rod
    float x = position.x;
    vec3 p, n;
    if (s <= uL) {
      // still at the rod, free in the middle, steadied again by the roll's weight
      float env = smoothstep(0.0, 160.0, s) * (0.35 + 0.65 * smoothstep(0.0, 120.0, uL - s)) * uWind;
      float xn = uv.x * 2.0 - 1.0;
      float k1 = 0.016, k2 = 0.029;
      float p1 = s * k1 - uTime * 1.25 + xn * 0.9;
      float p2 = s * k2 + uTime * 0.8 - xn * 1.7;
      float A = 6.0;
      float bel = 3.5 * (1.0 - xn * xn) * (0.65 + 0.35 * sin(uTime * 0.55 + s * 0.005));
      // soft folds running down the length, the way hanging silk settles, drifting slowly
      float fw = 7.5, pf = xn * fw + uTime * 0.35 + s * 0.0035;
      float B = 3.2 * smoothstep(0.0, 260.0, s);
      float z = env * (A * (sin(p1) + 0.4 * sin(p2)) + bel) + B * sin(pf) * uWind;
      float dzds = env * A * (k1 * cos(p1) + 0.4 * k2 * cos(p2));
      float dzdx = env * (A * (0.9 * cos(p1) - 0.4 * 1.7 * cos(p2)) * 2.0 / uW + 3.5 * (-2.0 * xn) * 2.0 / uW)
                 + B * cos(pf) * fw * 2.0 / uW * uWind;
      p = vec3(x, -s, z);
      n = normalize(vec3(-dzdx, dzds, 1.0));   // y runs opposite to s
    } else {
      float d = s - uL;                          // how far into the roll
      float r = sqrt(max(uR * uR - uThick * d / 3.14159265, uR0 * uR0));
      float th = 6.2831853 * (uR - r) / uThick;   // one turn for every silk-thickness the radius shrinks
      p = vec3(x, -uL - r * sin(th), uR - r * cos(th));
      n = vec3(0.0, -sin(th), -cos(th));         // outward from the rod
    }
    vRoll = s > uL ? 1.0 : 0.0;
    vS = s;
    p.y += uLmax * 0.5;                          // the mesh is centred; its top is the rod
    vN = n;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const CLOTH_FRAG = /* glsl */ `
  uniform sampler2D map, uSilk;
  uniform float uTileH;
  varying vec2 vUv;
  varying vec3 vN;
  varying float vRoll, vS;
  void main() {
    vec3 N = normalize(vN);
    vec4 c;
    bool back = false;
    if (vRoll > 0.5) {
      c = texture2D(uSilk, vec2(1.0 - vUv.x, fract(vS / uTileH)));   // the plain back, wound outward
    } else {
      c = texture2D(map, vUv);
      if (!gl_FrontFacing) { N = -N; back = true; }
    }
    // warm lamplight from the palace below and in front, a cool night fill from above
    vec3 L1 = normalize(vec3(0.38, -0.45, 1.0));
    vec3 L2 = normalize(vec3(-0.25, 0.75, 0.6));
    float d1 = max(dot(N, L1), 0.0), d2 = max(dot(N, L2), 0.0);
    vec3 light = vec3(0.30, 0.28, 0.31) + d1 * vec3(0.74, 0.66, 0.5) + d2 * vec3(0.16, 0.17, 0.27);
    // silk has a soft sheen where it turns toward the light
    float sheen = pow(max(dot(reflect(-L1, N), vec3(0.0, 0.0, 1.0)), 0.0), 16.0) * 0.12;
    // surfaces turning away from us (the roll's top and underside, the far side of a fold) fall darker
    float facing = mix(0.42, 1.0, pow(max(N.z, 0.0), 0.7));
    vec3 col = c.rgb * light * facing + sheen * vec3(1.0, 0.88, 0.7);
    if (back) col *= 0.5;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;
