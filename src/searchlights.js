// Searchlights. At night two big lamps on the flanks of our line come on and sweep their beams
// slowly back and forth across the field. The beam is a shaft of light in the night air (stronger
// in fog, rain, snow and smoke, where there is more haze to catch it) with a bright pool where it
// meets the ground. When the beam falls on a man the crew hold it on him for a few seconds: our
// gunners can see him at any range, and a man held in the glare is dazzled (his aim suffers) and
// often throws himself flat. A shell bursting close enough smashes the lamp; it stays dark until
// the next battle. Two lights, always in the scene: the light count never changes.
import * as THREE from 'three';
import { heightAt } from './terrain.js';

const N = 2;
const ANGLE = 0.075;          // half-angle of the beam (rad)
const LEN = 170;              // how far the visible shaft reaches (m)
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();
const Z = new THREE.Vector3(0, 0, 1);

const BEAM_VS = `
  varying float vAlong; varying vec3 vN; varying vec3 vView;
  void main() {
    vAlong = position.z / ${LEN.toFixed(1)};
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const BEAM_FS = `
  uniform float uK; uniform vec3 uColor;
  varying float vAlong; varying vec3 vN; varying vec3 vView;
  void main() {
    // Brightest along the axis (seen side on, the middle of the shaft), soft at its edges, fading
    // away with distance from the lamp.
    float side = abs(dot(normalize(vN), vView));
    float a = pow(side, 1.4) * pow(1.0 - vAlong, 0.9) * smoothstep(0.0, 0.03, vAlong) * uK;
    gl_FragColor = vec4(uColor * a, a);
  }`;

function glowTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.15, 'rgba(255,255,255,0.7)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Searchlights {
  constructor(game) {
    this.game = game;
    this.lamps = [];
    const metal = new THREE.MeshLambertMaterial({ color: 0x3a3f36 });
    const glass = new THREE.MeshBasicMaterial({ color: 0x20242a });
    const bagMat = new THREE.MeshLambertMaterial({ color: 0x8a7a58 });
    const beamGeo = new THREE.CylinderGeometry(LEN * Math.tan(ANGLE), 0.45, LEN, 24, 1, true);
    beamGeo.rotateX(Math.PI / 2); beamGeo.translate(0, 0, LEN / 2);
    const glow = glowTexture();
    for (let i = 0; i < N; i++) {
      const root = new THREE.Group();
      // A low ring of sandbags, a pedestal, the yoke and the drum.
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.6, 10, 1, true), bagMat);
      ring.material.side = THREE.DoubleSide; ring.position.y = 0.3;
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3, 1.0, 8), metal); ped.position.y = 0.5;
      const yaw = new THREE.Group(); yaw.position.y = 1.05;
      const yoke = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.5, 0.12), metal); yoke.position.y = 0.2;
      const head = new THREE.Group(); head.position.y = 0.42;
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.7, 16), metal); drum.rotation.x = Math.PI / 2;
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.38, 16), glass.clone()); lens.position.z = 0.36;
      head.add(drum, lens); yaw.add(yoke, head); root.add(ring, ped, yaw);
      const beamMat = new THREE.ShaderMaterial({
        vertexShader: BEAM_VS, fragmentShader: BEAM_FS, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uK: { value: 0 }, uColor: { value: new THREE.Color(0xdfe6ff) } },
      });
      const beam = new THREE.Mesh(beamGeo, beamMat); beam.frustumCulled = false; beam.renderOrder = 6;
      const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xeef2ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      flare.renderOrder = 7;
      const light = new THREE.SpotLight(0xe8eeff, 0, 240, ANGLE * 1.15, 0.45, 1);
      game.scene.add(root, beam, flare, light, light.target);
      this.lamps.push({ i, root, yaw, head, lens, beam, flare, light, on: 0, broken: false,
        aim: new THREE.Vector3(0, 0, -60), want: new THREE.Vector3(), lamp: new THREE.Vector3(),
        sweepT: Math.random() * 10, lock: null, lockT: 0, coolT: 0, side: i ? 1 : -1 });
    }
    this.place();
  }

  /** Put the lamps behind the outer nests (a new map or battle). */
  /** A new battle (Game.systems): back in their places. */
  reset() { this.place(); }

  place() {
    const st = this.game.stations;
    const xs = st.map((s) => s.pos.x), zs = st.map((s) => s.pos.z);
    const minX = Math.min(...xs), maxX = Math.max(...xs), z = Math.max(...zs) + 7;
    for (const L of this.lamps) {
      const x = (L.side < 0 ? minX - 10 : maxX + 10);
      const y = heightAt(x, z);
      L.root.position.set(x, y, z);
      L.lamp.set(x, y + 1.47, z);
      L.broken = false; L.lock = null; L.lockT = 0; L.coolT = 0; L.on = 0;
      L.lens.material.color.setHex(0x20242a);
      L.aim.set(x * 0.4, 0, -60);
    }
  }

  /** Is `p` standing in a beam's light? (crews see him whatever the dark.) */
  lit(p) {
    for (const L of this.lamps) {
      if (L.broken || L.on < 0.5) continue;
      _d.copy(L.aim).sub(L.lamp);
      const len = _d.length(); _d.multiplyScalar(1 / len);
      _v.copy(p).sub(L.lamp); _v.y += 0.9;
      const along = _v.dot(_d);
      if (along < 5 || along > len + 20) continue;
      const off = _v.addScaledVector(_d, -along).length();
      if (off < along * Math.tan(ANGLE) * 1.25 + 0.6) return true;
    }
    return false;
  }

  /** A blast: a lamp close enough is smashed. */
  blast(pos, radius) {
    for (const L of this.lamps) {
      if (L.broken) continue;
      if (pos.distanceTo(L.lamp) < Math.max(3.2, radius * 0.6)) {
        L.broken = true;
        L.lens.material.color.setHex(0x0c0d0e);
        const g = this.game;
        for (let k = 0; k < 14; k++) g.particles.fire.spawn(L.lamp, { x: (Math.random() - 0.5) * 4, y: 1 + Math.random() * 3, z: (Math.random() - 0.5) * 4 }, 0.04, 0xdfe8ff, 0.5);
        if (L.lamp.distanceTo(g.playerPos) < 60) g.notify('Searchlight knocked out', 'bad');
      }
    }
  }

  update(dt) {
    const g = this.game, w = g.weather, c = w.cur;
    const night = THREE.MathUtils.smoothstep(c.night, 0.45, 0.75);
    // More haze in the air, more of the beam to see.
    const haze = 0.55 + c.mist * 0.9 + c.rain * 0.5 + c.snow * 0.6 + (w.fogOpt === 'thick' ? 0.6 : w.fogOpt === 'light' ? 0.3 : 0);
    const cam = g.camera.position;
    for (const L of this.lamps) {
      // Switching on at dusk, off at dawn; a smashed lamp is dark.
      const want = L.broken ? 0 : night;
      L.on += THREE.MathUtils.clamp(want - L.on, -dt * 1.5, dt * 0.8);
      const on = L.on;
      if (on > 0.02) this.steer(L, dt);
      // The lamp head follows the aim.
      _d.copy(L.aim).sub(L.lamp).normalize();
      L.yaw.rotation.y = Math.atan2(_d.x, _d.z);
      L.head.rotation.x = -Math.asin(THREE.MathUtils.clamp(_d.y, -1, 1));
      // A small flicker in the arc's light.
      const k = on * (0.94 + 0.06 * Math.sin(g.time * 47 + L.i * 5));
      L.light.position.copy(L.lamp).addScaledVector(_d, 0.5);
      L.light.target.position.copy(L.aim);
      L.light.intensity = k * 420;
      L.beam.visible = k > 0.01;
      L.beam.position.copy(L.light.position);
      L.beam.quaternion.setFromUnitVectors(Z, _d);
      L.beam.material.uniforms.uK.value = k * Math.min(1.4, haze) * 0.5;
      L.lens.material.color.setHex(L.broken ? 0x0c0d0e : k > 0.05 ? 0xf2f5ff : 0x20242a);
      // The glare of the lens, brightest when it turns toward you.
      _v.copy(cam).sub(L.lamp).normalize();
      const facing = Math.max(0, _v.dot(_d));
      L.flare.visible = k > 0.01;
      L.flare.position.copy(L.lamp).addScaledVector(_d, 0.45);
      L.flare.material.opacity = k * (0.35 + Math.pow(facing, 8) * 0.65);
      L.flare.scale.setScalar(1.6 + Math.pow(facing, 6) * 9);
    }
  }

  /** Where the beam goes: a slow sweep across the field, or held on a man it has caught. */
  steer(L, dt) {
    const g = this.game;
    L.sweepT += dt; L.coolT -= dt;
    if (L.lock) {
      L.lockT -= dt;
      const e = L.lock;
      if (!e.alive || L.lockT <= 0) { L.lock = null; L.coolT = 2.5 + Math.random() * 2; }
      else {
        L.want.set(e.pos.x, e.pos.y + 0.6, e.pos.z);
        // Held in the glare: dazzled, and likely to drop flat.
        e.dazzleUntil = g.time + 0.6;
        if (!e.prone && !e.team && !e.vehicle && (e.state === 'advance' || e.state === 'aim') && Math.random() < dt * 0.6 * (1.2 - (e.pers ? e.pers.courage : 0.5))) {
          e.state = 'fall'; e.stateT = 0.35;
        }
      }
    }
    if (!L.lock) {
      // Each lamp covers its own half of the field (with overlap), sweeping out and back, and
      // reaching nearer and farther in turn.
      const s = L.sweepT;
      const x = L.side * 22 + Math.sin(s * 0.21 + L.i * 2) * 52;
      const z = -70 + Math.sin(s * 0.083 + L.i) * 42;
      L.want.set(x, heightAt(x, z), z);
      // Paratroopers coming down: the crews swing the beam up and hold a canopy in it.
      if (L.coolT <= 0 && L.on > 0.6 && g.paras && Math.random() < dt * 0.6) {
        const up = g.paras.inAir().filter((e) => e.pos.distanceTo(L.lamp) < 200);
        if (up.length) { L.lock = up[(Math.random() * up.length) | 0]; L.lockT = 4 + Math.random() * 4; }
      }
      // Catch someone: a man standing in the pool of light gets held.
      if (!L.lock && L.coolT <= 0 && L.on > 0.6) {
        for (const e of g.enemies) {
          if (!e.alive || e.vehicle || e.isMedic) continue;
          if (Math.hypot(e.pos.x - L.aim.x, e.pos.z - L.aim.z) < 4 + L.aim.distanceTo(L.lamp) * Math.tan(ANGLE)) {
            L.lock = e; L.lockT = 3 + Math.random() * 4; break;
          }
        }
      }
    }
    // The crew traverse it by hand: smooth, with a limited speed.
    _v2.copy(L.want).sub(L.aim);
    const dist = _v2.length(), max = (L.lock ? 30 : 9) * dt;
    if (dist > max) _v2.multiplyScalar(max / dist);
    L.aim.add(_v2);
  }
}
