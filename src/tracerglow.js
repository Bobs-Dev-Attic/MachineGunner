// Tracers glowing in the dark. Each round in flight gets a soft streak along its path (turned to
// face the camera about its own axis) and a round glow at the burning head. By day the glow is
// faint; at night the tracers stand out as bright lines of light, ours orange-red and the
// enemy's green. Additive and drawn after the fog, so the distance doesn't swallow them.
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FS = `
  uniform vec3 uCol; uniform float uGlow; varying vec2 vUv;
  void main() {
    float x = (vUv.x - 0.5) * 2.0, y = vUv.y;          // y: 0 at the tail, 1 at the head
    float core = exp(-x * x * 70.0), halo = exp(-x * x * 5.0);
    float ends = smoothstep(0.0, 0.35, y) * smoothstep(1.0, 0.9, y);
    vec3 c = uCol * halo * 0.7 + vec3(1.0, 0.93, 0.78) * core;
    float a = (halo * 0.7 + core * 1.3) * ends * mix(0.3, 1.0, y) * uGlow;
    gl_FragColor = vec4(c * a, 1.0);
    #include <colorspace_fragment>
  }`;

/** A soft round spot (white centre, coloured rim) for the head of a tracer. */
function spotTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.75)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const _d = new THREE.Vector3(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3(), _h = new THREE.Vector3(), _cam = new THREE.Vector3();

export class TracerGlow {
  constructor(scene) {
    this.scene = scene;
    const spot = spotTexture();
    const kind = (col) => {
      const streak = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide, uniforms: { uCol: { value: new THREE.Color(col) }, uGlow: { value: 0 } } });
      const head = new THREE.SpriteMaterial({ map: spot, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      return { streak, head };
    };
    this.ours = kind(0xff5a1a); this.theirs = kind(0x7dff5a);
    this.plane = new THREE.PlaneGeometry(1, 1);
    this.glow = 0;
  }

  /** Give a tracer from the pool its glow (once, when the pool is built). */
  attach(t, enemy) {
    const k = enemy ? this.theirs : this.ours;
    t.streak = new THREE.Mesh(this.plane, k.streak); t.streak.matrixAutoUpdate = false; t.streak.frustumCulled = false;
    t.head = new THREE.Sprite(k.head);
    t.streak.visible = t.head.visible = false;
    t.streak.renderOrder = t.head.renderOrder = 5;
    this.scene.add(t.streak, t.head);
  }

  /** How strongly tracers glow: 0..1 from the darkness. */
  setDark(nk) {
    this.glow = 0.12 + nk * 0.88;
    for (const k of [this.ours, this.theirs]) { k.streak.uniforms.uGlow.value = this.glow; k.head.opacity = Math.min(1, this.glow * 1.1); }
  }

  /** Place a tracer's glow along its path: `pos` is the centre of the core, `half` its half length. */
  place(t, camera, half) {
    const on = t.active && this.glow > 0.05;
    t.streak.visible = t.head.visible = on;
    if (!on) return;
    _d.subVectors(t.to, t.from).normalize();
    _h.copy(t.mesh.position).addScaledVector(_d, half);              // the burning head
    // The eye keeps a streak of light behind a bright tracer: longer at night.
    const L = Math.min(t.t + half * 2, 3 + this.glow * 7);
    camera.getWorldPosition(_cam);
    _v.subVectors(_h, _cam);
    _s.crossVectors(_d, _v);
    if (_s.lengthSq() < 1e-6) _s.set(1, 0, 0); else _s.normalize();
    _n.crossVectors(_s, _d);
    // About the same width on screen near or far: thin as it flashes past, still readable far out.
    const w = THREE.MathUtils.clamp(_v.length() * 0.007, 0.04, 0.7);
    t.streak.matrix.makeBasis(_s.multiplyScalar(w), _d.clone().multiplyScalar(L), _n).setPosition(_v.copy(_h).addScaledVector(_d, -L / 2));
    t.head.position.copy(_h);
    const hs = THREE.MathUtils.clamp(_cam.distanceTo(_h) * 0.022, 0.08, 2.4);
    t.head.scale.set(hs, hs, 1);
  }
}
