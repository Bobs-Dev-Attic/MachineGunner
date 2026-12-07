// Rain on the ground: splashes around you, rings spreading on puddles and streams, and puddles
// that collect in shell holes and hollows as the field soaks, then dry out again afterwards.
import * as THREE from 'three';
import { MAP, heightAt, waterLevel, craters, streams, STATION_SITES, mulberry32 } from './terrain.js';

const SPLASH_N = 420, RING_N = 160;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

export class RainFX {
  constructor(game) {
    this.game = game;
    const scene = game.scene;
    // Splashes: a little crown of spray thrown up where each drop lands.
    const crown = new THREE.CylinderGeometry(0.055, 0.015, 0.06, 7, 1, true); crown.translate(0, 0.03, 0);
    this.splashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
    this.splash = new THREE.InstancedMesh(crown, this.splashMat, SPLASH_N);
    this.splash.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.splash.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(SPLASH_N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.splash.frustumCulled = false; this.splash.count = 0;
    // Rings: spreading circles on standing water.
    const ring = new THREE.RingGeometry(0.82, 1, 20); ring.applyQuaternion(FLAT);
    this.ring = new THREE.InstancedMesh(ring, this.splashMat, RING_N);
    this.ring.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ring.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(RING_N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.ring.frustumCulled = false; this.ring.count = 0;
    scene.add(this.splash, this.ring);
    this.splashes = []; this.rings = [];
    this.splashAcc = 0; this.ringAcc = 0;
    // Puddles: dark, glossy water that reflects the sky's colour and catches the sun.
    // Seen from above the water is dark; at the low angle you see it from the gun it mirrors
    // the sky, with a glint where the sun (or moon) is reflected.
    this.puddleMat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uSky: { value: new THREE.Color() }, uDeep: { value: new THREE.Color(0x1a1e20) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uSunCol: { value: new THREE.Color() }, uOpacity: { value: 0 } }]),
      vertexShader: `
        varying vec3 vWorld;
        #include <fog_pars_vertex>
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz;
          vec4 mvPosition = viewMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform vec3 uSky; uniform vec3 uDeep; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uOpacity;
        varying vec3 vWorld;
        #include <fog_pars_fragment>
        void main() {
          vec3 v = normalize(cameraPosition - vWorld);
          float fres = 0.1 + 0.85 * pow(1.0 - max(v.y, 0.0), 4.0);
          vec3 r = reflect(-v, vec3(0.0, 1.0, 0.0));
          float glint = pow(max(dot(r, normalize(uSunDir)), 0.0), 120.0);
          gl_FragColor = vec4(mix(uDeep, uSky, fres) + uSunCol * glint, uOpacity * (0.75 + 0.25 * fres));
          #include <fog_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, fog: true,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.puddleGroup = new THREE.Group();
    scene.add(this.puddleGroup);
    this.level = 0;
    this.rebuild();
  }

  /** Lay out the puddles for the current map (shell holes and flat hollows). */
  rebuild() {
    for (const m of this.puddleGroup.children) m.geometry.dispose();
    this.puddleGroup.clear();
    this.puddles = [];
    const rng = mulberry32(MAP.seed * 7 + 3);
    // Shell holes: the water rises in the bowl, so the pool widens as it fills.
    for (const c of craters) {
      if (c.pond) continue;
      const g = this.blob(rng, 1, 14);
      const mesh = new THREE.Mesh(g, this.puddleMat);
      mesh.position.set(c.x, heightAt(c.x, c.z) + 0.02, c.z);
      mesh.visible = false;
      this.puddleGroup.add(mesh);
      this.puddles.push({ mesh, x: c.x, z: c.z, bottom: mesh.position.y, crater: c, r: 0 });
    }
    // Hollows and ruts on flatter ground: shallow pools that spread over the surface.
    for (let i = 0, tries = 0; i < 46 && tries < 400; tries++) {
      const near = i < 24;
      const x = (rng() - 0.5) * (near ? 90 : 150), z = near ? 8 - rng() * 50 : -40 - rng() * 100;
      const r = 0.7 + rng() * (near ? 1.2 : 2.2);
      if (STATION_SITES.some((s) => Math.hypot(x - s.x, z - s.z) < 3.2)) continue;
      if (waterLevel(x, z) > -Infinity || streams.some((s) => Math.abs(z - s.z) < 14)) continue;
      if (craters.some((c) => Math.hypot(x - c.x, z - c.z) < c.r * 1.3 + r)) continue;
      // Only where the ground is near level, sitting on its highest sample so it isn't buried.
      let lo = Infinity, hi = -Infinity;
      for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283, h = heightAt(x + Math.cos(a) * r, z + Math.sin(a) * r); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      const h0 = heightAt(x, z);
      if (hi - lo > 0.22 || h0 > lo + 0.12) continue;
      const mesh = new THREE.Mesh(this.blob(rng, r, 11), this.puddleMat);
      mesh.position.set(x, Math.max(hi, h0) + 0.03, z);
      mesh.rotation.y = rng() * 6.283;
      mesh.visible = false;
      this.puddleGroup.add(mesh);
      this.puddles.push({ mesh, x, z, bottom: mesh.position.y, crater: null, r: 0, r0: r, at: 0.25 + rng() * 0.5 });
      i++;
    }
  }

  /** An irregular flat pool of radius about `r`. */
  blob(rng, r, n) {
    const pts = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, k = r * (0.75 + rng() * 0.4); pts.push(new THREE.Vector2(Math.cos(a) * k, Math.sin(a) * k)); }
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts));
    g.applyQuaternion(FLAT);
    return g;
  }

  /**
   * rain: how hard it's raining (0..1.5); wet: how soaked the ground is (0..1);
   * night: 0 day .. 1 night; sky: the sky colour the puddles reflect.
   */
  update(dt, rain, wet, night, sky, flash, sunDir, sunCol) {
    const g = this.game;
    const cam = g.camera.getWorldPosition(_p).clone();
    // ---- puddles fill with the rain and shrink as the ground dries
    this.level = wet;
    const lit = 1 - night * 0.75;
    const u = this.puddleMat.uniforms;
    u.uSky.value.copy(sky).multiplyScalar(0.85 + flash);
    u.uDeep.value.setHex(0x1a1e20).multiplyScalar(lit);
    if (sunDir) u.uSunDir.value.copy(sunDir);
    if (sunCol) u.uSunCol.value.copy(sunCol).multiplyScalar(0.8);
    u.uOpacity.value = Math.min(0.9, wet * 2.2);
    const live = [];
    for (const p of this.puddles) {
      let s;
      if (p.crater) {
        // Depth of water in the bowl; the pool's edge is where the bowl meets it.
        const c = p.crater, y = c.d * 0.38 * Math.min(1, wet * 1.4);
        s = y > 0.02 ? c.r * Math.sqrt(y / c.d) : 0;
        p.mesh.position.y = p.bottom + y;
      } else s = THREE.MathUtils.smoothstep(wet, p.at, p.at + 0.3);
      p.r = p.crater ? s : s * p.r0;   // its radius now
      p.mesh.visible = s > 0.05;
      if (p.mesh.visible) { p.mesh.scale.setScalar(s); live.push(p); }
    }
    // ---- splashes
    const want = rain > 0.03;
    if (want) {
      this.splashAcc += dt * rain * 1100;
      while (this.splashAcc >= 1 && this.splashes.length < SPLASH_N) {
        this.splashAcc--;
        // Thicker near you: uniform over the area within 24 m.
        const a = Math.random() * 6.283, d = 1.2 + Math.sqrt(Math.random()) * 18;
        const x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d;
        const wl = Math.max(waterLevel(x, z), this.puddleAt(x, z));
        if (wl > -Infinity) { this.addRing(x, wl + 0.02, z, 0.35); continue; }
        this.splashes.push({ x, y: heightAt(x, z) + 0.01, z, t: 0, life: 0.14 + Math.random() * 0.1, k: 0.6 + Math.random() * 0.6 });
      }
      this.splashAcc = Math.min(this.splashAcc, 5);
      // Rings on the puddles you can see.
      this.ringAcc += dt * rain * live.length * 2.2;
      while (this.ringAcc >= 1) {
        this.ringAcc--;
        const p = live[(Math.random() * live.length) | 0];
        const rr = p.r * 0.8 * Math.sqrt(Math.random()), a = Math.random() * 6.283;
        this.addRing(p.x + Math.cos(a) * rr, p.mesh.position.y + 0.01, p.z + Math.sin(a) * rr, 0.25 + Math.random() * 0.2);
      }
      this.ringAcc = Math.min(this.ringAcc, 5);
    }
    // ---- draw: crowns pop up and fade; rings spread and fade
    const tint = 0.3 * lit + flash * 0.6;
    let n = 0;
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const s = this.splashes[i];
      s.t += dt;
      if (s.t >= s.life) { this.splashes[i] = this.splashes[this.splashes.length - 1]; this.splashes.pop(); continue; }
      const f = s.t / s.life;
      _m.compose(_s.set(s.x, s.y, s.z), _q.identity(), _p.set(s.k * (0.5 + f * 1.4), s.k * (1 - f) * 1.6 + 0.2, s.k * (0.5 + f * 1.4)));
      this.splash.setMatrixAt(n, _m);
      this.splash.setColorAt(n, _c.setRGB(0.7, 0.76, 0.82).multiplyScalar(tint * (1 - f)));
      n++;
    }
    this.splash.count = n;
    this.splash.instanceMatrix.needsUpdate = true; this.splash.instanceColor.needsUpdate = true;
    let m = 0;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      if (r.t >= r.life) { this.rings[i] = this.rings[this.rings.length - 1]; this.rings.pop(); continue; }
      const f = r.t / r.life, sc = 0.03 + r.size * f;
      _m.compose(_s.set(r.x, r.y, r.z), _q.identity(), _p.set(sc, 1, sc));
      this.ring.setMatrixAt(m, _m);
      this.ring.setColorAt(m, _c.setRGB(0.6, 0.66, 0.72).multiplyScalar(tint * 0.8 * (1 - f)));
      m++;
    }
    this.ring.count = m;
    this.ring.instanceMatrix.needsUpdate = true; this.ring.instanceColor.needsUpdate = true;
  }

  /** The surface height of the puddle at (x, z), or -Infinity if there's none there now. */
  puddleAt(x, z) {
    for (const p of this.puddles) {
      if (!p.mesh.visible) continue;
      const dx = x - p.x, dz = z - p.z, r = p.r * 0.8;   // inside the blob's ragged edge
      if (dx * dx + dz * dz < r * r) return p.mesh.position.y;
    }
    return -Infinity;
  }

  addRing(x, y, z, size) {
    if (this.rings.length >= RING_N) return;
    this.rings.push({ x, y, z, t: 0, life: 0.55 + Math.random() * 0.3, size });
  }
}
