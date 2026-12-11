import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { heightAt, raycastTerrain, mulberry32 } from './terrain.js';

// Sky dome (gradient, sun, moon), stars, drifting low-poly clouds, banks of ground mist
// and the sun's glare in the gunner's eyes. weather.js drives it every frame.

const DOME_R = 290;

const VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // always on the far plane
}`;

const FRAG = /* glsl */`
uniform vec3 uHorizon, uZenith, uSunDir, uSunCol, uMoonDir;
uniform float uSunVis, uGlow, uMoonVis, uHaze;
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uZenith, pow(h, 0.6));
  float sd = max(dot(d, uSunDir), 0.0);
  col += uSunCol * (pow(sd, 6.0) * 0.22 + pow(sd, 48.0) * 0.45 + pow(sd, 600.0) * 0.8) * uGlow;
  col = mix(col, uSunCol * 1.8 + 0.4, smoothstep(0.9994, 0.99965, sd) * uSunVis);
  // Moon: a pale disc with darker seas and a soft halo.
  float md = max(dot(d, uMoonDir), 0.0);
  col += vec3(0.55, 0.62, 0.75) * (pow(md, 90.0) * 0.18 + pow(md, 1200.0) * 0.25) * uMoonVis;
  vec3 mt = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0))), mb = cross(mt, uMoonDir);
  vec2 mp = vec2(dot(d, mt), dot(d, mb)) * 60.0;
  float seas = noise(mp * 1.3 + 4.0) * 0.6 + noise(mp * 3.1) * 0.4;
  col = mix(col, vec3(0.86, 0.87, 0.82) * (0.78 + seas * 0.32), smoothstep(0.99972, 0.99982, md) * uMoonVis);
  // Haze: fog flattens the sky toward the horizon colour.
  col = mix(uHorizon, col, smoothstep(-0.02, uHaze, d.y));
  gl_FragColor = vec4(col, 1.0);
  // Its colours are meant as they appear on screen: pass them through the renderer's output
  // encoding (a no-op on screen, correct when the frame goes through depth of field).
  gl_FragColor.rgb = mix(gl_FragColor.rgb / 12.92, pow((gl_FragColor.rgb + 0.055) / 1.055, vec3(2.4)), step(0.04045, gl_FragColor.rgb));
  #include <colorspace_fragment>
}`;

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _c = new THREE.Color();
const MIST_N = 22;
const TOWER_TOP = new THREE.Color(0xf4f1ea);

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.uniforms = {
      uHorizon: { value: new THREE.Color(0x9aa6a8) }, uZenith: { value: new THREE.Color(0x6f8796) },
      uSunDir: { value: new THREE.Vector3(-0.5, 0.75, -0.4).normalize() }, uSunCol: { value: new THREE.Color(0xffe2b8) },
      uMoonDir: { value: new THREE.Vector3(0.35, 0.5, -0.79).normalize() },
      uSunVis: { value: 1 }, uGlow: { value: 1 }, uMoonVis: { value: 0 }, uHaze: { value: 0.1 },
    };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(DOME_R, 32, 16),
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, fog: false }));
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    // Stars: fixed points on the dome, only at night and through gaps in the cloud.
    const rng = mulberry32(99), sp = [];
    for (let i = 0; i < 900; i++) {
      const y = 0.05 + rng() * 0.95, a = rng() * Math.PI * 2, r = Math.sqrt(1 - y * y);
      sp.push(Math.cos(a) * r * (DOME_R - 5), y * (DOME_R - 5), Math.sin(a) * r * (DOME_R - 5));
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xdfe6ff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.stars = new THREE.Points(sg, this.starMat);
    this.stars.renderOrder = -9; this.stars.frustumCulled = false;
    this.dome.add(this.stars);

    // Clouds, by the families of the cloud atlas. Each kind is a few shapes (one draw call each):
    //   cumulus  heaps with flat grey bases: mediocris, towering congestus, ragged fractus.
    //   strato   the low layer: lumpy stratocumulus rolls, smooth featureless stratus.
    //   scud     low dark rags (pannus) racing under rain cloud.
    //   tower    cumulonimbus off on the horizon: the bald dome (calvus) and the anvil (incus),
    //            each with a grey curtain of rain hanging from its base.
    //   alto     mid-level: rows of tufts (floccus), parallel rolls (stratiformis), stacked lenses.
    //   cirrus   high ice: fibrous strands, hooked tails (uncinus), fine-grained cirrocumulus.
    // Shapes are built with x along the wind. Vertex shades darken their undersides.
    // How much of each is out (and how thick) comes from plan(), per battle and weather.
    const puffs = (seed, n, place, detail = 1) => {
      const r = mulberry32(seed), parts = [];
      for (let i = 0; i < n; i++) {
        const g = new THREE.IcosahedronGeometry(1, detail);
        if (place(g, i, n, r) === false) { g.dispose(); continue; }
        parts.push(g);
      }
      return mergeGeometries(parts);
    };
    // Shade by height (dark base lo, lit top hi) and cut the bottom flat at `flat` (0..1 of height).
    const shade = (g, lo, hi = 1, flat = -1) => {
      g.computeBoundingBox();
      const b = g.boundingBox, P = g.attributes.position, h = b.max.y - b.min.y, cut = b.min.y + flat * h;
      const col = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) {
        let y = P.getY(i);
        if (y < cut) { y = cut - (cut - y) * 0.12; P.setY(i, y); }
        const t = Math.max(0, Math.min(1, (y - b.min.y) / h)), k = lo + (hi - lo) * t * t * (3 - 2 * t);
        col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.computeVertexNormals();
      return g;
    };
    const heap = (seed) => shade(puffs(seed, 5 + Math.floor(mulberry32(seed)() * 4), (g, i, n, r) => {
      const s = 0.45 + r() * 0.55, u = i / (n - 1) - 0.5;
      g.scale(s * (1.1 + r() * 0.5), s * 0.7, s);
      g.translate(u * 2.4 + (r() - 0.5) * 0.4, r() * 0.25 + (1 - Math.abs(u) * 2) * 0.35, (r() - 0.5) * 0.9);
    }), 0.62, 1.04, 0.3);
    const congestus = (seed) => shade(puffs(seed, 14, (g, i, n, r) => { // a broad base, turrets boiling up
      if (i < 6) { const s = 0.7 + r() * 0.3; g.scale(s * 1.3, s * 0.7, s); g.translate((i / 5 - 0.5) * 2.8, 0, (r() - 0.5) * 0.8); }
      else { const t = (i - 6) / 7, s = 0.75 - t * 0.3 + r() * 0.15; g.scale(s, s * 0.9, s); g.translate((r() - 0.5) * 1.5 * (1 - t * 0.5), 0.5 + t * 2.2, (r() - 0.5) * 0.7); }
    }), 0.55, 1.06, 0.22);
    // Pileus: a smooth cap cloud draped just over a fast-rising crown, a little apart from it.
    const pileus = (g0, y, w) => {
      const cap = new THREE.IcosahedronGeometry(1, 2); cap.scale(w, 0.12, w * 0.85); cap.translate(0.1, y, 0);
      const C = new Float32Array(cap.attributes.position.count * 3).fill(1.08);
      cap.setAttribute('color', new THREE.BufferAttribute(C, 3));
      return mergeGeometries([g0, cap]);
    };
    const virga = () => { // a fringe of thin streaks, slanting back as they fall
      const parts = [], r = mulberry32(91);
      for (let i = 0; i < 22; i++) {
        const g = new THREE.PlaneGeometry(0.1 + r() * 0.12, 1, 1, 6);
        const P = g.attributes.position, A = new Float32Array(P.count * 4);
        const len = 0.5 + r() * 0.5, x0 = (r() - 0.5) * 1.7, z0 = (r() - 0.5) * 1.2;
        for (let k = 0; k < P.count; k++) {
          const t = 0.5 - P.getY(k); // 0 at the cloud base, 1 at the foot
          P.setXYZ(k, x0 + P.getX(k) * (1 - t * 0.5) - t * t * 0.55 * len, -t * len, z0);
          A.set([0.74, 0.75, 0.8, 0.8 * (1 - t) * (1 - t)], k * 4);
        }
        g.setAttribute('color', new THREE.BufferAttribute(A, 4));
        g.rotateY((r() - 0.5) * 1.2);
        parts.push(g);
      }
      return mergeGeometries(parts);
    };
    const fractus = (seed) => shade(puffs(seed, 7, (g, i, n, r) => { // torn, wispy rags
      const s = 0.25 + r() * 0.35;
      g.scale(s * (1.5 + r()), s * 0.45, s * 0.8); g.rotateY(r() * 3);
      g.translate((r() - 0.5) * 3.6, (r() - 0.5) * 0.35, (r() - 0.5) * 1.6);
    }), 0.72, 1);
    const sheet = (seed) => shade(puffs(seed, 18, (g, i, n, r) => { // stratocumulus: rolls in a layer
      const s = 0.55 + r() * 0.45;
      g.scale(s * 0.9, s * 0.34, s * 1.7);
      g.translate(((i % 6) - 2.5) * 0.95 + (r() - 0.5) * 0.3, r() * 0.2, (Math.floor(i / 6) - 1) * 1.5 + (r() - 0.5) * 0.4);
    }), 0.66, 1);
    const stratus = (seed) => shade(puffs(seed, 5, (g, i, n, r) => { // nebulosus: one smooth grey veil
      g.scale(2.2 + r(), 0.16, 1.6 + r() * 0.8); g.translate((r() - 0.5) * 3, r() * 0.08, (r() - 0.5) * 2);
    }, 2), 0.78, 1);
    const tower = (seed, anvil) => shade(puffs(seed, anvil ? 27 : 17, (g, i, n, r) => {
      const col = 16;
      if (i < col) { // the boiling column, cauliflower turrets narrowing as it climbs
        const t = i / (col - 1), s = 1.15 - t * 0.4 + r() * 0.2;
        g.scale(s, s * 0.8, s);
        g.translate((r() - 0.5) * 1.0 * (1 - t * 0.4) + t * 0.4, t * (anvil ? 5 : 4.4), (r() - 0.5) * 0.9);
      } else if (!anvil) { // calvus: a bald, rounded crown
        g.scale(1.1, 0.75, 1.0); g.translate(0.3, 4.9, 0);
      } else if (i < n - 1) { // the anvil: a flat icy plate fanning out downwind, a little upwind too
        const k = i - col, f = k / 9;
        g.scale(1.3 + f * 0.6, 0.17 + r() * 0.05, 1 + f * 1.4 + r() * 0.3);
        g.translate(-1.2 + f * 6.4 + (r() - 0.5) * 0.3, 5.5 + f * 0.25 + r() * 0.1, (r() - 0.5) * (0.6 + f * 1.6));
      } else { g.scale(0.8, 0.5, 0.75); g.translate(0.5, 5.75, 0); } // the overshooting top
    }), 0.3, 1.1, 0.06);
    const curtain = () => { // rain under a storm cloud: a tapering grey column, ragged at the foot
      const g = new THREE.CylinderGeometry(0.9, 1.25, 1, 9, 3, true); g.translate(0, -0.5, 0);
      const P = g.attributes.position, r = mulberry32(77);
      for (let i = 0; i < P.count; i++) P.setX(i, P.getX(i) * (0.85 + r() * 0.3) + (P.getY(i) < -0.9 ? (r() - 0.5) * 0.3 : 0));
      return shade(g, 0.85, 1);
    };
    const rows = (seed) => shade(puffs(seed, 24, (g, i, n, r) => { // altocumulus floccus: rows of tufts
      const s = 0.22 + r() * 0.12;
      g.scale(s * 1.3, s * 0.55, s);
      g.translate(((i % 6) - 2.5) * 0.75 + (r() - 0.5) * 0.2, r() * 0.08, (Math.floor(i / 6) - 1.5) * 0.65 + (r() - 0.5) * 0.15);
    }), 0.72, 1.04);
    const bands = (seed) => shade(puffs(seed, 14, (g, i, n, r) => { // stratiformis: parallel billows
      g.scale(0.28 + r() * 0.08, 0.13, 1.4 + r() * 0.6);
      g.translate((i - 6.5) * 0.42 + (r() - 0.5) * 0.08, r() * 0.05, (r() - 0.5) * 0.8);
    }), 0.74, 1.02);
    const lens = (seed) => shade(puffs(seed, 3, (g, i, n, r) => { // lenticularis: smooth stacked lenses
      const s = 1 - i * 0.22; g.scale(2.4 * s, 0.22, 1.3 * s); g.translate((r() - 0.5) * 0.3, i * 0.3, 0);
    }, 2), 0.7, 1.05);
    const streaks = (seed) => shade(puffs(seed, 4, (g, i, n, r) => { // fibratus: long strands
      g.scale(0.45 + r() * 0.55, 0.05, 0.06 + r() * 0.08); g.rotateY((r() - 0.5) * 0.25);
      g.translate((r() - 0.5) * 1.1, (r() - 0.5) * 0.1, (i - 1.5) * 0.45 + (r() - 0.5) * 0.3);
    }), 0.92, 1);
    const hooks = (seed) => shade(puffs(seed, 12, (g, i) => { // uncinus: thin tails ending in a tuft
      const row = i % 3, k = Math.floor(i / 3), z = (row - 1) * 0.55;
      if (k < 3) { g.scale(0.32, 0.045, 0.035); g.translate(-0.8 + k * 0.5, k * 0.03, z + k * k * 0.03); }
      else { g.scale(0.16, 0.08, 0.12); g.translate(0.62, 0.12, z + 0.3); }
    }), 0.9, 1);
    const grains = (seed) => shade(puffs(seed, 40, (g, i, n, r) => { // cirrocumulus: fine ripples of grains
      const s = 0.07 + r() * 0.04; g.scale(s * 1.4, s * 0.5, s);
      g.translate(((i % 10) - 4.5) * 0.2 + (r() - 0.5) * 0.06, 0, (Math.floor(i / 10) - 1.5) * 0.24 + Math.sin(i % 10) * 0.05);
    }, 0), 0.9, 1);
    // kind: shapes, how many of each, height band, size ranges (x along the wind), drift speed (times
    // the wind), shade (x the cloud colour), opacity, and how far the shape may turn off the wind.
    const KINDS = this.KINDS = {
      cumulus: { geos: [heap(3), heap(11), congestus(13), fractus(17), pileus(congestus(19), 4.0, 1.15)], n: 13, y: [80, 120], sx: [16, 34], sy: [9, 15], sz: [11, 22], speed: 2.2, shade: 1, op: 0.94, turn: 0.7 },
      strato: { geos: [sheet(21), sheet(29), stratus(33)], n: 10, y: [62, 82], sx: [26, 40], sy: [6, 10], sz: [20, 30], speed: 1.8, shade: 0.82, op: 0.95, turn: 0.4 },
      scud: { geos: [fractus(37), fractus(39)], n: 9, y: [40, 54], sx: [12, 22], sy: [5, 8], sz: [8, 14], speed: 3.2, shade: 0.62, op: 0.85, turn: 0.4 },
      tower: { geos: [tower(41, true), pileus(tower(47, false), 6.25, 1.6), tower(43, true)], n: 1, y: [32, 40], sx: [24, 30], sy: [17, 20], sz: [22, 27], speed: 0.08, shade: 1, op: 1, turn: 0.15, far: true },
      alto: { geos: [rows(51), rows(57), bands(53), lens(59)], n: 6, y: [128, 148], sx: [34, 52], sy: [6, 9], sz: [28, 42], speed: 3, shade: 1.02, op: 0.74, turn: 0.3 },
      cirrus: { geos: [streaks(61), streaks(67), hooks(63), grains(69)], n: 7, y: [165, 210], sx: [70, 130], sy: [6, 8], sz: [26, 40], speed: 4.5, shade: 1.12, op: 0.4, turn: 0.15 },
    };
    this.clouds = []; this.cloudMeshes = []; this.cloudMats = {};
    const mkMat = () => new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, flatShading: true, transparent: true, opacity: 0.95, fog: false, depthWrite: false, emissive: 0x404448 });
    const cr = mulberry32(5);
    for (const [kind, K] of Object.entries(KINDS)) {
      const mat = this.cloudMats[kind] = mkMat();
      K.meshes = K.geos.map((g) => { const m = new THREE.InstancedMesh(g, mat, K.n); m.frustumCulled = false; m.renderOrder = K.far ? -9 : -8; scene.add(m); this.cloudMeshes.push(m); return m; });
      for (let i = 0; i < K.n * K.geos.length; i++) {
        const R = (a) => a[0] + cr() * (a[1] - a[0]);
        let x = (cr() - 0.5) * 520, z = -250 + cr() * 330;
        // Storm towers stand off on the horizon in front, inside the camera's reach.
        if (K.far) { x = ((i + 0.5) / (K.n * K.geos.length) - 0.5) * 260 + (cr() - 0.5) * 30; z = -225 + cr() * 50; }
        // Towers come out middle first and grow into one storm mass (see plan()).
        const order = K.far ? [0.6, 0.05, 0.35][i % 3] : cr();
        this.clouds.push({ kind, mesh: i % K.geos.length, x, z, y: R(K.y), sx: R(K.sx), sy: R(K.sy), sz: R(K.sz), rot: (cr() - 0.5) * 2 * K.turn, order, streak: cr(), fall: 45 + cr() * 35 });
      }
    }
    // The rain curtains under the towers.
    this.curtainMat = mkMat(); this.curtainMat.depthWrite = false;
    this.curtain = new THREE.InstancedMesh(curtain(), this.curtainMat, KINDS.tower.n * KINDS.tower.geos.length);
    // Drawn before the tower body, so the body always covers it.
    this.curtain.frustumCulled = false; this.curtain.renderOrder = -9.5; scene.add(this.curtain); this.cloudMeshes.push(this.curtain);
    // Virga: grey streaks of rain or snow hanging from mid-level cloud and drying up before they
    // reach the ground. They fade out downward (vertex alpha) and trail back as they fall.
    this.virgaMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.5, fog: false, depthWrite: false, side: THREE.DoubleSide, emissive: 0x404448 });
    this.virga = new THREE.InstancedMesh(virga(), this.virgaMat, KINDS.alto.n * KINDS.alto.geos.length);
    this.virga.frustumCulled = false; this.virga.renderOrder = -8.5; scene.add(this.virga); this.cloudMeshes.push(this.virga);
    // Shares of each kind out now and wanted (plan), and how thick the low cloud is.
    const none = () => ({ cumulus: 0.4, strato: 0, scud: 0, tower: 0, alto: 0, cirrus: 0, virga: 0, thick: 1 });
    this.mix = none(); this.mixT = none();

    // Ground mist: low, wide banks drifting across no-man's land.
    // Unlit, so a bank reads as a soft layer of haze rather than a solid shape.
    this.mistMat = new THREE.MeshBasicMaterial({ color: 0xc8ccc8, transparent: true, opacity: 0, depthWrite: false });
    const mg = new THREE.SphereGeometry(1, 14, 6);
    this.mistMesh = new THREE.InstancedMesh(mg, this.mistMat, MIST_N);
    this.mistMesh.frustumCulled = false;
    this.mist = [];
    for (let i = 0; i < MIST_N; i++) this.mist.push({ x: (cr() - 0.5) * 170, z: -26 - cr() * 140, sx: 16 + cr() * 14, sy: 1 + cr() * 0.9, sz: 8 + cr() * 7, ph: cr() * 6 });
    scene.add(this.mistMesh);
    this.cover = 0.4; this.mistK = 0;

    // Glare overlay (DOM): a bloom on the sun and a string of lens ghosts through the centre.
    this.glareEl = document.getElementById('glare');
    if (this.glareEl) {
      this.glareEl.innerHTML = '<div class="sun"></div><div class="wash"></div>' + '<i></i>'.repeat(6);
      this.glareSun = this.glareEl.querySelector('.sun');
      this.glareWash = this.glareEl.querySelector('.wash');
      this.ghosts = [...this.glareEl.querySelectorAll('i')];
      this.ghostSpec = [[-0.35, 0.09, 0.32], [0.35, 0.05, 0.4], [0.62, 0.13, 0.22], [0.9, 0.04, 0.5], [1.25, 0.18, 0.18], [1.6, 0.07, 0.3]];
    }
    this.sunOccluded = false; this.occT = 0; this.glare = 0;
    this.enabled = { glare: true, clouds: true };
  }

  /**
   * Which clouds a sky has, for weather `kind`: shares 0..1 of each kind and how thick the low
   * cloud is. Random within what the weather allows, so no two clear days or wet ones look alike.
   */
  plan(kind, instant) {
    const r = Math.random, pick = (p, lo, hi) => (r() < p ? lo + r() * (hi - lo) : 0);
    const m = { cumulus: 0, strato: 0, scud: 0, tower: 0, alto: 0, cirrus: 0, virga: 0, thick: 0.6 + r() * 0.8 };
    switch (kind) {
      case 'rain': Object.assign(m, { strato: 0.75 + r() * 0.25, scud: 0.3 + r() * 0.5, cumulus: pick(0.6, 0.2, 0.6), tower: pick(0.35, 0.25, 0.5) }); break;
      case 'storm': Object.assign(m, { strato: 0.8 + r() * 0.2, scud: 0.5 + r() * 0.5, tower: 0.45 + r() * 0.4, cumulus: pick(0.5, 0.2, 0.5), thick: 1.2 + r() * 0.2 }); break;
      case 'snow': Object.assign(m, { strato: 0.7 + r() * 0.3, scud: pick(0.4, 0.1, 0.4), cumulus: pick(0.4, 0.1, 0.4), alto: pick(0.3, 0.3, 0.7) }); break;
      case 'blizzard': Object.assign(m, { strato: 1, thick: 1.2 + r() * 0.2 }); break;
      case 'fog': Object.assign(m, { strato: 0.3 + r() * 0.5, cumulus: pick(0.4, 0.1, 0.4), thick: 0.5 + r() * 0.5 }); break;
      case 'wind': Object.assign(m, { cumulus: 0.4 + r() * 0.5, strato: pick(0.5, 0.15, 0.5), cirrus: pick(0.8, 0.4, 1), alto: pick(0.3, 0.3, 0.7) }); break;
      case 'sandstorm': Object.assign(m, { cumulus: pick(0.4, 0.05, 0.25), cirrus: pick(0.7, 0.3, 0.9) }); break;
      default: // clear: anything from a bare blue sky to a sky full of fair-weather heaps
        Object.assign(m, { cumulus: 0.05 + r() * 0.85, cirrus: pick(0.65, 0.25, 1), alto: pick(0.35, 0.3, 0.8), tower: pick(0.15, 0.15, 0.35), strato: pick(0.12, 0.1, 0.35) });
    }
    // Mid-level cloud trailing streaks that never reach the ground: likeliest on a day that is
    // turning wet, and in the dry heat where the rain evaporates on the way down.
    if (m.alto > 0) m.virga = r() < ({ clear: 0.3, wind: 0.4, snow: 0.6, sandstorm: 0.8 }[kind] ?? 0.4) ? 0.3 + r() * 0.6 : 0;
    if (kind === 'sandstorm' && r() < 0.5) Object.assign(m, { alto: 0.3 + r() * 0.4, virga: 0.5 + r() * 0.4 });
    Object.assign(this.mixT, m);
    if (instant) Object.assign(this.mix, m);
    // The storm stands somewhere new each battle; its cells overlap into one mass, so no slivers
    // of dark sky open between them.
    if (instant || !(m.tower > 0 && this.mix.tower > 0.05)) {
      const cx = (r() - 0.5) * 170;
      let k = 0;
      for (const c of this.clouds) if (c.kind === 'tower') { c.x = cx + (k - 1) * 36 + (r() - 0.5) * 8; c.z = -215 + r() * 30; k++; }
    }
  }

  /**
   * Per frame. `s` carries the sky state worked out by weather.js:
   * horizon, zenith (Colors), sunDir, sunCol, sunVis (0..1 disc), glow, moonDir, moonVis,
   * stars (0..1), cover (0..1 cloud cover), cloudCol, mist (0..1), mistCol, haze, wind (Vector3).
   */
  /** How deep inside a cloud `p` is, 0 (clear air) to 1 (its heart), by the cloud's opacity. */
  cloudAt(p) {
    let best = 0;
    for (let i = 0; i < (this.nVis || 0); i++) {
      const o = this.vis[i], dy = (p.y - o.y) / o.h;
      if (dy > 1 || dy < -1) continue;
      const dx = p.x - o.x, dz = p.z - o.z, rr = (dx * dx + dz * dz) / (o.r * o.r) + dy * dy;
      if (rr < 1) best = Math.max(best, (1 - rr) * Math.min(1, o.op * 2));
    }
    return best;
  }

  update(dt, camera, s) {
    const u = this.uniforms;
    camera.getWorldPosition(_v);
    this.dome.position.copy(_v);
    u.uHorizon.value.copy(s.horizon); u.uZenith.value.copy(s.zenith);
    u.uSunDir.value.copy(s.sunDir); u.uSunCol.value.copy(s.sunCol);
    u.uSunVis.value = s.sunVis; u.uGlow.value = s.glow;
    u.uMoonDir.value.copy(s.moonDir); u.uMoonVis.value = s.moonVis; u.uHaze.value = s.haze;
    this.starMat.opacity = s.stars * (1 - s.cover * 0.85);

    // Clouds drift with the wind (the high ones faster, and veered a little) and wrap around; the
    // plan decides how many of each kind are out, eased in as the weather turns.
    const cover = this.enabled.clouds ? s.cover : 0;
    this.cover = cover;
    for (const k in this.mix) this.mix[k] += (this.mixT[k] - this.mix[k]) * Math.min(1, dt * 0.25);
    const mix = this.mix;
    _c.copy(s.cloudCol).lerp(s.horizon, 0.3 + s.night * 0.4);
    const day = 1 - s.night;
    for (const [kind, K] of Object.entries(this.KINDS)) {
      const mat = this.cloudMats[kind];
      if (kind === 'tower') {
        // Far off and standing above the murk, the tops catch the sun: lighter than the cloud
        // overhead, so they stand out against a dark storm sky. The vertex shade darkens the base.
        mat.color.copy(_c).lerp(TOWER_TOP, 0.55 * day);
      } else mat.color.copy(_c).multiplyScalar(kind === 'strato' || kind === 'scud' ? K.shade * (1.12 - mix.thick * 0.18) : K.shade);
      mat.emissive.copy(mat.color).multiplyScalar(0.3 + s.night * 0.5);
      const op = kind === 'strato' ? 0.62 + mix.thick * 0.3 : kind === 'cumulus' ? 0.45 + cover * 0.47 : K.op;
      mat.opacity = Math.min(kind === 'tower' ? 1 : 0.95, op) * s.cloudVis * (1 - s.night * 0.45);
    }
    this.curtainMat.color.copy(_c).multiplyScalar(0.82); this.curtainMat.emissive.copy(this.curtainMat.color).multiplyScalar(0.35);
    this.curtainMat.opacity = 0.26 * s.cloudVis * (1 - s.night * 0.45);
    this.virgaMat.color.copy(_c).multiplyScalar(0.9); this.virgaMat.emissive.copy(this.virgaMat.color).multiplyScalar(0.3 + s.night * 0.5);
    this.virgaMat.opacity = 0.75 * s.cloudVis * (1 - s.night * 0.45) * Math.min(1, this.mix.alto * 3);
    const heading = Math.atan2(s.wind.z, s.wind.x), ws = Math.hypot(s.wind.x, s.wind.z);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    const counts = new Map();
    // The clouds out now, kept for cloudAt(): a flare passing through one (weather.js).
    const vis = (this.vis ||= this.clouds.map(() => ({ x: 0, y: 0, z: 0, r: 1, h: 1, op: 1 })));
    let nv = 0;
    for (const c of this.clouds) {
      const K = this.KINDS[c.kind], high = c.kind === 'cirrus' || c.kind === 'alto';
      const a = heading + (high ? 0.3 : 0); // the wind aloft veers
      c.x += Math.cos(a) * ws * K.speed * dt; c.z += Math.sin(a) * ws * K.speed * dt;
      if (K.far) { // towers keep to their band on the horizon ahead
        if (c.x > 140) c.x -= 280; else if (c.x < -140) c.x += 280;
        if (c.z > -175) c.z -= 50; else if (c.z < -225) c.z += 50;
      } else {
        if (c.x > 260) c.x -= 520; else if (c.x < -260) c.x += 520;
        if (c.z > 80) c.z -= 330; else if (c.z < -250) c.z += 330;
      }
      // How much of this kind is out: cumulus follow the overall cover as before. When storm towers
      // stand on the horizon the overcast breaks up toward them, so they can be seen.
      let share = c.kind === 'cumulus' ? Math.min(cover, mix.cumulus) : mix[c.kind] * (this.enabled.clouds ? 1 : 0);
      if (c.kind !== 'tower' && c.z < -20 && c.y < 130) share *= 1 - Math.min(1, mix.tower * 3) * Math.min(1, (-20 - c.z) / 70);
      if (c.order >= share) continue;
      const big = c.kind === 'cumulus' ? 0.75 + cover * 0.5 : 1;
      const thick = c.kind === 'strato' || c.kind === 'cumulus' ? 0.7 + mix.thick * 0.3 : 1;
      q.setFromAxisAngle(_v2.set(0, 1, 0), -a + c.rot); // long side along the wind
      m4.compose(p.set(c.x, c.y - (c.kind === 'cumulus' ? cover * 12 : 0), c.z), q, sc.set(c.sx * big, c.sy * big * thick, c.sz * big));
      const mesh = K.meshes[c.mesh], n = counts.get(mesh) || 0;
      mesh.setMatrixAt(n, m4); counts.set(mesh, n + 1);
      if (c.kind !== 'tower' && c.kind !== 'cirrus') {
        const o = vis[nv++];
        o.x = p.x; o.y = p.y; o.z = p.z; o.r = Math.max(sc.x, sc.z) * 0.8; o.h = sc.y * 0.75; o.op = this.cloudMats[c.kind].opacity;
      }
      if (c.kind === 'alto' && c.streak < mix.virga && c.mesh !== 3) { // virga (not under the smooth lenses)
        m4.compose(p.set(c.x, c.y - c.sy * 0.35, c.z), q, sc.set(c.sx * 0.55, c.fall, c.sz * 0.5));
        const k = counts.get(this.virga) || 0; this.virga.setMatrixAt(k, m4); counts.set(this.virga, k + 1);
      }
      if (c.kind === 'tower') { // its rain curtain, from the base to the ground
        m4.compose(p.set(c.x + c.sx * 0.3, c.y, c.z), q, sc.set(c.sx * 0.8, c.y + 2, c.sz * 0.7));
        const k = counts.get(this.curtain) || 0; this.curtain.setMatrixAt(k, m4); counts.set(this.curtain, k + 1);
      }
    }
    for (const m of this.cloudMeshes) { m.count = counts.get(m) || 0; m.instanceMatrix.needsUpdate = true; }
    this.nVis = nv;

    // Ground mist.
    this.mistK += (s.mist - this.mistK) * Math.min(1, dt * 0.4);
    this.mistMesh.visible = this.mistK > 0.02;
    if (this.mistMesh.visible) {
      this.mistMat.opacity = this.mistK * 0.22;
      this.mistMat.color.copy(s.mistCol);
      q.identity();
      let i = 0;
      for (const m of this.mist) {
        m.x += (s.wind.x * 0.5 + 0.2) * dt; m.z += s.wind.z * 0.3 * dt;
        if (m.x > 95) m.x -= 190; else if (m.x < -95) m.x += 190;
        const y = heightAt(m.x, m.z) + 0.2 + Math.sin(performance.now() * 0.0002 + m.ph) * 0.25;
        m4.compose(p.set(m.x, y, m.z), q, sc.set(m.sx, m.sy * (0.6 + this.mistK * 0.6), m.sz));
        this.mistMesh.setMatrixAt(i++, m4);
      }
      this.mistMesh.instanceMatrix.needsUpdate = true;
    }
    this.updateGlare(dt, camera, s);
  }

  /** The sun in the gunner's eyes: strongest looking straight at it, through the sights. */
  updateGlare(dt, camera, s) {
    if (!this.glareEl) return;
    camera.getWorldPosition(_v);
    // The ground (a ridge, the hill) hides a low sun now and then: check a few times a second.
    this.occT -= dt;
    if (this.occT <= 0) { this.occT = 0.15; this.sunOccluded = s.sunDir.y < 0.01 || raycastTerrain(_v, s.sunDir, 250) < Infinity; }
    camera.getWorldDirection(_v2);
    const facing = Math.max(0, _v2.dot(s.sunDir));
    let k = this.enabled.glare && !this.sunOccluded ? s.sunVis * (1 - this.cover * 0.8) * Math.pow(facing, 5) : 0;
    this.glare += (k - this.glare) * Math.min(1, dt * 6);
    k = this.glare;
    if (k < 0.01) { this.glareEl.style.opacity = 0; return; }
    const p = _v2.copy(_v).addScaledVector(s.sunDir, 100).project(camera);
    if (p.z > 1) { this.glareEl.style.opacity = 0; return; }
    const W = window.innerWidth, H = window.innerHeight;
    const x = (p.x * 0.5 + 0.5) * W, y = (-p.y * 0.5 + 0.5) * H;
    const tint = `${Math.round(s.sunCol.r * 255)},${Math.round(s.sunCol.g * 255)},${Math.round(s.sunCol.b * 255)}`;
    this.glareEl.style.opacity = Math.min(1, k * 1.2);
    const size = Math.max(W, H) * (0.45 + k * 0.5) * (camera.fov < 50 ? 1.5 : 1);
    Object.assign(this.glareSun.style, { width: `${size}px`, height: `${size}px`, transform: `translate(${x - size / 2}px, ${y - size / 2}px)`,
      background: `radial-gradient(circle, rgba(255,255,250,${0.95 * k}) 0%, rgba(${tint},${0.55 * k}) 10%, rgba(${tint},${0.16 * k}) 35%, rgba(${tint},0) 70%)` });
    this.glareWash.style.background = `rgba(${tint},${Math.pow(facing, 24) * 0.45 * k})`;
    const cx = W / 2, cy = H / 2;
    this.ghosts.forEach((g, i) => {
      const [t, sz, a] = this.ghostSpec[i];
      const gx = x + (cx - x) * (1 + t) , gy = y + (cy - y) * (1 + t), d = Math.max(W, H) * sz;
      g.style.transform = `translate(${gx - d / 2}px, ${gy - d / 2}px)`;
      g.style.width = g.style.height = `${d}px`;
      g.style.opacity = a * k;
    });
  }

  dispose() {}
}
