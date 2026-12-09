import * as THREE from 'three';

/**
 * Point lights, pooled. Every point light the game makes (muzzle flashes, blasts, fires, flares,
 * lightning) stays where it is and keeps being set as before, but it's hidden while the frame is
 * drawn: a fixed handful of real lights takes the place of the ones that matter most this frame
 * (the brightest, and the nearest to the camera). The shaders then light every surface with 4
 * point lights instead of 20 (most of them dark at any moment), and since the number never
 * changes they're never recompiled.
 */
const _p = new THREE.Vector3(), _cam = new THREE.Vector3();

export class LightPool {
  constructor(scene, size = 4) {
    this.scene = scene;
    this.real = [];
    for (let i = 0; i < size; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 1); l.userData.pooled = true; scene.add(l); this.real.push(l); }
    this.active = 1e9; // how many of them are used (Low quality: 2)
    this.virtual = [];
    this.saved = [];
  }
  /** Find the game's point lights (call after anything adds new ones). */
  collect() {
    this.virtual.length = 0;
    this.scene.traverse((o) => { if (o.isPointLight && !o.userData.pooled) this.virtual.push(o); });
  }
  /** Before drawing: hide the game's lights and copy the most important onto the real ones. */
  before(camera) {
    const v = this.virtual, cam = camera.getWorldPosition(_cam);
    const cand = (this.cand ||= []); cand.length = 0;
    for (let i = 0; i < v.length; i++) {
      const l = v[i];
      this.saved[i] = l.visible;
      if (l.visible && l.intensity > 0.01 && isShown(l)) {
        l.updateWorldMatrix(true, false);
        const d = cam.distanceTo(_p.setFromMatrixPosition(l.matrixWorld));
        cand.push({ l, x: _p.x, y: _p.y, z: _p.z, score: l.intensity * (l.distance || 100) / Math.max(4, d) });
      }
      l.visible = false;
    }
    cand.sort((a, b) => b.score - a.score);
    const n = Math.min(this.real.length, this.active);
    for (let i = 0; i < this.real.length; i++) {
      const r = this.real[i], c = i < n ? cand[i] : null;
      // Lights past the budget are switched off, not just dark: a dark light still costs every
      // pixel, an invisible one isn't in the shader at all. The budget only changes with the
      // options, so the one recompile that costs is then, not in a battle.
      r.visible = i < this.active;
      if (!c) { r.intensity = 0; continue; }
      r.position.set(c.x, c.y, c.z);
      r.color.copy(c.l.color); r.intensity = c.l.intensity; r.distance = c.l.distance; r.decay = c.l.decay;
    }
  }
  /** After drawing: the game's lights as it left them. */
  after() { const v = this.virtual; for (let i = 0; i < v.length; i++) v[i].visible = this.saved[i]; }
}

/** Visible all the way up (a light on a hidden model is off). */
function isShown(o) { for (let x = o.parent; x; x = x.parent) if (!x.visible) return false; return true; }
