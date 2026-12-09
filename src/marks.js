// Bullet holes and scorch marks on walls, buildings, rocks, wrecks and sandbags. A round leaves
// a dark hole with a ring of chipped plaster, stone or paint around it (a torn sack with sand
// spilling on sandbags); a shell leaves a sooty blast mark peppered with fragment pocks, still
// glowing for a moment. Marks lie on the face that was hit and stay for the rest of the fight
// (the oldest go first once there are many); when a sandbag bursts or a wall comes down, its
// marks go with it.
import * as THREE from 'three';

const N = 1600;
export const HOLE = 0, SCORCH = 1, POCK = 2, TEAR = 3;
const _m = new THREE.Matrix4(), _n = new THREE.Vector3(), _t = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Color();
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _nm = new THREE.Matrix3(), _im = new THREE.Matrix4(), _ray = new THREE.Ray(), _box = new THREE.Box3();
const raycaster = new THREE.Raycaster();

const VS = `
  attribute float aBirth; attribute float aKind; attribute float aSeed; attribute vec3 aColor;
  uniform float uTime; uniform float uLight;
  varying vec2 vUv; varying float vKind; varying float vSeed; varying vec3 vColor; varying float vEmber;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv; vKind = aKind; vSeed = aSeed; vColor = aColor * uLight;
    vEmber = aKind > 0.5 && aKind < 1.5 ? exp(-max(uTime - aBirth, 0.0) * 0.9) : 0.0;
    vec4 mvPosition = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const FS = `
  varying vec2 vUv; varying float vKind; varying float vSeed; varying vec3 vColor; varying float vEmber;
  #include <fog_pars_fragment>
  float h1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    vec2 c = (vUv - 0.5) * 2.0;
    float d = length(c), ang = atan(c.y, c.x);
    vec3 col = vColor; float a = 0.0;
    if (vKind < 0.5 || vKind > 1.5) {
      // Hole (or a fragment pock, smaller and shallower): a black core, a ring of chipped
      // surface knocked off round it, and a few short cracks.
      float rag = 0.85 + 0.3 * noise(vec2(ang * 2.2 + vSeed * 31.0, vSeed));
      float core = 1.0 - smoothstep(0.24, 0.32, d / rag);
      float ring = 1.0 - smoothstep(0.55, 0.75, d / rag);
      float crack = 0.0;
      if (vKind < 0.5) for (int i = 0; i < 4; i++) {
        float ca = h1(vSeed + float(i) * 1.37) * 6.2832, dd = abs(sin(ang - ca)) * d;
        crack = max(crack, (1.0 - smoothstep(0.012, 0.03, dd)) * step(0.0, cos(ang - ca)) * (1.0 - smoothstep(0.5, 0.95, d)));
      }
      float shade = mix(0.08, 1.0, smoothstep(0.22, 0.5, d / rag));     // darker into the crater
      col = mix(vColor * shade, vec3(0.02), core);
      col = mix(col, vec3(0.05), crack * (1.0 - ring) * 0.85);
      a = max(max(core, ring * (vKind > 1.5 ? 0.55 : 0.65) * (0.7 + 0.3 * noise(c * 8.0 + vSeed))), crack * 0.8);
    } else if (vKind < 1.5) {
      // Scorch: soot thickest at the middle, feathered and streaky at the edge.
      float edge = 0.6 + 0.35 * noise(vec2(ang * 1.8 + vSeed * 17.0, vSeed * 3.0)) + 0.15 * noise(c * 5.0 + vSeed);
      float k = 1.0 - smoothstep(edge * 0.3, edge, d);
      a = k * (0.65 + 0.35 * noise(c * 9.0 + vSeed * 2.0));
      col = mix(vec3(0.06, 0.055, 0.05), vec3(0.015), smoothstep(0.2, 0.9, k));
      // Hot for a moment after the burst.
      col += vec3(1.0, 0.35, 0.05) * vEmber * smoothstep(0.55, 0.95, k) * 2.0;
    } else {
      a = 0.0;
    }
    if (vKind > 2.5) {
      // Torn sacking: a ragged dark hole with frayed cloth round it.
      vec2 q = c * vec2(1.0, 1.7);
      float rag = 0.75 + 0.5 * noise(vec2(atan(q.y, q.x) * 2.0 + vSeed * 9.0, vSeed));
      float l = length(q) / rag;
      float hole = 1.0 - smoothstep(0.3, 0.4, l);
      float fray = (1.0 - smoothstep(0.4, 0.62, l)) * (0.6 + 0.4 * noise(q * 14.0 + vSeed));
      col = mix(vColor, vec3(0.035, 0.03, 0.025), hole);
      a = max(hole, fray * 0.7);
    }
    if (a < 0.02) discard;
    gl_FragColor = vec4(col, a);
    #include <fog_fragment>
    #include <colorspace_fragment>
  }`;

export class WallMarks {
  constructor(game) {
    this.game = game;
    const geo = new THREE.PlaneGeometry(1, 1);   // faces +z
    this.birth = new Float32Array(N).fill(-1e9); this.kind = new Float32Array(N); this.seed = new Float32Array(N);
    this.color = new Float32Array(N * 3);
    const at = (arr, n) => new THREE.InstancedBufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
    this.attrs = { aBirth: at(this.birth, 1), aKind: at(this.kind, 1), aSeed: at(this.seed, 1), aColor: at(this.color, 3) };
    for (const k in this.attrs) geo.setAttribute(k, this.attrs[k]);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uLight: { value: 1 } }]),
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, N);
    this.mesh.frustumCulled = false;
    this.owner = new Array(N).fill(null);   // the mesh (or sandbag) each mark is on
    this.hidden = _m.makeScale(0, 0, 0).clone();
    for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, this.hidden);
    game.scene.add(this.mesh);
    this.next = 0; this.time = 0; this.checkT = 0;
  }

  /** A new battle (Game.systems). */
  reset() { this.clear(); }

  clear() {
    for (let i = 0; i < N; i++) if (this.owner[i]) { this.owner[i] = null; this.mesh.setMatrixAt(i, this.hidden); }
    this.dirty = true;
  }

  /** Put a mark on a surface: world point, world normal (facing out), size in metres. */
  put(kind, p, n, size, col, owner) {
    _n.copy(n).normalize();
    // Any direction across the face will do; spin it so no two marks look alike.
    _t.set(Math.abs(_n.y) > 0.9 ? 1 : 0, Math.abs(_n.y) > 0.9 ? 0 : 1, 0).cross(_n).normalize();
    _t.applyAxisAngle(_n, Math.random() * Math.PI * 2);
    _b.crossVectors(_n, _t);
    _m.makeBasis(_t.multiplyScalar(size), _b.multiplyScalar(size), _n);
    _m.setPosition(p.x + _n.x * 0.012, p.y + _n.y * 0.012, p.z + _n.z * 0.012);
    const i = this.next; this.next = (this.next + 1) % N;
    this.mesh.setMatrixAt(i, _m);
    this.birth[i] = this.time; this.kind[i] = kind; this.seed[i] = Math.random() * 100;
    // Unlit, so shade it as the face it lies on is shaded: brighter facing the sun.
    const L = this.game.weather && this.game.weather.lightDir;
    const k = L ? 0.5 + 0.5 * Math.max(0, _n.dot(L)) : 0.8;
    _c.copy(col).multiplyScalar(k); this.color.set([_c.r, _c.g, _c.b], i * 3);
    this.owner[i] = owner || true;
    this.dirty = true;
    return i;
  }

  /** The colour of the surface at a ray hit, as chipped-off material looks (paler). */
  surfaceColor(hit, out) {
    const o = hit.object;
    out.set(0x9a9284);
    if (o) {
      if (o.isInstancedMesh && o.instanceColor && hit.instanceId != null) o.getColorAt(hit.instanceId, out);
      else if (o.material && !Array.isArray(o.material) && o.material.color) out.copy(o.material.color);
    }
    // Metal shows bright where the paint is knocked off; everything else pales with dust.
    if (o && o.userData.metal) return out.lerp(_c.setRGB(0.55, 0.55, 0.52), 0.6);
    return out.lerp(_c.setRGB(0.85, 0.82, 0.76), 0.22);
  }

  /** World normal of a raycast hit, facing back towards `dir`'s origin. */
  normalOf(hit, dir, out) {
    if (!hit.face) return out.copy(dir).negate();
    out.copy(hit.face.normal);
    const o = hit.object;
    if (o.isInstancedMesh && hit.instanceId != null) {
      o.getMatrixAt(hit.instanceId, _im);
      _im.premultiply(o.matrixWorld);
      out.applyMatrix3(_nm.getNormalMatrix(_im));
    } else out.applyMatrix3(_nm.getNormalMatrix(o.matrixWorld));
    out.normalize();
    if (out.dot(dir) > 0) out.negate();
    return out;
  }

  /** A bullet hit on a wall, building, rock or wreck (a raycast hit with face and object). */
  bullet(hit, dir) {
    if (!hit.object || hit.object.userData.tree) return;
    const n = this.normalOf(hit, dir, _d);
    const sandbag = hit.object.userData.sandbag;
    const col = sandbag ? _c.setHex(0x9c875e).clone() : this.surfaceColor(hit, new THREE.Color());
    this.put(sandbag ? TEAR : HOLE, hit.point, n, sandbag ? 0.14 : 0.1 + Math.random() * 0.06, col, hit.object);
  }

  /** Where a bag's box is struck from a direction: point and outward normal (world), or null. */
  bagFace(b, from, out, nOut) {
    const env = this.game.env, geo = env.bagMesh.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    _im.copy(b.matrix).premultiply(env.bagMesh.matrixWorld);
    const inv = _m.copy(_im).invert();
    // Aim from the shooter's side at a random spot on the bag.
    _v.set(from.x, from.y != null ? from.y : b.pos.y, from.z);
    const o = _v.applyMatrix4(inv);
    const s = geo.boundingBox.getSize(_t);
    const target = _b.set((Math.random() - 0.5) * s.x * 0.8, (Math.random() - 0.5) * s.y * 0.7, (Math.random() - 0.5) * s.z * 0.8);
    _ray.origin.copy(o); _ray.direction.copy(target).sub(o).normalize();
    _box.copy(geo.boundingBox);
    if (!_ray.intersectBox(_box, out)) return null;
    // The face hit: the axis the point lies furthest out on, relative to the half size.
    const hx = out.x / (s.x / 2), hy = out.y / (s.y / 2), hz = out.z / (s.z / 2);
    const ax = Math.abs(hx), ay = Math.abs(hy), az = Math.abs(hz);
    nOut.set(0, 0, 0);
    if (ax >= ay && ax >= az) nOut.x = Math.sign(hx); else if (ay >= az) nOut.y = Math.sign(hy); else nOut.z = Math.sign(hz);
    out.applyMatrix4(_im);
    nOut.applyMatrix3(_nm.getNormalMatrix(_im)).normalize();
    return out;
  }

  /** A round into one of a nest's sandbags. */
  bagShot(b, from) {
    const p = this.bagFace(b, from, new THREE.Vector3(), _n);
    if (p) this.put(b.stone ? POCK : TEAR, p, _n.clone(), b.stone ? 0.07 + Math.random() * 0.04 : 0.12 + Math.random() * 0.05, _c.setHex(b.stone ? 0x5e5950 : 0x9c875e).clone(), b);
  }

  /** A sandbag burst or was knocked away: its marks go too. */
  dropOwner(o) {
    for (let i = 0; i < N; i++) if (this.owner[i] === o) { this.owner[i] = null; this.mesh.setMatrixAt(i, this.hidden); this.dirty = true; }
  }

  /** A shell burst: soot on the walls and bags around it, peppered with fragment pocks. */
  blast(pos, radius) {
    const g = this.game, reach = radius * 1.5;
    const near = g.env.props.filter((m) => {
      if (!m.visible || !m.parent || (m.userData && m.userData.tree)) return false;
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      _v.copy(m.geometry.boundingSphere.center).applyMatrix4(m.matrixWorld);
      // Instanced rocks spread over the map: let the ray test sort them out.
      return m.isInstancedMesh || _v.distanceTo(pos) < reach + m.geometry.boundingSphere.radius * m.matrixWorld.getMaxScaleOnAxis();
    });
    for (const w of g.wreckProps) near.push(w);
    if (near.length) {
      raycaster.far = reach;
      const o = _t.copy(pos); o.y += 0.4;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2 + Math.random() * 0.3;
        _d.set(Math.cos(a), (Math.random() - 0.2) * 0.6, Math.sin(a)).normalize();
        raycaster.set(o, _d);
        const hit = raycaster.intersectObjects(near, false)[0];
        if (!hit || !hit.object) continue;
        const k1 = 1 - hit.distance / reach;
        const n = this.normalOf(hit, _d, new THREE.Vector3());
        this.put(SCORCH, hit.point, n, (1.2 + radius * 0.45) * (0.5 + k1 * 0.7), _c.setRGB(0, 0, 0).clone(), hit.object);
        const sc = this.surfaceColor(hit, new THREE.Color());
        for (let j = 0; j < 2 + k1 * 5; j++) {
          _v.copy(hit.point).addScaledVector(_b.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).projectOnPlane(n), 1.4 * (0.5 + k1));
          this.put(POCK, _v, n, 0.05 + Math.random() * 0.05, sc, hit.object);
        }
      }
    }
    // Sandbags that took the blast and are still standing.
    for (const b of g.env.nestBags) {
      if (!b.alive) continue;
      const d = b.pos.distanceTo(pos);
      if (d > radius * 1.6) continue;
      const p = this.bagFace(b, pos, new THREE.Vector3(), _n);
      if (!p) continue;
      this.put(SCORCH, p, _n.clone(), 0.45 + Math.random() * 0.2, _c.setRGB(0, 0, 0).clone(), b);
      if (!b.stone && Math.random() < 0.6) this.put(TEAR, p, _n.clone(), 0.1, _c.setHex(0x9c875e).clone(), b);
    }
  }

  update(dt) {
    const g = this.game;
    this.time += dt;
    const u = this.mat.uniforms;
    u.uTime.value = this.time;
    const wx = g.weather;
    if (wx) {
      let lit = 0;
      for (const f of wx.flares) if (f.active) lit += f.bright;
      // Dimmed under overcast and at night, as the walls themselves are.
      u.uLight.value = (1 - wx.cur.night * (0.65 - 0.4 * Math.min(1, lit))) * (1 - wx.cur.cover * 0.25);
    }
    // Marks on things that have gone (a wrecked vehicle hauled off, a fallen wall, a dug-out
    // MG team's bags) go with them.
    if ((this.checkT -= dt) <= 0) {
      this.checkT = 0.5;
      for (let i = 0; i < N; i++) {
        const o = this.owner[i];
        if (!o || o === true) continue;
        const gone = o.isObject3D ? (!o.parent || !o.visible || !inScene(o)) : !o.alive;
        if (gone) { this.owner[i] = null; this.mesh.setMatrixAt(i, this.hidden); this.dirty = true; }
      }
    }
    if (this.dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      for (const k in this.attrs) this.attrs[k].needsUpdate = true;
      this.dirty = false;
    }
  }
}

function inScene(o) {
  while (o.parent) { if (!o.visible) return false; o = o.parent; }
  return o.isScene;
}
