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
const CLOUD_N = 34, MIST_N = 22;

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

    // Clouds: clusters of flattened puffs. Two shapes, one draw call each.
    const puffGeo = (seed) => {
      const r = mulberry32(seed), parts = [];
      const n = 5 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++) {
        const g = new THREE.IcosahedronGeometry(1, 1);
        const s = 0.45 + r() * 0.55;
        g.scale(s * (1.1 + r() * 0.5), s * 0.62, s);
        g.translate((i / (n - 1) - 0.5) * 2.4 + (r() - 0.5) * 0.4, r() * 0.3 + (1 - Math.abs(i / (n - 1) - 0.5) * 2) * 0.25, (r() - 0.5) * 0.9);
        parts.push(g);
      }
      return mergeGeometries(parts);
    };
    this.cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, transparent: true, opacity: 0.95, fog: false, depthWrite: false, emissive: 0x404448 });
    this.cloudMeshes = [new THREE.InstancedMesh(puffGeo(3), this.cloudMat, CLOUD_N), new THREE.InstancedMesh(puffGeo(11), this.cloudMat, CLOUD_N)];
    this.clouds = [];
    const cr = mulberry32(5);
    for (let i = 0; i < CLOUD_N * 2; i++) {
      this.clouds.push({
        mesh: i % 2, idx: i >> 1, x: (cr() - 0.5) * 520, z: -250 + cr() * 330, y: 88 + cr() * 40,
        sx: 16 + cr() * 20, sy: 8 + cr() * 7, sz: 11 + cr() * 11, rot: cr() * Math.PI, order: cr(),
      });
    }
    for (const m of this.cloudMeshes) { m.frustumCulled = false; m.renderOrder = -8; scene.add(m); }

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
   * Per frame. `s` carries the sky state worked out by weather.js:
   * horizon, zenith (Colors), sunDir, sunCol, sunVis (0..1 disc), glow, moonDir, moonVis,
   * stars (0..1), cover (0..1 cloud cover), cloudCol, mist (0..1), mistCol, haze, wind (Vector3).
   */
  update(dt, camera, s) {
    const u = this.uniforms;
    camera.getWorldPosition(_v);
    this.dome.position.copy(_v);
    u.uHorizon.value.copy(s.horizon); u.uZenith.value.copy(s.zenith);
    u.uSunDir.value.copy(s.sunDir); u.uSunCol.value.copy(s.sunCol);
    u.uSunVis.value = s.sunVis; u.uGlow.value = s.glow;
    u.uMoonDir.value.copy(s.moonDir); u.uMoonVis.value = s.moonVis; u.uHaze.value = s.haze;
    this.starMat.opacity = s.stars * (1 - s.cover * 0.85);

    // Clouds drift with the wind and wrap around; cover decides how many are out.
    const cover = this.enabled.clouds ? s.cover : 0;
    this.cover = cover;
    // Clouds take on some of the sky around them, and at night are only dim shapes against it.
    this.cloudMat.color.copy(s.cloudCol).lerp(s.horizon, 0.3 + s.night * 0.4);
    this.cloudMat.emissive.copy(this.cloudMat.color).multiplyScalar(0.3 + s.night * 0.5);
    this.cloudMat.opacity = Math.min(0.92, 0.45 + cover * 0.47) * s.cloudVis * (1 - s.night * 0.45);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    const counts = [0, 0];
    for (const c of this.clouds) {
      c.x += s.wind.x * 2.2 * dt; c.z += s.wind.z * 2.2 * dt;
      if (c.x > 260) c.x -= 520; else if (c.x < -260) c.x += 520;
      if (c.z > 80) c.z -= 330; else if (c.z < -250) c.z += 330;
      if (c.order > cover) continue;
      const big = 0.75 + cover * 0.5;
      q.setFromAxisAngle(_v2.set(0, 1, 0), c.rot);
      m4.compose(p.set(c.x, c.y - cover * 12, c.z), q, sc.set(c.sx * big, c.sy * big, c.sz * big));
      this.cloudMeshes[c.mesh].setMatrixAt(counts[c.mesh]++, m4);
    }
    for (let i = 0; i < 2; i++) { this.cloudMeshes[i].count = counts[i]; this.cloudMeshes[i].instanceMatrix.needsUpdate = true; }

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
