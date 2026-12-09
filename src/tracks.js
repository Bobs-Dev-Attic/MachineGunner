// Marks on the ground: boot prints, paw prints, drag marks where men crawled, and the tread of
// tanks and tyres of jeeps. Everything that moves is followed; every stride or so a mark is laid
// flat on the slope. How dark and how lasting it is depends on the ground: deep in snow, dark and
// wet in mud, soft in sand, faint on dry earth. Each mark fades out by itself in the shader.
import * as THREE from 'three';
import { MAP, heightAt, waterLevel, onBridge } from './terrain.js';
import { LOOK } from './soldier.js';

const N = 2400;
const BOOT = 0, PAW = 1, TANK = 2, TYRE = 3, DRAG = 4;
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _c = new THREE.Color();

const VS = `
  attribute float aBirth; attribute float aLife; attribute float aStrength; attribute float aKind; attribute vec3 aColor;
  uniform float uTime;
  varying vec2 vUv; varying float vAlpha; varying float vKind; varying vec3 vColor;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv; vKind = aKind; vColor = aColor;
    float age = (uTime - aBirth) / aLife;
    // Fresh prints are crisp; old ones soften away (the rain and wind fill them in).
    vAlpha = age < 0.0 ? 0.0 : aStrength * (1.0 - smoothstep(0.55, 1.0, age));
    vec4 mvPosition = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const FS = `
  varying vec2 vUv; varying float vAlpha; varying float vKind; varying vec3 vColor;
  #include <fog_pars_fragment>
  float ell(vec2 p, vec2 c, vec2 r) { vec2 d = (p - c) / r; return 1.0 - smoothstep(0.75, 1.0, dot(d, d)); }
  void main() {
    if (vAlpha <= 0.002) discard;
    vec2 p = vec2(vUv.x, 1.0 - vUv.y);   // y runs from heel to toe, along the way of travel
    float a = 0.0;
    if (vKind < 0.5) {
      // Boot: the sole and the heel, with a hint of hobnail tread.
      a = max(ell(p, vec2(0.5, 0.66), vec2(0.42, 0.33)), ell(p, vec2(0.5, 0.16), vec2(0.36, 0.15)));
      a *= 0.8 + 0.2 * step(0.5, fract(p.y * 7.0));
    } else if (vKind < 1.5) {
      // Paw: a pad and four toes.
      a = ell(p, vec2(0.5, 0.32), vec2(0.3, 0.24));
      a = max(a, ell(p, vec2(0.2, 0.68), vec2(0.13, 0.15)));
      a = max(a, ell(p, vec2(0.4, 0.82), vec2(0.13, 0.15)));
      a = max(a, ell(p, vec2(0.6, 0.82), vec2(0.13, 0.15)));
      a = max(a, ell(p, vec2(0.8, 0.68), vec2(0.13, 0.15)));
    } else if (vKind < 2.5) {
      // Tank track: cleats across the belt, the ridges between them shallower.
      float edge = smoothstep(0.0, 0.08, p.x) * smoothstep(1.0, 0.92, p.x);
      a = edge * (0.55 + 0.45 * step(0.45, fract(p.y * 6.0)));
    } else if (vKind < 3.5) {
      // Tyre: a chevron tread.
      float edge = smoothstep(0.0, 0.15, p.x) * smoothstep(1.0, 0.85, p.x);
      a = edge * (0.6 + 0.4 * step(0.5, fract(p.y * 8.0 + abs(p.x - 0.5) * 2.0)));
    } else {
      // Drag mark: a soft smear where a man crawled.
      a = smoothstep(0.0, 0.35, p.x) * smoothstep(1.0, 0.65, p.x) * (0.7 + 0.3 * sin(p.y * 9.0));
    }
    // Feather the ends of strip marks so segments run into one another.
    if (vKind > 1.5) a *= smoothstep(0.0, 0.12, p.y) * smoothstep(1.0, 0.88, p.y);
    float al = a * vAlpha;
    if (al < 0.01) discard;
    gl_FragColor = vec4(vColor, al);
    #include <fog_fragment>
    #include <colorspace_fragment>
  }`;

export class Tracks {
  constructor(game) {
    this.game = game;
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    // Instance attributes: written once when a mark is laid, never touched again.
    this.birth = new Float32Array(N).fill(-1e9); this.life = new Float32Array(N).fill(1);
    this.strength = new Float32Array(N); this.kind = new Float32Array(N); this.color = new Float32Array(N * 3);
    const at = (arr, n) => new THREE.InstancedBufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
    this.attrs = { aBirth: at(this.birth, 1), aLife: at(this.life, 1), aStrength: at(this.strength, 1), aKind: at(this.kind, 1), aColor: at(this.color, 3) };
    for (const k in this.attrs) geo.setAttribute(k, this.attrs[k]);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, N);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1; // under puddles, smoke and blood
    for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
    game.scene.add(this.mesh);
    this.next = 0; this.time = 0;
    this.walkers = new WeakMap();
    this.dirty = null;
  }

  /** Clear the ground (a new game or map). */
  /** A new battle (Game.systems). */
  reset() { this.clear(); }

  clear() {
    this.birth.fill(-1e9);
    this.attrs.aBirth.needsUpdate = true;
    this.walkers = new WeakMap();
  }

  /** What the ground takes a mark like: colour, how dark, how long it lasts (s). */
  surface() {
    const w = this.game.weather;
    if (MAP.id === 'forest' || LOOK.winter || (w && w.cur.snow > 0.3)) return { col: 0x7f8a99, k: 0.75, life: 260 };
    const mud = w ? w.mud : 0;
    if (MAP.id === 'desert') return { col: 0x8a6c46, k: 0.45 + mud * 0.2, life: 110 };
    if (mud > 0.25) return { col: 0x261d13, k: 0.35 + mud * 0.4, life: 160 };
    if (MAP.id === 'town' || MAP.id === 'ruins') return { col: 0x2e2a24, k: 0.22, life: 50 };
    return { col: 0x2f2619, k: 0.26 + mud * 0.3, life: 70 };
  }

  /** Lay one mark: kind, centre, heading (radians, 0 = +z), width and length in metres. */
  lay(kind, x, z, heading, w, l, k = 1) {
    if (waterLevel(x, z) > -Infinity || onBridge(x, z)) return;
    const g = this.game;
    if (g.rainfx && g.rainfx.puddleAt(x, z) > -Infinity) return;
    const s = this.surf || (this.surf = this.surface());
    // Lie flat on the slope.
    const e = 0.35, y = heightAt(x, z);
    _y.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize();
    _z.set(Math.sin(heading), 0, Math.cos(heading));
    _x.crossVectors(_y, _z).normalize(); _z.crossVectors(_x, _y).normalize();
    // A right-handed basis (a mirrored one would turn the quad's face away from the camera).
    _m.makeBasis(_x.multiplyScalar(w), _y, _z.multiplyScalar(l));
    _m.setPosition(x, y + 0.035, z);
    const i = this.next; this.next = (this.next + 1) % N;
    this.mesh.setMatrixAt(i, _m);
    this.birth[i] = this.time; this.life[i] = s.life * (0.8 + Math.random() * 0.4) * (kind === TANK ? 1.5 : 1);
    this.strength[i] = Math.min(1, s.k * k); this.kind[i] = kind;
    _c.setHex(s.col); this.color.set([_c.r, _c.g, _c.b], i * 3);
    (this.dirty || (this.dirty = [])).push(i);
  }

  /** Follow something that moves; lay a mark each time it has gone `stride` metres. */
  follow(obj, pos, stride, laid) {
    let w = this.walkers.get(obj);
    if (!w) { this.walkers.set(obj, { x: pos.x, z: pos.z, acc: 0, side: 1, h: 0 }); return; }
    const dx = pos.x - w.x, dz = pos.z - w.z, d = Math.hypot(dx, dz);
    w.x = pos.x; w.z = pos.z;
    if (d > 4) { w.acc = 0; return; }      // teleported or respawned
    if (d < 1e-4) return;
    w.h = Math.atan2(dx, dz);
    w.acc += d;
    if (w.acc >= stride) { w.acc -= stride; w.side = -w.side; laid(w); }
  }

  update(dt) {
    const g = this.game;
    this.time += dt;
    this.mat.uniforms.uTime.value = this.time;
    this.surf = this.surface();
    const boot = (pos) => (w) => {
      // Left, right: each print a little off the line of march.
      const px = Math.cos(w.h) * 0.12 * w.side, pz = -Math.sin(w.h) * 0.12 * w.side;
      this.lay(BOOT, pos.x + px, pos.z + pz, w.h, 0.13, 0.3);
    };
    for (const e of g.enemies) {
      if (!e.alive || e.vehicle || e.state === 'dragged' || e.state === 'mortarCrew') continue;
      if (e.prone) this.follow(e, e.pos, 0.9, (w) => this.lay(DRAG, e.pos.x, e.pos.z, w.h, 0.5, 1.0, 0.8));
      else this.follow(e, e.pos, 0.72, boot(e.pos));
    }
    for (const s of g.squad || []) if (s.pos && s.alive !== false) this.follow(s, s.pos, 0.72, boot(s.pos));
    for (const r of g.runners || []) if (r.pos && r.alive !== false) this.follow(r, r.pos, 0.72, boot(r.pos));
    for (const d of g.dogs || []) {
      if (!d.alive || !d.pos) continue;
      this.follow(d, d.pos, 0.42, (w) => {
        const px = Math.cos(w.h) * 0.08 * w.side, pz = -Math.sin(w.h) * 0.08 * w.side;
        this.lay(PAW, d.pos.x + px, d.pos.z + pz, w.h, 0.09, 0.1, 0.9);
      });
    }
    for (const v of g.vehicles || []) {
      if (v.kind !== 'tank' && v.kind !== 'jeep') continue;
      const tank = v.kind === 'tank', half = tank ? 1.25 : 0.72;
      this.follow(v, v.pos, tank ? 0.8 : 0.7, (w) => {
        const h = v.heading ?? w.h, cx = Math.cos(h) * half, cz = -Math.sin(h) * half;
        for (const sgn of [1, -1]) this.lay(tank ? TANK : TYRE, v.pos.x + cx * sgn, v.pos.z + cz * sgn, h, tank ? 0.55 : 0.22, tank ? 0.95 : 0.85, tank ? 1.15 : 1);
      });
    }
    if (this.dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      for (const k in this.attrs) this.attrs[k].needsUpdate = true;
      this.dirty = null;
    }
  }
}
