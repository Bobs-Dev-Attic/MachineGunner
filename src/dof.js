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
  varying vec2 vUv;
  void main() {
    float d = texture2D(depth, vUv).x;
    float dist = -perspectiveDepthToViewZ(d, near, far);
    // Sharp up to the focus distance, then softening over \`range\` metres (the sky is far).
    float k = d >= 1.0 ? 1.0 : smoothstep(focus, focus + range, dist);
    vec4 s = texture2D(sharp, vUv), b = texture2D(blurred, vUv);
    gl_FragColor = vec4(mix(s.rgb, b.rgb, k * amount), 1.0);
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
        near: { value: 0.1 }, far: { value: 300 }, focus: { value: 70 }, range: { value: 140 }, amount: { value: 0.9 } },
    });
    this.w = 0; this.h = 0;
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

  render(scene, camera) {
    const r = this.renderer;
    if (!this.enabled || this.amount <= 0.01) { r.setRenderTarget(null); r.render(scene, camera); return; }
    const size = r.getDrawingBufferSize(_v2);
    this.setSize(size.x, size.y);
    r.setRenderTarget(this.rt); r.render(scene, camera);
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
const _v2 = new THREE.Vector2();
