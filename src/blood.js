// Blood on the ground. A hit throws a spray of drops onto the earth beyond the man; the fallen
// bleed out into a pool that spreads over the first half-minute; the wounded leave a trail of
// drips as they stagger on, and a smear where they crawl or are dragged away. Fresh blood is red
// and wet; over a minute it darkens to brown, then fades out like the other marks on the ground.
// It shows brightest on snow and darkest in mud. It has its own layer, so boot prints walking
// over it don't wipe it away.
import * as THREE from 'three';
import { MAP, heightAt, waterLevel, onBridge } from './terrain.js';
import { LOOK } from './soldier.js';

// Pools and sprays keep their own slots, so a long fight's drip trails don't wipe them away.
const N = 1400, BIG = 520;
export const SPLAT = 0, POOL = 1, DRIP = 2, SMEAR = 3;
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _c = new THREE.Color();

const VS = `
  attribute float aBirth; attribute float aLife; attribute float aStrength; attribute float aKind; attribute vec3 aColor;
  attribute float aSeed; attribute float aGrow;
  uniform float uTime; uniform float uLight;
  varying vec2 vUv; varying float vAlpha; varying float vKind; varying vec3 vColor; varying float vSeed; varying float vSpread;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv; vKind = aKind; vSeed = aSeed;
    float t = uTime - aBirth, age = t / aLife;
    vAlpha = t < 0.0 ? 0.0 : aStrength * (1.0 - smoothstep(0.6, 1.0, age));
    // A pool spreads out from the body; everything else lands at full size.
    vSpread = aGrow > 0.0 ? 0.3 + 0.7 * (1.0 - exp(-max(t, 0.0) / aGrow)) : 1.0;
    // Wet red when fresh, drying to brown.
    vColor = mix(aColor, aColor * vec3(0.55, 0.42, 0.38), smoothstep(10.0, 90.0, t)) * uLight;
    vec4 mvPosition = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const FS = `
  varying vec2 vUv; varying float vAlpha; varying float vKind; varying vec3 vColor; varying float vSeed; varying float vSpread;
  #include <fog_pars_fragment>
  float h1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float drop(vec2 p, vec2 c, vec2 r) { vec2 d = (p - c) / r; return 1.0 - smoothstep(0.6, 1.0, dot(d, d)); }
  void main() {
    if (vAlpha <= 0.002) discard;
    vec2 p = vec2(vUv.x, 1.0 - vUv.y);   // y runs away from the wound, the way the blood flew or the man went
    float a = 0.0, shade = 1.0;
    if (vKind < 0.5) {
      // Spray: a wet patch where most of it landed, then drops strung out along the line of
      // the shot, smaller and longer the further they flew.
      vec2 c = p - vec2(0.5, 0.22);
      float r = 0.17 * (0.75 + 0.5 * noise(vec2(atan(c.y, c.x) * 1.6 + vSeed * 17.0, vSeed * 5.0)));
      a = 1.0 - smoothstep(r * 0.8, r, length(c * vec2(1.0, 0.8)));
      for (int i = 0; i < 12; i++) {
        float fi = float(i), s = vSeed * 13.0 + fi * 1.7;
        float y = 0.12 + 0.82 * h1(s), x = 0.5 + (h1(s + 0.5) - 0.5) * (0.25 + 0.6 * y);
        float rr = mix(0.075, 0.018, y) * (0.6 + 0.8 * h1(s + 0.9));
        a = max(a, drop(p, vec2(x, y), vec2(rr, rr * (1.0 + 1.6 * y))));
      }
      shade = 0.85 + 0.3 * noise(p * 9.0 + vSeed);
    } else if (vKind < 1.5) {
      // Pool: a ragged edge where it ran into the dips of the ground, darker where it is deep.
      vec2 c = (p - 0.5) * 2.0;
      float ang = atan(c.y, c.x);
      float edge = 0.62 + 0.3 * noise(vec2(ang * 1.4 + vSeed * 23.0, vSeed * 3.0)) + 0.12 * noise(vec2(ang * 4.0, vSeed * 7.0));
      float r = edge * vSpread, d = length(c);
      a = 1.0 - smoothstep(r - 0.06, r, d);
      shade = mix(0.7, 1.15, smoothstep(0.0, r, d));
      // A few drops splashed around the rim.
      for (int i = 0; i < 5; i++) {
        float s = vSeed * 7.0 + float(i) * 2.3, an = h1(s) * 6.2832, rr = (0.9 + 0.08 * h1(s + 0.3)) * vSpread;
        a = max(a, drop(c, vec2(cos(an), sin(an)) * rr, vec2(0.05)));
      }
    } else if (vKind < 2.5) {
      // Drips: a few round drops fallen from a wound.
      for (int i = 0; i < 4; i++) {
        float s = vSeed * 11.0 + float(i) * 3.1;
        vec2 c = vec2(0.2 + 0.6 * h1(s), 0.15 + 0.7 * h1(s + 0.4));
        float rr = 0.08 + 0.12 * h1(s + 0.8);
        a = max(a, drop(p, c, vec2(rr)) * (i < 2 ? 1.0 : step(0.4, h1(s + 1.2))));
      }
    } else {
      // Smear: streaked along the drag, broken where the body lifted off the ground.
      float across = smoothstep(0.05, 0.4, p.x) * smoothstep(0.95, 0.6, p.x);
      float streak = 0.45 + 0.55 * noise(vec2(p.x * 11.0 + vSeed * 9.0, p.y * 1.5 + vSeed));
      a = across * streak * smoothstep(0.0, 0.2, p.y) * smoothstep(1.0, 0.8, p.y);
      a *= smoothstep(0.2, 0.7, noise(vec2(p.y * 3.0, vSeed * 3.0)));
    }
    float al = a * vAlpha;
    if (al < 0.01) discard;
    gl_FragColor = vec4(vColor * shade, al);
    #include <fog_fragment>
    #include <colorspace_fragment>
  }`;

export class Blood {
  constructor(game) {
    this.game = game;
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    this.birth = new Float32Array(N).fill(-1e9); this.life = new Float32Array(N).fill(1);
    this.strength = new Float32Array(N); this.kind = new Float32Array(N); this.color = new Float32Array(N * 3);
    this.seed = new Float32Array(N); this.grow = new Float32Array(N);
    const at = (arr, n) => new THREE.InstancedBufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
    this.attrs = { aBirth: at(this.birth, 1), aLife: at(this.life, 1), aStrength: at(this.strength, 1), aKind: at(this.kind, 1),
      aColor: at(this.color, 3), aSeed: at(this.seed, 1), aGrow: at(this.grow, 1) };
    for (const k in this.attrs) geo.setAttribute(k, this.attrs[k]);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uLight: { value: 1 } }]),
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, N);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
    game.scene.add(this.mesh);
    this.nextBig = 0; this.next = BIG; this.time = 0;
    this.clear();
  }

  /** A new battle (Game.systems). */
  reset() { this.clear(); }

  clear() {
    this.birth.fill(-1e9);
    this.attrs.aBirth.needsUpdate = true;
    this.walkers = new WeakMap(); this.pooled = new WeakSet(); this.pending = [];
  }

  /** How blood shows on this ground: colour, strength, how long it lasts (s). */
  surface() {
    const w = this.game.weather;
    if (MAP.id === 'forest' || LOOK.winter || (w && w.cur.snow > 0.3)) return { col: 0x8c1510, k: 0.95, life: 600 };
    const mud = w ? w.mud : 0;
    if (mud > 0.25) return { col: 0x3c0b07, k: 0.7 + mud * 0.2, life: 240 };
    if (MAP.id === 'desert') return { col: 0x5e140c, k: 0.85, life: 320 };
    return { col: 0x5a0d09, k: 0.85, life: 300 };
  }

  /** Lay one stain: kind, centre, heading (0 = +z), width and length (m), strength, spread time. */
  lay(kind, x, z, heading, w, l, k = 1, grow = 0) {
    if (this.game.opts.gore === false) return;
    if (waterLevel(x, z) > -Infinity || onBridge(x, z)) return;
    const g = this.game;
    // Blood in a puddle just washes into the water.
    if (g.rainfx && g.rainfx.puddleAt(x, z) > -Infinity) return;
    const s = this.surf || (this.surf = this.surface());
    const e = 0.35, y = heightAt(x, z);
    _y.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize();
    _z.set(Math.sin(heading), 0, Math.cos(heading));
    _x.crossVectors(_y, _z).normalize(); _z.crossVectors(_x, _y).normalize();
    _m.makeBasis(_x.multiplyScalar(w), _y, _z.multiplyScalar(l));
    _m.setPosition(x, y + 0.04, z);
    let i;
    if (kind === POOL || kind === SPLAT) { i = this.nextBig; this.nextBig = (this.nextBig + 1) % BIG; }
    else { i = this.next; this.next = this.next + 1 >= N ? BIG : this.next + 1; }
    this.mesh.setMatrixAt(i, _m);
    this.birth[i] = this.time; this.life[i] = s.life * (0.85 + Math.random() * 0.3);
    this.strength[i] = Math.min(1, s.k * k); this.kind[i] = kind;
    this.seed[i] = Math.random() * 100; this.grow[i] = grow;
    _c.setHex(s.col); this.color.set([_c.r, _c.g, _c.b], i * 3);
    this.dirty = true;
  }

  /** A bullet through a man: drops thrown onto the ground beyond him. */
  spatter(pos, dir) {
    const hz = Math.hypot(dir.x, dir.z);
    const h = hz > 0.05 ? Math.atan2(dir.x, dir.z) : Math.random() * Math.PI * 2;
    // Higher wounds throw it further.
    const up = Math.max(0, Math.min(1.8, pos.y - heightAt(pos.x, pos.z)));
    const d = 0.3 + up * (0.5 + Math.random() * 0.6), len = 0.9 + up * 0.7;
    const cx = pos.x + Math.sin(h) * (d + len * 0.25), cz = pos.z + Math.cos(h) * (d + len * 0.25);
    this.lay(SPLAT, cx, cz, h + (Math.random() - 0.5) * 0.4, 0.55 + Math.random() * 0.3, len);
  }

  /** A body bleeding out where it lies. */
  pool(x, z, size = 1, grow = 9) {
    this.lay(POOL, x, z, Math.random() * Math.PI * 2, 1.5 * size, 1.5 * size, 1, grow);
  }

  follow(obj, pos, stride, laid) {
    let w = this.walkers.get(obj);
    if (!w) { this.walkers.set(obj, { x: pos.x, z: pos.z, acc: 0 }); return; }
    const dx = pos.x - w.x, dz = pos.z - w.z, d = Math.hypot(dx, dz);
    w.x = pos.x; w.z = pos.z;
    if (d > 4) { w.acc = 0; return; }
    if (d < 1e-4) return;
    w.h = Math.atan2(dx, dz);
    w.acc += d;
    if (w.acc >= stride) { w.acc -= stride; laid(w); }
  }

  update(dt) {
    const g = this.game;
    this.time += dt;
    const u = this.mat.uniforms;
    u.uTime.value = this.time;
    // Unlit, so dim it with the light of the field (at night only flares show it up).
    const wx = g.weather;
    if (wx) {
      let lit = 0;
      for (const f of wx.flares) if (f.active) lit += f.bright;
      u.uLight.value = 1 - wx.cur.night * (0.6 - 0.4 * Math.min(1, lit));
    }
    this.surf = this.surface();
    // The dead: once a body has come to rest, it bleeds out underneath.
    for (const rd of g.ragdolls) {
      if (this.pooled.has(rd) || rd.age < 1.2) continue;
      const t = rd.B && rd.B.torso;
      if (!t) { this.pooled.add(rd); continue; }
      if (rd.age < 4 && t.velocity && t.velocity.length() > 0.6) continue;
      this.pooled.add(rd);
      this.pool(t.position.x, t.position.z, 0.85 + Math.random() * 0.5, 7 + Math.random() * 6);
    }
    for (const d of g.dogs || []) {
      if (d.alive || !d.pos || this.pooled.has(d)) continue;
      this.pooled.add(d);
      this.pool(d.pos.x, d.pos.z, 0.55, 6);
    }
    // The wounded: drips as they go, a smear where they crawl or are hauled away, and a
    // spreading stain where they lie waiting for help.
    for (const e of g.enemies) {
      if (!e.alive || e.vehicle) continue;
      const inj = e.inj || {};
      // An open wound bleeds steadily; a hit limb now and then.
      const stride = e.bleed > 0 ? 0.75 : (inj.legL || inj.legR || e.crippled) ? 1.8 : (inj.armL || inj.armR) ? 3.2 : 0;
      if (!stride) continue;
      if (e.state === 'dragged' || e.prone) {
        this.follow(e, e.pos, 0.9, (w) => this.lay(SMEAR, e.pos.x, e.pos.z, w.h + (Math.random() - 0.5) * 0.25, 0.32 + Math.random() * 0.18, 1.1, e.bleed > 0 ? 0.6 : 0.35));
      } else {
        this.follow(e, e.pos, stride * (0.7 + Math.random() * 0.6), (w) => {
          const s = (Math.random() - 0.5) * 0.3;
          this.lay(DRIP, e.pos.x + Math.cos(w.h) * s, e.pos.z - Math.sin(w.h) * s, w.h, 0.3, 0.4, e.bleed > 0 ? 0.9 : 0.6);
        });
      }
      if (e.state === 'down' && !e.downPool) { e.downPool = true; this.pool(e.pos.x, e.pos.z, 0.6, 14); }
    }
    if (this.dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      for (const k in this.attrs) this.attrs[k].needsUpdate = true;
      this.dirty = false;
    }
  }
}
