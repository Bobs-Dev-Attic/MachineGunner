// Depth of field: the near battlefield stays sharp and the far distance goes soft.
// The scene is drawn into a texture with its depth; a half-size copy is blurred (two Gaussian
// passes); the final pass mixes sharp and blurred by each pixel's distance. Looking through
// the sights pushes the focus out, so far targets come back into focus.
import * as THREE from 'three';

const QUAD_VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const BLUR_FS = `
  uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv;
  void main() {
    // 9-tap Gaussian along one axis.
    vec4 c = texture2D(tex, vUv) * 0.2270270270;
    vec2 o1 = dir * 1.3846153846, o2 = dir * 3.2307692308;
    c += (texture2D(tex, vUv + o1) + texture2D(tex, vUv - o1)) * 0.3162162162;
    c += (texture2D(tex, vUv + o2) + texture2D(tex, vUv - o2)) * 0.0702702703;
    gl_FragColor = c;
  }`;

const COMPOSITE_FS = `
  #include <packing>
  uniform sampler2D sharp; uniform sampler2D blurred; uniform sampler2D depth;
  uniform float near; uniform float far; uniform float focus; uniform float range; uniform float amount;
  uniform mat4 invViewProj; uniform mat4 prevViewProj; uniform float motion;
  uniform mat4 shimBox; uniform float shimmer; uniform float time;
  varying vec2 vUv;
  float hsh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hsh(i), hsh(i + vec2(1, 0)), f.x), mix(hsh(i + vec2(0, 1)), hsh(i + vec2(1, 1)), f.x), f.y);
  }
  vec3 unproj(vec2 uv, float z) { vec4 w = invViewProj * vec4(uv * 2.0 - 1.0, z, 1.0); return w.xyz / w.w; }
  // Heat shimmer: the air rising off a hot barrel, a box of it standing on the barrel. Where a
  // pixel's view ray passes through the box (in front of whatever it lands on), the picture
  // behind wobbles, more where the air is thicker and closer to the metal.
  vec2 shimmerOffset(vec2 uv, float sceneDepth) {
    vec3 p0 = unproj(uv, -1.0), dir = normalize(unproj(uv, 1.0) - p0);
    vec3 o = (shimBox * vec4(p0, 1.0)).xyz, d = (shimBox * vec4(dir, 0.0)).xyz;
    vec3 inv = 1.0 / (d + sign(d) * 1e-6 + vec3(equal(d, vec3(0.0))) * 1e-6);
    vec3 t0 = (-1.0 - o) * inv, t1 = (1.0 - o) * inv;
    vec3 tn = min(t0, t1), tf = max(t0, t1);
    float tin = max(max(tn.x, tn.y), max(tn.z, 0.0)), tout = min(min(tf.x, tf.y), tf.z);
    // Only air in front of the surface seen behind it.
    vec3 sp = unproj(uv, sceneDepth * 2.0 - 1.0);
    tout = min(tout, length(sp - p0));
    if (tout <= tin) return vec2(0.0);
    vec3 mid = o + d * (0.5 * (tin + tout));
    float up = mid.y * 0.5 + 0.5;                       // 0 at the barrel, 1 at the top of the column
    float k = clamp((tout - tin) / 0.12, 0.0, 1.0) * smoothstep(0.0, 0.12, up) * pow(1.0 - up, 1.4);
    // Ripples that rise; finer and fainter the further away the barrel is.
    float sc = 1.0 / max(0.6, tin);
    vec2 q = uv * vec2(55.0, 32.0) / max(0.4, sc * 0.6) + vec2(0.0, -time * 4.0);
    vec2 n = vec2(vnoise(q) - 0.5, vnoise(q + 17.3 + time * 0.7) - 0.5);
    return n * k * shimmer * 0.012 * min(1.5, sc);
  }
  float distAt(vec2 uv, out float d) { d = texture2D(depth, uv).x; return -perspectiveDepthToViewZ(d, near, far); }
  vec3 colAt(vec2 uv) {
    float d; float dist = distAt(uv, d);
    // Sharp up to the focus distance, then softening over \`range\` metres (the sky is far).
    float k = d >= 1.0 ? 1.0 : smoothstep(focus, focus + range, dist);
    return mix(texture2D(sharp, uv).rgb, texture2D(blurred, uv).rgb, k * amount);
  }
  void main() {
    float d; float dist = distAt(vUv, d);
    vec2 uv0 = vUv;
    if (shimmer > 0.001) uv0 = clamp(vUv + shimmerOffset(vUv, d), 0.001, 0.999);
    vec3 c = colAt(uv0);
    // Motion blur from turning: where this point was on screen last frame, then smear along
    // the path. The gun in your hands (within a couple of metres) turns with you and stays crisp.
    if (motion > 0.001 && dist > 2.5) {
      vec4 w = invViewProj * vec4(vUv * 2.0 - 1.0, min(d, 0.99999) * 2.0 - 1.0, 1.0); w /= w.w;
      vec4 p = prevViewProj * w;
      vec2 vel = (vUv - (p.xy / p.w * 0.5 + 0.5)) * motion;
      float l = length(vel);
      if (l > 0.07) vel *= 0.07 / l;
      if (l > 0.0012) {
        vec3 acc = c; float n = 1.0;
        // A per-pixel jitter turns the sample steps into fine grain instead of banding.
        float jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        for (int i = 0; i < 10; i++) {
          vec2 uv = vUv + vel * ((float(i) + jit) / 10.0 - 0.5);
          float dd; if (distAt(uv, dd) < 2.5) continue;   // don't smear the gun into the view
          acc += colAt(clamp(uv, 0.001, 0.999)); n += 1.0;
        }
        c = acc / n;
      }
    }
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

export class DepthOfField {
  constructor(renderer) {
    this.renderer = renderer;
    this.enabled = true;
    // Where focus falls off (metres) and how strongly: set each frame by the game.
    this.focus = 70; this.range = 140; this.amount = 0.9;
    const msaa = renderer.capabilities.isWebGL2 && renderer.getContext().getContextAttributes().antialias ? 4 : 0;
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: msaa, depthTexture: new THREE.DepthTexture(1, 1) });
    this.rt.depthTexture.type = THREE.UnsignedIntType;
    const half = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.a = half(); this.b = half();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.copy = new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: 'uniform sampler2D tex; varying vec2 vUv; void main() { gl_FragColor = texture2D(tex, vUv); }', uniforms: { tex: { value: null } }, depthTest: false, depthWrite: false });
    this.blur = new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: BLUR_FS, uniforms: { tex: { value: null }, dir: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
    this.comp = new THREE.ShaderMaterial({
      vertexShader: QUAD_VS, fragmentShader: COMPOSITE_FS, depthTest: false, depthWrite: false,
      uniforms: { sharp: { value: this.rt.texture }, blurred: { value: this.a.texture }, depth: { value: this.rt.depthTexture },
        near: { value: 0.1 }, far: { value: 300 }, focus: { value: 70 }, range: { value: 140 }, amount: { value: 0.9 },
        invViewProj: { value: new THREE.Matrix4() }, prevViewProj: { value: new THREE.Matrix4() }, motion: { value: 0 },
        shimBox: { value: new THREE.Matrix4() }, shimmer: { value: 0 }, time: { value: 0 } },
    });
    this.w = 0; this.h = 0;
    // Motion blur when the view swings round fast.
    this.motionEnabled = true; this.motion = 0;
    this.prevVP = new THREE.Matrix4(); this.prevQ = null; this.lastT = 0;
    // Heat shimmer over the gun barrel: strength (0..1) and the box of hot air (set by the game).
    this.shimmerEnabled = true; this.shimmer = 0; this.shimBox = new THREE.Matrix4();
  }

  setSize(w, h) {
    // Sizes in device pixels.
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.rt.setSize(w, h);
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
    this.a.setSize(hw, hh); this.b.setSize(hw, hh);
  }

  pass(mat, target) { this.quad.material = mat; this.renderer.setRenderTarget(target); this.renderer.render(this.scene, this.cam); }

  /** How fast the camera is turning, as a 0..1 blur strength (and keep last frame's matrices). */
  trackMotion(camera) {
    const now = performance.now(), dt = Math.min(0.1, Math.max(0.004, (now - this.lastT) / 1000));
    this.lastT = now;
    camera.updateMatrixWorld();
    _vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const q = camera.getWorldQuaternion(_q);
    const ang = this.prevQ ? 2 * Math.acos(Math.min(1, Math.abs(q.dot(this.prevQ)))) : 0;
    // Fast swings blur; slow aiming doesn't. A jump (switching guns, a new game) is a cut, not a swing.
    let m = this.motionEnabled ? THREE.MathUtils.smoothstep(ang / dt, 1.0, 3.5) : 0;
    if (ang > 0.5) m = 0;
    // A little smoothing so the blur eases in and out rather than flickering.
    this.motion += (m - this.motion) * Math.min(1, dt * 20);
    const u = this.comp.uniforms;
    u.near.value = camera.near; u.far.value = camera.far;
    u.prevViewProj.value.copy(this.prevVP);
    u.invViewProj.value.copy(_vp).invert();
    u.motion.value = this.motion * 0.55;   // shutter open about half the frame
    this.prevVP.copy(_vp);
    (this.prevQ || (this.prevQ = new THREE.Quaternion())).copy(q);
  }

  render(scene, camera) {
    const r = this.renderer;
    this.trackMotion(camera);
    const dof = this.enabled && this.amount > 0.01, blur = this.motion > 0.02;
    const shim = this.shimmerEnabled && this.shimmer > 0.01;
    const cu = this.comp.uniforms;
    cu.shimmer.value = shim ? this.shimmer : 0;
    cu.time.value = performance.now() / 1000;
    if (shim) cu.shimBox.value.copy(this.shimBox).invert();
    if (!dof && !blur && !shim) { r.setRenderTarget(null); r.render(scene, camera); return; }
    const size = r.getDrawingBufferSize(_v2);
    this.setSize(size.x, size.y);
    r.setRenderTarget(this.rt); r.render(scene, camera);
    if (!dof) { this.comp.uniforms.amount.value = 0; this.pass(this.comp, null); return; }
    // Half size, then blur across and down (twice: a softer, wider blur for the far field).
    this.copy.uniforms.tex.value = this.rt.texture; this.pass(this.copy, this.a);
    const px = 1 / this.a.width, py = 1 / this.a.height;
    for (let i = 0; i < 2; i++) {
      const s = 1 + i;
      this.blur.uniforms.tex.value = this.a.texture; this.blur.uniforms.dir.value.set(px * s, 0); this.pass(this.blur, this.b);
      this.blur.uniforms.tex.value = this.b.texture; this.blur.uniforms.dir.value.set(0, py * s); this.pass(this.blur, this.a);
    }
    const u = this.comp.uniforms;
    u.near.value = camera.near; u.far.value = camera.far;
    u.focus.value = this.focus; u.range.value = this.range; u.amount.value = this.amount;
    this.pass(this.comp, null);
  }
}
const _v2 = new THREE.Vector2(), _vp = new THREE.Matrix4(), _q = new THREE.Quaternion();
