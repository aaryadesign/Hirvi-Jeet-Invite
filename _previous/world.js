import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import gsap from 'gsap';
import {
  doorTexture, wallTexture, mandalaTexture, glowTexture, marigoldPetalTexture, rosePetalTexture,
} from './textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (t) => t * t * (3 - 2 * t);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const BG = '#120705';
const MARIGOLD_ORANGE = ['#e9690b', '#ee7a0e', '#e35d09', '#f08414'];
const MARIGOLD_YELLOW = ['#f5a516', '#f7b425', '#f2a010'];

// Film grain + gentle warm grade, applied after tone mapping.
const GrainShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      c.rgb = mix(c.rgb, c.rgb * vec3(1.04, 1.0, .93), .6);
      c.rgb += vec3(.012, .006, .004);
      float n = h(vUv * 1200. + fract(uTime) * 91.) - .5;
      c.rgb += n * .045;
      gl_FragColor = c;
    }`,
};

export class World {
  constructor(canvas) {
    this.canvas = canvas;
    this.clock = new THREE.Clock();
    this.scroll = 0;
    this.scrollSmooth = 0;
    this.intro = 0;
    this.anim = [];
    this.scenes = [];
    this.strands = [];
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._a = new THREE.Vector3();
    this._b = new THREE.Vector3();
    this._c = new THREE.Vector3();
    this.fps = [];
    this.quality = 'high';
  }

  init() {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' }));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    r.setPixelRatio(this.dpr);
    r.setSize(innerWidth, innerHeight, false);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.1;

    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color(BG);
    scene.fog = new THREE.FogExp2(new THREE.Color(BG), 0.068);
    scene.environment = this.makeEnv();
    scene.environmentIntensity = 0.55;

    this.camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 200);
    scene.add(this.camera);

    scene.add(new THREE.HemisphereLight(0xffd6a8, 0x1a0806, 0.42));
    const fill = new THREE.DirectionalLight(0xffb070, 0.45);
    fill.position.set(0.5, 2.5, 10);
    scene.add(fill);
    const moon = new THREE.DirectionalLight(0xffe0c0, 0.25);
    moon.position.set(-4, 8, 6);
    scene.add(moon);
    // one warm "candle" key light that travels with the story
    this.key = new THREE.PointLight(0xff9a4a, 0, 16, 1.6);
    scene.add(this.key);

    this.tex = { glow: glowTexture() };
    this.geo = { marigold: this.marigoldGeometry(3), marigoldLo: this.marigoldGeometry(2), leaf: this.leafGeometry() };
    this.mat = {
      brass: new THREE.MeshStandardMaterial({ color: 0xb08a4c, metalness: 1, roughness: 0.38 }),
      brassDark: new THREE.MeshStandardMaterial({ color: 0x7d5f2e, metalness: 1, roughness: 0.5 }),
      wood: new THREE.MeshStandardMaterial({ color: 0x3a140d, roughness: 0.7 }),
      velvet: new THREE.MeshStandardMaterial({ color: 0x6e1214, roughness: 0.92, side: THREE.DoubleSide }),
      cloth: new THREE.MeshStandardMaterial({ color: 0xeadcc4, roughness: 0.95, side: THREE.DoubleSide, transparent: true, opacity: 0.88 }),
      clay: new THREE.MeshStandardMaterial({ color: 0x8a3b1c, roughness: 0.85 }),
      flame: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 1.55, 0.5), toneMapped: false }),
      core: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.8, 2.0), toneMapped: false }),
      marigold: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, emissive: 0x2a0c00 }),
      leaf: new THREE.MeshStandardMaterial({ color: 0x2c4f1c, roughness: 0.55, side: THREE.DoubleSide }),
    };

    this.buildFloor();
    this.buildMotes();
    this.buildPetals();

    this.buildGate();
    this.buildHero();     // 0
    this.buildInvite();   // 1
    this.buildBells();    // 2
    this.buildMandap();   // 3
    this.buildLake();     // 4
    this.buildLanterns(); // 5

    const comp = (this.composer = new EffectComposer(r));
    comp.setPixelRatio(this.dpr);
    comp.setSize(innerWidth, innerHeight);
    comp.addPass(new RenderPass(scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.45, 0.6, 1.1);
    comp.addPass(this.bloom);
    comp.addPass(new OutputPass());
    this.grain = new ShaderPass(GrainShader);
    comp.addPass(this.grain);

    addEventListener('resize', () => this.resize());
    this.resize();
    r.setAnimationLoop(() => this.tick());
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.camera.aspect = w / h;
    this.camera.fov = w / h > 1 ? 42 : 50;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w / 2, h / 2);
  }

  // A dim, warm room so metal reflects candlelight rather than a bright studio.
  makeEnv() {
    const env = new THREE.Scene();
    env.background = new THREE.Color('#0c0403');
    env.add(new THREE.Mesh(new THREE.BoxGeometry(20, 10, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.03, 0.012, 0.008), side: THREE.BackSide })));
    const panel = (c, x, y, z, w, h) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      env.add(m);
    };
    panel(new THREE.Color(5, 2.2, 0.7), -5, -1, 6, 2.5, 1.5);
    panel(new THREE.Color(4, 1.8, 0.6), 6, -2, 3, 2, 1.2);
    panel(new THREE.Color(0.7, 0.55, 0.42), 0, 4.8, 0, 8, 4);
    panel(new THREE.Color(1.6, 0.6, 0.25), 0, -1, -8, 6, 2);
    return new THREE.PMREMGenerator(this.renderer).fromScene(env, 0.03).texture;
  }

  // ------------------------------------------------------------ shared pieces
  marigoldGeometry(detail) {
    let g = new THREE.IcosahedronGeometry(1, detail);
    const k = detail >= 3 ? 1 : 0.6;
    g.deleteAttribute('normal');
    g.deleteAttribute('uv');
    g = mergeVertices(g);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const a = Math.atan2(v.z, v.x), b = Math.acos(v.y);
      const ruffle = 0.5 + 0.5 * Math.sin(a * 13 * k + b * 4) * Math.sin(b * 11 * k + a * 3);
      const fine = detail >= 3 ? 0.5 + 0.5 * Math.sin(a * 31 + b * 27) : 0.5;
      const d = 0.8 + 0.17 * ruffle + 0.06 * fine;
      v.multiplyScalar(d);
      v.y *= 0.88;
      p.setXYZ(i, v.x, v.y, v.z);
      const shade = 0.38 + 0.62 * Math.pow(clamp01((d - 0.8) / 0.23), 0.7);
      col[i * 3] = shade; col[i * 3 + 1] = shade * 0.9; col[i * 3 + 2] = shade * 0.8;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }

  leafGeometry() {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.bezierCurveTo(0.07, 0.06, 0.07, 0.24, 0, 0.42);
    s.bezierCurveTo(-0.07, 0.24, -0.07, 0.06, 0, 0);
    const g = new THREE.ShapeGeometry(s, 10);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      p.setZ(i, -Math.abs(x) * 0.7 + y * y * 0.25);
    }
    g.computeVertexNormals();
    return g;
  }

  /** A vertical string of marigolds (ladi), swaying from its top. Coordinates are in the parent's frame. */
  strand({ x, z, top, len, size = 1, rose = true, parent, hi = false }) {
    const pivot = new THREE.Group();
    pivot.position.set(x, top, z);
    const step = 0.082 * size;
    const n = Math.max(2, Math.floor(len / step));
    const im = new THREE.InstancedMesh(hi ? this.geo.marigold : this.geo.marigoldLo, this.mat.marigold, n + 1);
    const d = new THREE.Object3D();
    const c = new THREE.Color();
    const yellowFirst = Math.random() > 0.5;
    for (let i = 0; i < n; i++) {
      d.position.set(rand(-0.008, 0.008), -i * step, rand(-0.008, 0.008));
      d.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6));
      d.scale.setScalar(0.056 * size * rand(0.9, 1.12));
      let hex = (Math.floor(i / 9) % 2 === 0) === yellowFirst ? pick(MARIGOLD_YELLOW) : pick(MARIGOLD_ORANGE);
      if (rose && i % 9 === 8) { hex = '#8a0f1e'; d.scale.multiplyScalar(1.1); }
      d.updateMatrix();
      im.setMatrixAt(i, d.matrix);
      im.setColorAt(i, c.set(hex).offsetHSL(rand(-0.01, 0.01), 0, rand(-0.04, 0.04)));
    }
    d.position.set(0, -n * step - 0.02, 0);
    d.scale.setScalar(0.03 * size);
    d.updateMatrix();
    im.setMatrixAt(n, d.matrix);
    im.setColorAt(n, c.set('#8a0f1e'));
    pivot.add(im);
    pivot.userData = { ph: rand(0, 10), amp: rand(0.008, 0.02) };
    (parent || this.scene).add(pivot);
    this.strands.push(pivot);
    return pivot;
  }

  makeDiya(scale = 1) {
    const g = new THREE.Group();
    const prof = [[0, 0], [0.15, 0], [0.24, 0.04], [0.3, 0.1], [0.32, 0.16], [0.29, 0.165], [0.25, 0.12], [0.16, 0.085], [0, 0.075]]
      .map(([a, b]) => new THREE.Vector2(a, b));
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), this.mat.clay);
    bowl.scale.set(1, 1, 0.78);
    g.add(bowl);
    const spout = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.18, 12, 1, true), this.mat.clay);
    spout.rotation.x = Math.PI / 2;
    spout.position.set(0, 0.14, 0.27);
    g.add(spout);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 12), this.mat.flame);
    flame.scale.set(0.8, 2.3, 0.8);
    flame.position.set(0, 0.25, 0.3);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), this.mat.core);
    core.scale.set(1, 1.8, 1);
    core.position.set(0, 0.225, 0.3);
    g.add(flame, core);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.glow, color: 0xffa050, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.4 }));
    glow.scale.setScalar(0.7);
    glow.position.copy(flame.position);
    g.add(glow);
    g.scale.setScalar(scale);
    const seed = Math.random() * 10;
    this.anim.push((t) => {
      if (!g.parent?.visible) return;
      const f = 1 + Math.sin(t * 13 + seed) * 0.06 + Math.sin(t * 5.7 + seed * 2) * 0.05 + Math.sin(t * 23 + seed) * 0.03;
      flame.scale.set(0.8, 2.3 * f, 0.8);
      flame.rotation.z = Math.sin(t * 3.1 + seed) * 0.08;
      glow.material.opacity = 0.32 + 0.1 * f;
    });
    return g;
  }

  addScene(group, anchor, onProgress = () => {}) {
    this.scene.add(group);
    this.scenes.push({ group, anchor, onProgress });
  }

  // ------------------------------------------------------------ ambience
  buildFloor() {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 150), new THREE.MeshStandardMaterial({ color: 0x0f0504, roughness: 0.42, metalness: 0.35 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -60);
    this.scene.add(floor);
  }

  buildMotes() {
    const N = 320;
    const pos = new Float32Array(N * 3), ph = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos.set([rand(-6, 6), rand(0.2, 7), rand(6, -105)], i * 3);
      ph[i] = rand(0, 100);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPR: { value: this.dpr } },
      vertexShader: `
        attribute float aPhase; uniform float uTime; uniform float uPR; varying float vA;
        void main(){
          vec3 p = position;
          p.y += sin(uTime*.15 + aPhase)*.35; p.x += sin(uTime*.11 + aPhase*1.7)*.3;
          vec4 mv = modelViewMatrix * vec4(p,1.);
          gl_PointSize = min(9. * uPR / -mv.z, 4. * uPR);
          vA = (.5 + .5*sin(uTime*.6 + aPhase*3.)) * smoothstep(1., 3., -mv.z) * .35;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord-.5); gl_FragColor = vec4(vec3(1.,.72,.42), smoothstep(.5,0.,d)*vA); }`,
    });
    this.scene.add(new THREE.Points(geo, mat));
    this.anim.push((t) => { mat.uniforms.uTime.value = t; });
  }

  /** Petals that fall like petals: rocking, slowing at each swing, drifting on a slow breeze. */
  buildPetals() {
    // place a petal somewhere inside the view frustum; yf = -1..1 of the frame height, >1 above it
    const spawn = (yf, v = V()) => {
      const z = -rand(1.6, 7);
      const h = -z * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      return v.set(rand(-1.1, 1.1) * h * this.camera.aspect, yf * h, z);
    };
    this.spawnPetal = spawn;
    const mk = (tex, count, sizes, fall, aspect) => {
      const geo = new THREE.PlaneGeometry(aspect, 1, 5, 6);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i);
        p.setZ(i, x * x * 1.4 + (y + 0.5) * (y + 0.5) * 0.18);
      }
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({
        map: tex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.65,
        emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.5,
      });
      const im = new THREE.InstancedMesh(geo, mat, count);
      im.frustumCulled = false;
      const data = [];
      for (let i = 0; i < count; i++) {
        data.push({
          p: spawn(rand(-1, 1)),
          s: rand(sizes[0], sizes[1]),
          fall: rand(fall[0], fall[1]),
          ph: rand(0, 6.28), freq: rand(1.1, 2.0), amp: rand(0.15, 0.35),
          spin: rand(-0.8, 0.8), yaw: rand(0, 6.28), tilt: rand(-0.6, 0.6),
          alive: true,
        });
      }
      this.camera.add(im);
      return { im, data };
    };
    this.petalSets = [
      { ...mk(marigoldPetalTexture(), 90, [0.075, 0.11], [0.22, 0.38], 0.66), base: 22, target: 22 },
      { ...mk(rosePetalTexture(), 30, [0.1, 0.15], [0.3, 0.46], 1), base: 7, target: 7 },
    ];
    this.petalSets.forEach((set) => set.data.forEach((q, i) => (q.alive = i < set.base)));
    const d = new THREE.Object3D();
    d.rotation.order = 'YXZ';
    const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    this.anim.push((t, dt) => {
      const wind = Math.sin(t * 0.13) * 0.18 + Math.sin(t * 0.41 + 1.3) * 0.08;
      for (const set of this.petalSets) {
        const { im, data } = set;
        for (let i = 0; i < data.length; i++) {
          const q = data[i];
          if (!q.alive) { im.setMatrixAt(i, hidden); continue; }
          q.ph += dt * q.freq;
          q.p.x += (wind + Math.cos(q.ph) * q.amp) * dt;
          q.p.y -= q.fall * (0.55 + 0.45 * Math.abs(Math.cos(q.ph))) * dt;
          q.yaw += q.spin * dt;
          const lim = -q.p.z * 0.6;
          if (q.p.y < -lim * 1.1 || Math.abs(q.p.x) > lim * 1.4) {
            if (i < set.target) spawn(rand(1.1, 1.4), q.p);
            else { q.alive = false; im.setMatrixAt(i, hidden); continue; }
          }
          d.position.copy(q.p);
          d.rotation.set(q.tilt + Math.cos(q.ph) * 0.5, q.yaw, Math.sin(q.ph) * 0.85);
          d.scale.setScalar(q.s);
          d.updateMatrix();
          im.setMatrixAt(i, d.matrix);
        }
        im.instanceMatrix.needsUpdate = true;
      }
    });
  }

  shower() {
    for (const set of this.petalSets) {
      set.target = set.data.length;
      set.data.forEach((q, i) => {
        if (i >= set.base) { q.alive = true; this.spawnPetal(rand(0.6, 2.2), q.p); }
      });
      setTimeout(() => (set.target = set.base), 5000);
    }
  }

  // ------------------------------------------------------------ gate
  buildGate() {
    const g = (this.gate = new THREE.Group());
    const W = 1.6, SH = 4.6;
    const wall = new THREE.Shape();
    wall.moveTo(-30, -2); wall.lineTo(30, -2); wall.lineTo(30, 30); wall.lineTo(-30, 30); wall.lineTo(-30, -2);
    const hole = new THREE.Path();
    hole.moveTo(-W, 0); hole.lineTo(-W, SH); hole.absarc(0, SH, W, Math.PI, 0, true); hole.lineTo(W, 0); hole.lineTo(-W, 0);
    wall.holes.push(hole);
    const wt = wallTexture();
    wt.repeat.set(0.8, 0.8);
    const wallMesh = new THREE.Mesh(new THREE.ShapeGeometry(wall, 24), new THREE.MeshStandardMaterial({ map: wt, roughness: 0.95 }));
    wallMesh.position.z = -0.05;
    g.add(wallMesh);

    const frame = new THREE.Shape();
    const o = W + 0.32;
    frame.moveTo(-o, 0); frame.lineTo(-o, SH); frame.absarc(0, SH, o, Math.PI, 0, true); frame.lineTo(o, 0); frame.lineTo(-o, 0);
    const inner = new THREE.Path();
    inner.moveTo(-W, 0); inner.lineTo(-W, SH); inner.absarc(0, SH, W, Math.PI, 0, true); inner.lineTo(W, 0); inner.lineTo(-W, 0);
    frame.holes.push(inner);
    const frameGeo = new THREE.ExtrudeGeometry(frame, { depth: 0.28, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 3, curveSegments: 48 });
    const frameMesh = new THREE.Mesh(frameGeo, new THREE.MeshStandardMaterial({ color: 0x2a100b, roughness: 0.6 }));
    frameMesh.position.z = -0.08;
    g.add(frameMesh);
    const pts = [];
    for (let i = 0; i <= 60; i++) {
      const a = Math.PI - (i / 60) * Math.PI;
      pts.push(V(Math.cos(a) * (W + 0.16), SH + Math.sin(a) * (W + 0.16), 0));
    }
    const inlay = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-W - 0.16, 0, 0), ...pts, V(W + 0.16, 0, 0)]), 140, 0.022, 8), this.mat.brass);
    inlay.position.z = 0.25;
    g.add(inlay);

    const tex = doorTexture();
    const doorMat = new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 1.5, roughness: 0.55, metalness: 0.25 });
    const mkDoor = (side) => {
      const s = new THREE.Shape();
      const w = W - 0.012;
      if (side < 0) { s.moveTo(0, 0); s.lineTo(w, 0); s.lineTo(w, SH + W); s.absarc(W, SH, W, Math.PI / 2, Math.PI, false); s.lineTo(0, 0); }
      else { s.moveTo(0, 0); s.lineTo(-w, 0); s.lineTo(-w, SH + W); s.absarc(-W, SH, W, Math.PI / 2, 0, true); s.lineTo(0, 0); }
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 32 });
      const uv = geo.attributes.uv, p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) uv.setXY(i, side < 0 ? p.getX(i) / W : (p.getX(i) + W) / W, p.getY(i) / (SH + W));
      const mesh = new THREE.Mesh(geo, doorMat);
      const knock = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.018, 10, 32), this.mat.brass);
      knock.position.set(side < 0 ? W - 0.28 : -W + 0.28, 2.42, 0.17);
      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), this.mat.brass);
      boss.position.set(knock.position.x, 2.54, 0.15);
      const pivot = new THREE.Group();
      pivot.position.set(side * W, 0, -0.02);
      pivot.add(mesh, knock, boss);
      return pivot;
    };
    this.doorL = mkDoor(-1);
    this.doorR = mkDoor(1);
    g.add(this.doorL, this.doorR);

    this.gateGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.glow, color: 0xffc58a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    this.gateGlow.scale.set(7, 9, 1);
    this.gateGlow.position.set(0, 2.6, -1.5);
    g.add(this.gateGlow);

    this.toran(g, -2.1, 2.1, 6.55, 0.38, 0.42);
    for (const s of [-1, 1]) {
      this.strand({ x: s * 1.78, z: 0.5, top: 6.4, len: 5.6, size: 1.25, parent: g, hi: true });
      this.strand({ x: s * 1.98, z: 0.42, top: 6.4, len: 4.6, size: 1.15, parent: g });
    }
    for (const s of [-1, 1]) {
      const dy = this.makeDiya(0.9);
      dy.position.set(s * 1.0, 0, 1.3);
      dy.rotation.y = s * -0.3;
      g.add(dy);
    }
    const warm = new THREE.PointLight(0xff9447, 16, 10, 1.5);
    warm.position.set(0, 0.7, 2.2);
    g.add(warm);
    this.anim.push(() => { warm.intensity = 16 * Math.pow(1 - this.intro, 2); });

    this.scene.add(g);
    this.gateAnchor = { cam: V(0, 3.1, 9.4), look: V(0, 3.05, 0), light: V(0, 2.6, 3.2) };
  }

  toran(parent, x0, x1, y, sag, z, size = 1.35) {
    const step = 0.08 * size;
    const n = Math.round((x1 - x0) / step);
    const im = new THREE.InstancedMesh(this.geo.marigold, this.mat.marigold, n + 1);
    const leaves = [];
    const d = new THREE.Object3D();
    const c = new THREE.Color();
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t;
      const yy = y - sag * (1 - Math.pow(2 * t - 1, 2));
      d.position.set(x, yy, z);
      d.rotation.set(rand(0, 6), rand(0, 6), 0);
      d.scale.setScalar(0.058 * size * rand(0.92, 1.1));
      d.updateMatrix();
      im.setMatrixAt(i, d.matrix);
      im.setColorAt(i, c.set(Math.floor(i / 7) % 2 ? pick(MARIGOLD_YELLOW) : pick(MARIGOLD_ORANGE)));
      if (i % 3 === 1) leaves.push(V(x, yy - 0.05 * size, z + 0.03));
    }
    parent.add(im);
    const lm = new THREE.InstancedMesh(this.geo.leaf, this.mat.leaf, leaves.length);
    leaves.forEach((p, i) => {
      d.position.copy(p);
      d.rotation.set(rand(-0.15, 0.15), rand(-0.4, 0.4), Math.PI + rand(-0.18, 0.18));
      d.scale.setScalar(size * rand(0.85, 1.1));
      d.updateMatrix();
      lm.setMatrixAt(i, d.matrix);
    });
    parent.add(lm);
  }

  openGate() {
    return new Promise((resolve) => {
      gsap.timeline({ onComplete: resolve })
        .to(this.doorL.rotation, { y: 1.85, duration: 2.8, ease: 'power2.inOut' }, 0)
        .to(this.doorR.rotation, { y: -1.85, duration: 2.9, ease: 'power2.inOut' }, 0.05)
        .to(this.gateGlow.material, { opacity: 0.55, duration: 1.4, ease: 'sine.out' }, 0.3)
        .to(this.gateGlow.material, { opacity: 0, duration: 1.6 }, 2.4)
        .call(() => this.shower(), null, 0.9)
        .to(this, { intro: 1, duration: 3.6, ease: 'power2.inOut' }, 1.0);
    });
  }

  // ------------------------------------------------------------ 0 · hero
  buildHero() {
    const g = new THREE.Group();
    const Z = -10;
    const mandala = new THREE.Mesh(new THREE.CircleGeometry(3.1, 96), new THREE.MeshBasicMaterial({ map: mandalaTexture(), transparent: true, opacity: 0.2, depthWrite: false }));
    mandala.position.set(0, 2.7, Z - 5);
    g.add(mandala);
    this.toran(g, -2.6, 2.6, 5.55, 0.45, Z + 1.6);
    for (const [x, zz, len] of [[-2.35, 1.5, 4.6], [2.35, 1.5, 4.6], [-2.8, 0.6, 5.2], [2.8, 0.6, 5.2], [-1.6, -2.2, 3.4], [1.7, -2.4, 3.0]]) {
      this.strand({ x, z: Z + zz, top: 6.2, len, parent: g });
    }
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const dy = this.makeDiya(0.75);
      dy.position.set((t - 0.5) * 3.4, 0, Z + 2.3 - Math.sin(t * Math.PI) * 0.9);
      dy.rotation.y = (t - 0.5) * -0.6;
      g.add(dy);
    }
    this.anim.push((t) => { if (g.visible && !this.reduced) mandala.rotation.z = t * 0.012; });
    this.addScene(g, { cam: V(0, 2.55, -3), look: V(0, 2.5, Z), light: V(0, 0.9, Z + 3.2), li: 22 });
  }

  // ------------------------------------------------------------ 1 · invitation: a curtain of ladis
  buildInvite() {
    const g = new THREE.Group();
    const spots = [];
    for (let z = -13; z > -24; z -= 1.3) for (const s of [-1, 1]) spots.push([s * rand(0.9, 2.6), z + rand(-0.4, 0.4)]);
    for (let i = 0; i < 16; i++) spots.push([rand(-3.6, 3.6), rand(-25, -32)]);
    spots.forEach(([x, z]) => this.strand({ x, z, top: rand(6.6, 8), len: rand(3.2, 6.2), size: rand(0.95, 1.1), parent: g }));
    this.addScene(g, { cam: V(0.35, 2.7, -17.5), look: V(0, 2.6, -27), light: V(0.5, 2.2, -20.5), li: 26 });
  }

  // ------------------------------------------------------------ 2 · temple bells
  buildBells() {
    const g = new THREE.Group();
    g.position.set(0, 0, -40);
    const prof = [[0, 1.32], [0.09, 1.32], [0.15, 1.26], [0.19, 1.12], [0.22, 0.92], [0.28, 0.68], [0.37, 0.4], [0.5, 0.15], [0.6, 0.03], [0.63, -0.02], [0.6, -0.04], [0.55, -0.02]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    const bellGeo = new THREE.LatheGeometry(prof, 56);
    const bellMat = this.mat.brass.clone();
    bellMat.side = THREE.DoubleSide;
    bellMat.roughness = 0.3;
    bellMat.envMapIntensity = 2.2;
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0x5a1a12, roughness: 0.9 });
    const mkBell = (scale, rope, x, top, z) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, top, z);
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, rope, 6), ropeMat);
      r.position.y = -rope / 2;
      pivot.add(r);
      const bell = new THREE.Group();
      bell.position.y = -rope - 1.32 * scale;
      const body = new THREE.Mesh(bellGeo, bellMat);
      body.scale.setScalar(scale);
      bell.add(body);
      for (const [y, rr] of [[0.3, 0.44], [0.75, 0.255]]) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 48), this.mat.brassDark);
        band.scale.set(rr * scale, rr * scale, scale);
        band.rotation.x = Math.PI / 2;
        band.position.y = y * scale;
        bell.add(band);
      }
      const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.09 * scale, 14, 10), this.mat.brassDark);
      clapper.position.y = 0.02 * scale;
      bell.add(clapper);
      pivot.add(bell);
      g.add(pivot);
      return pivot;
    };
    this.bells = [mkBell(1.0, 2.3, 0, 7.2, 0), mkBell(0.5, 2.6, -1.25, 7.2, -0.7), mkBell(0.55, 2.0, 1.3, 7.2, -0.5)];
    for (const [x, z, len] of [[-0.62, 0.35, 3.2], [0.66, 0.3, 3.5], [-1.9, -0.3, 4.6], [1.95, -0.2, 4.2], [-2.6, -1.4, 5.0], [2.5, -1.6, 5.4], [-0.3, -2.2, 4.4], [0.9, -2.6, 5.0]]) {
      this.strand({ x, z, top: 7.4, len, parent: g });
    }
    this.anim.push((t) => {
      if (!g.visible || this.reduced) return;
      this.bells.forEach((b, i) => { b.rotation.x = Math.sin(t * (0.9 + i * 0.13) + i) * 0.015; });
    });
    this.addScene(g, { cam: V(0, 3.0, -33), look: V(0, 2.5, -40), light: V(0.4, 4.0, -37.6), li: 34 });
  }

  ringBell() {
    const [main, b1, b2] = this.bells;
    gsap.killTweensOf(main.rotation);
    gsap.timeline()
      .to(main.rotation, { z: 0.22, duration: 0.35, ease: 'power2.out' })
      .to(main.rotation, { z: -0.17, duration: 0.7, ease: 'sine.inOut' })
      .to(main.rotation, { z: 0.1, duration: 0.7, ease: 'sine.inOut' })
      .to(main.rotation, { z: -0.05, duration: 0.7, ease: 'sine.inOut' })
      .to(main.rotation, { z: 0, duration: 0.8, ease: 'sine.out' });
    [b1, b2].forEach((b, i) => {
      gsap.killTweensOf(b.rotation);
      gsap.timeline({ delay: 0.15 + i * 0.1 })
        .to(b.rotation, { z: i ? -0.12 : 0.12, duration: 0.4, ease: 'sine.out' })
        .to(b.rotation, { z: i ? 0.07 : -0.07, duration: 0.6, ease: 'sine.inOut' })
        .to(b.rotation, { z: 0, duration: 0.8, ease: 'sine.out' });
    });
  }

  // ------------------------------------------------------------ 3 · mandap & agni
  buildMandap() {
    const g = new THREE.Group();
    g.position.set(0, 0, -57);
    g.rotation.y = -0.5;
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.24, 3.4), this.mat.wood);
    base.position.y = 0.12;
    g.add(base);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(3.46, 0.03, 3.46), this.mat.brassDark);
    edge.position.y = 0.245;
    g.add(edge);
    const corners = [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]];
    for (const [x, z] of corners) {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 3.1, 20), this.mat.brass);
      shaft.position.set(x, 1.8, z);
      g.add(shaft);
      for (const y of [0.32, 1.2, 2.4, 3.3]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 8, 24), this.mat.brassDark);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(x, y, z);
        g.add(ring);
      }
    }
    const canopy = new THREE.Group();
    canopy.position.y = 3.36;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.4, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), this.mat.velvet);
    dome.scale.y = 0.62;
    canopy.add(dome);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.035, 8, 96), this.mat.brass);
    rim.rotation.x = Math.PI / 2;
    canopy.add(rim);
    const beam = new THREE.BoxGeometry(2.75, 0.09, 0.09);
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(beam, this.mat.brassDark);
      const s = i < 2 ? 1 : -1;
      if (i % 2) { b.rotation.y = Math.PI / 2; b.position.x = 1.3 * s; } else b.position.z = 1.3 * s;
      canopy.add(b);
    }
    const kalash = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.13, 0.02], [0.18, 0.12], [0.12, 0.25], [0.06, 0.28], [0.09, 0.33], [0.02, 0.5], [0, 0.56]].map(([x, y]) => new THREE.Vector2(x, y)), 24), this.mat.brass);
    kalash.position.y = 0.86;
    canopy.add(kalash);
    const dg = new THREE.PlaneGeometry(2.6, 0.7, 24, 6);
    const dp = dg.attributes.position;
    for (let i = 0; i < dp.count; i++) {
      const x = dp.getX(i), y = dp.getY(i);
      dp.setY(i, y - (1 - Math.pow(x / 1.3, 2)) * 0.38 * ((0.35 - y) / 0.7));
      dp.setZ(i, Math.sin(x * 9) * 0.025);
    }
    dg.computeVertexNormals();
    for (let i = 0; i < 4; i++) {
      const dr = new THREE.Mesh(dg, this.mat.cloth);
      const a = (i * Math.PI) / 2;
      dr.rotation.y = a;
      dr.position.set(Math.sin(a) * 1.32, -0.36, Math.cos(a) * 1.32);
      canopy.add(dr);
    }
    g.add(canopy);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      this.strand({ x: Math.cos(a) * 1.36, z: Math.sin(a) * 1.36, top: 3.34, len: rand(0.5, 0.8), size: 0.8, parent: g, rose: false });
    }
    for (const [x, z] of corners) this.strand({ x: x * 1.04, z: z * 1.04, top: 3.3, len: 2.9, size: 0.9, parent: g });

    const kund = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.24, 4, 1), this.mat.brassDark);
    kund.rotation.y = Math.PI / 4;
    kund.position.y = 0.36;
    g.add(kund);
    const ash = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.02, 4), new THREE.MeshStandardMaterial({ color: 0x2a1208, roughness: 1, emissive: 0x5a1800 }));
    ash.rotation.y = Math.PI / 4;
    ash.position.y = 0.48;
    g.add(ash);

    const N = 140;
    const seed = new Float32Array(N);
    for (let i = 0; i < N; i++) seed[i] = Math.random();
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    fg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const fireMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPR: { value: this.dpr } },
      vertexShader: `
        attribute float aSeed; uniform float uTime; uniform float uPR; varying float vT;
        void main(){
          float t = fract(uTime * (.7 + aSeed*.6) + aSeed*7.);
          float ang = aSeed * 60.;
          float rad = (1. - t) * .2 * fract(aSeed*13.);
          vec3 p = vec3(cos(ang)*rad + sin(uTime*4.+aSeed*20.)*.03*t, .5 + t * .85, sin(ang)*rad);
          vec4 mv = modelViewMatrix * vec4(p,1.);
          gl_PointSize = min((70. * (1. - t*.8)) * uPR / -mv.z, 60.*uPR);
          vT = t;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying float vT;
        void main(){
          float d = length(gl_PointCoord-.5); float a = smoothstep(.5,0.,d);
          vec3 c = mix(vec3(2.6,1.9,.9), vec3(1.6,.35,.08), smoothstep(.0,.55,vT));
          gl_FragColor = vec4(c*a, a*(1.-vT)*.7);
        }`,
    });
    const fire = new THREE.Points(fg, fireMat);
    fire.frustumCulled = false;
    g.add(fire);
    for (const [x, z] of [[-1.85, 1.85], [1.85, 1.85], [1.85, -1.85]]) {
      const dy = this.makeDiya(0.7);
      dy.position.set(x, 0, z);
      g.add(dy);
    }
    this.anim.push((t) => {
      if (!g.visible) return;
      fireMat.uniforms.uTime.value = t;
      if (this.activeScene === 3) this.key.intensity = this.keyBase * (1 + Math.sin(t * 11) * 0.08 + Math.sin(t * 6.3) * 0.07);
    });
    this.addScene(g, { cam: V(0, 2.5, -45.2), look: V(0, 0.15, -57), light: V(0, 1.6, -57), li: 13 });
  }

  // ------------------------------------------------------------ 4 · floating diyas
  buildLake() {
    const g = new THREE.Group();
    const Z = -75;
    const N = 44;
    const prof = [[0, 0], [0.15, 0], [0.24, 0.05], [0.3, 0.12], [0.32, 0.16], [0.29, 0.165], [0.24, 0.11], [0.15, 0.08], [0, 0.07]].map(([a, b]) => new THREE.Vector2(a, b));
    const bowls = new THREE.InstancedMesh(new THREE.LatheGeometry(prof, 18), this.mat.clay, N);
    const fgeo = new THREE.SphereGeometry(0.045, 10, 8);
    fgeo.scale(0.8, 2.3, 0.8);
    const flames = new THREE.InstancedMesh(fgeo, this.mat.flame, N);
    const gp = new Float32Array(N * 3);
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(gp, 3));
    const glows = new THREE.Points(gg, new THREE.PointsMaterial({ map: this.tex.glow, size: 0.55, color: 0xff9a40, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
    glows.frustumCulled = false;
    g.add(bowls, flames, glows);
    const items = [];
    for (let i = 0; i < N; i++) {
      const a = i * 2.39996, r = 1.6 + Math.sqrt(i) * 1.2;
      items.push({ x: Math.cos(a) * r * 1.3, z: Z + Math.sin(a) * r, s: rand(0.75, 1.1), ph: rand(0, 6.28) });
    }
    const petal = new THREE.SphereGeometry(0.1, 12, 8);
    petal.scale(0.48, 0.22, 1.35);
    petal.translate(0, 0.04, 0.12);
    const lotusMat = new THREE.MeshStandardMaterial({ color: 0xe9a0ad, roughness: 0.6, emissive: 0x2a0a10 });
    const padMat = new THREE.MeshStandardMaterial({ color: 0x24401c, roughness: 0.5 });
    for (const [x, z] of [[-1.8, Z + 2.2], [2.3, Z + 1.0], [0.4, Z + 3.0], [-3.4, Z - 1.5], [3.6, Z - 2.6]]) {
      const lotus = new THREE.Group();
      for (let layer = 0; layer < 3; layer++) for (let k = 0; k < 8; k++) {
        const m = new THREE.Mesh(petal, lotusMat);
        m.rotation.set(-0.35 - layer * 0.45, (k / 8) * Math.PI * 2 + layer * 0.39, 0, 'YXZ');
        m.scale.setScalar(1 - layer * 0.22);
        lotus.add(m);
      }
      const pad = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24, 0.25, Math.PI * 1.9), padMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = 0.012;
      lotus.add(pad);
      lotus.position.set(x, 0.01, z);
      g.add(lotus);
    }
    const d = new THREE.Object3D();
    this.anim.push((t) => {
      if (!g.visible) return;
      items.forEach((it, i) => {
        d.position.set(it.x + Math.sin(t * 0.15 + it.ph) * 0.12, Math.sin(t * 0.9 + it.ph) * 0.015, it.z + Math.cos(t * 0.12 + it.ph) * 0.1);
        d.rotation.set(Math.sin(t * 0.8 + it.ph) * 0.04, it.ph, Math.cos(t * 0.7 + it.ph) * 0.04);
        d.scale.setScalar(it.s);
        d.updateMatrix();
        bowls.setMatrixAt(i, d.matrix);
        d.position.y += 0.24 * it.s;
        d.rotation.set(0, 0, Math.sin(t * 3 + it.ph) * 0.06);
        d.scale.set(it.s, it.s * (1 + Math.sin(t * 13 + it.ph * 4) * 0.08), it.s);
        d.updateMatrix();
        flames.setMatrixAt(i, d.matrix);
        gp[i * 3] = d.position.x; gp[i * 3 + 1] = d.position.y; gp[i * 3 + 2] = d.position.z;
      });
      bowls.instanceMatrix.needsUpdate = true;
      flames.instanceMatrix.needsUpdate = true;
      gg.attributes.position.needsUpdate = true;
    });
    this.addScene(g, { cam: V(0, 2.6, Z + 10), look: V(0, 0, Z - 1), light: V(0, 1.4, Z - 2), li: 5 });
  }

  // ------------------------------------------------------------ 5 · sky lanterns
  buildLanterns() {
    const g = new THREE.Group();
    const Z = -97;
    const N = 34;
    const geo = new THREE.CylinderGeometry(0.15, 0.11, 0.36, 12, 1, true);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.52, 0.14), toneMapped: false, side: THREE.DoubleSide });
    const im = new THREE.InstancedMesh(geo, mat, N);
    im.frustumCulled = false;
    const items = [];
    for (let i = 0; i < N; i++) items.push({ x: rand(-6, 6), y: rand(-1, 15), z: Z + rand(-16, -2), v: rand(0.16, 0.32), ph: rand(0, 6), s: rand(0.7, 1.2) });
    const gp = new Float32Array(N * 3);
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(gp, 3));
    const glows = new THREE.Points(gg, new THREE.PointsMaterial({ map: this.tex.glow, size: 1.3, color: 0xff8a3a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    glows.frustumCulled = false;
    g.add(im, glows);
    const d = new THREE.Object3D();
    this.anim.push((t, dt) => {
      if (!g.visible) return;
      items.forEach((it, i) => {
        it.y += it.v * dt;
        if (it.y > 15) it.y = -1;
        d.position.set(it.x + Math.sin(t * 0.25 + it.ph) * 0.4, it.y, it.z);
        d.rotation.set(Math.sin(t * 0.7 + it.ph) * 0.06, 0, Math.cos(t * 0.6 + it.ph) * 0.06);
        d.scale.setScalar(it.s);
        d.updateMatrix();
        im.setMatrixAt(i, d.matrix);
        gp[i * 3] = d.position.x; gp[i * 3 + 1] = d.position.y; gp[i * 3 + 2] = d.position.z;
      });
      im.instanceMatrix.needsUpdate = true;
      gg.attributes.position.needsUpdate = true;
    });
    this.addScene(g, { cam: V(0, 1.4, Z + 11), look: V(0, 4.2, Z), light: V(0, 2, Z + 4), li: 6 });
  }

  // ------------------------------------------------------------ frame
  setScroll(f) { this.scroll = f; }

  placeCamera(f) {
    const A = this.scenes;
    const i = Math.min(A.length - 1, Math.max(0, Math.floor(f)));
    const j = Math.min(A.length - 1, i + 1);
    const t = smooth(clamp01(f - i));
    const cam = this._a.lerpVectors(A[i].anchor.cam, A[j].anchor.cam, t);
    const look = this._b.lerpVectors(A[i].anchor.look, A[j].anchor.look, t);
    const lp = this._c.lerpVectors(A[i].anchor.light, A[j].anchor.light, t);
    let li = A[i].anchor.li + (A[j].anchor.li - A[i].anchor.li) * t;
    cam.y += Math.sin(t * Math.PI) * (i === j ? 0 : 0.35);
    if (this.intro < 1) {
      const k = smooth(this.intro);
      cam.lerpVectors(this.gateAnchor.cam, cam, k);
      look.lerpVectors(this.gateAnchor.look, look, k);
      lp.lerpVectors(this.gateAnchor.light, lp, k);
      li *= clamp01((this.intro - 0.15) / 0.6);
    }
    if (!this.reduced) {
      const time = this.clock.elapsedTime;
      cam.x += Math.sin(time * 0.23) * 0.05;
      cam.y += Math.sin(time * 0.31) * 0.035;
    }
    this.camera.position.copy(cam);
    this.camera.lookAt(look);
    this.camera.rotateZ(Math.sin(t * Math.PI) * 0.012 * (i === j ? 0 : 1));
    this.key.position.copy(lp);
    this.keyBase = li;
    this.key.intensity = li;
    this.activeScene = Math.round(f);
  }

  tick() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;
    this.scrollSmooth += (this.scroll - this.scrollSmooth) * (1 - Math.exp(-dt * 4));
    const f = this.scrollSmooth;
    this.scenes.forEach((s, i) => {
      const dist = Math.abs(f - i);
      s.group.visible = dist < 1.7 || (i === 0 && this.intro < 1);
      if (s.group.visible) s.onProgress(smooth(clamp01(1.25 - dist * 1.25)));
    });
    this.gate.visible = this.intro < 0.999 || f < 0.4;
    this.placeCamera(f);
    if (!this.reduced) {
      for (const st of this.strands) {
        if (!st.parent?.visible) continue;
        const u = st.userData;
        st.rotation.z = Math.sin(t * 0.55 + u.ph) * u.amp;
        st.rotation.x = Math.sin(t * 0.41 + u.ph * 1.3) * u.amp * 0.7;
      }
    }
    for (const fn of this.anim) fn(t, dt);
    if (this.quality === 'high') {
      this.grain.uniforms.uTime.value = t;
      this.composer.render(dt);
    } else this.renderer.render(this.scene, this.camera);
    this.adapt(dt);
  }

  adapt(dt) {
    if (this.quality === 'low' || !this.fps) return;
    this.fps.push(dt);
    if (this.fps.length === 120) {
      const avg = this.fps.reduce((a, b) => a + b, 0) / 120;
      this.slow = avg > 1 / 36 ? (this.slow || 0) + 1 : 0;
      if (this.slow >= 2) {
        this.quality = 'low';
        this.dpr = Math.min(this.dpr, 1.3);
        this.renderer.setPixelRatio(this.dpr);
        this.resize();
        this.fps = null;
        return;
      }
      this.fps = [];
    }
  }
}
