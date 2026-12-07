// The last look at the battle. When our position is overrun the view leaves the gun: it pulls up
// and back from the nest, high over the trench, and then the camera wanders the field in slow
// motion: down at a running man's eye level as the enemy pour over our wire toward the silent
// guns, along the trench past the fallen, round a burning wreck or house, and high over the whole
// field, smoke drifting across the craters. It loops until you try again or go back to the menu.
// It moves the game's own camera (so the sky, rain and lights still follow it) out of the gun rig
// into the world, and puts it back when the next battle starts.
import * as THREE from 'three';
import { heightAt } from './terrain.js';

const SHOT = 6.5;          // seconds of each shot (real time)
const _v = new THREE.Vector3(), _t = new THREE.Vector3(), _m = new THREE.Matrix4();
const ease = (u) => u * u * (3 - 2 * u);

export class DeathCam {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.fade = 0;           // dip to black between shots (0..1), read by the HUD
    this.pos = new THREE.Vector3(); this.look = new THREE.Vector3();
    this.from = new THREE.Vector3(); this.fromLook = new THREE.Vector3();
  }

  /** Time runs slow at first, then picks up a little so the scene still moves. */
  get timeScale() { return this.active ? THREE.MathUtils.lerp(0.25, 0.55, Math.min(1, this.total / 6)) : 0.35; }

  start() {
    const g = this.game, cam = g.camera;
    if (this.active) return;
    this.active = true; this.total = 0; this.n = 0; this.fade = 0;
    // Out of the gun rig, keeping exactly where it is so the first shot starts from the gun.
    cam.updateMatrixWorld(true);
    cam.getWorldPosition(this.from);
    cam.getWorldDirection(_v);
    this.fromLook.copy(this.from).addScaledVector(_v, 25);
    this.parent = cam.parent;
    g.scene.attach(cam);
    this.shot = this.plan('pullout');
  }

  stop() {
    if (!this.active) return;
    const g = this.game, cam = g.camera;
    this.active = false; this.fade = 0;
    (this.parent || g.pitchObj).add(cam);
    cam.position.copy(g.camBase); cam.quaternion.identity(); cam.rotation.set(0, 0, 0);
    cam.fov = g.baseFov; cam.updateProjectionMatrix();
  }

  /** The next shot in the cycle; one that has nothing to show is skipped. */
  next() {
    const order = ['soldier', 'trench', 'wreck', 'bird'];
    for (let i = 0; i < order.length; i++) {
      const s = this.plan(order[this.n++ % order.length]);
      if (s) return s;
    }
    return this.plan('bird');
  }

  plan(kind) {
    const g = this.game, st = g.station, sts = g.stations;
    const nest = _t.copy(st.pos);
    const s = { kind, t: 0, len: SHOT, a: Math.random() * Math.PI * 2, dir: Math.random() < 0.5 ? -1 : 1 };
    if (kind === 'pullout') {
      // From the gun, up and back over the nest, looking down on it.
      s.len = 7;
      s.p0 = this.from.clone(); s.l0 = this.fromLook.clone();
      s.p1 = new THREE.Vector3(nest.x + Math.sin(st.facing) * 16, nest.y + 17, nest.z + Math.cos(st.facing) * 16);
      s.l1 = new THREE.Vector3(nest.x - Math.sin(st.facing) * 22, nest.y, nest.z - Math.cos(st.facing) * 22);
      s.fov = 60;
    } else if (kind === 'soldier') {
      // Through an attacker's eyes: one of the nearest of them, running on toward our guns.
      const men = g.enemies.filter((e) => e.alive && !e.vehicle && e.state !== 'ride' && e.pos.z < st.pos.z - 4);
      if (!men.length) return null;
      men.sort((a, b) => b.pos.z - a.pos.z);
      s.man = men[Math.min(men.length - 1, (Math.random() * Math.min(4, men.length)) | 0)];
      s.goal = (sts.find((q) => q.overrun) || st).pos.clone();
      s.fov = 66;
    } else if (kind === 'trench') {
      // A low, slow track along our line, past the nests and the fallen.
      const xs = sts.map((q) => q.pos.x), z = Math.max(...sts.map((q) => q.pos.z));
      const x0 = Math.min(...xs) - 14, x1 = Math.max(...xs) + 14;
      s.x0 = s.dir > 0 ? x0 : x1; s.x1 = s.dir > 0 ? x1 : x0; s.z = z - 7;
      s.fov = 58;
    } else if (kind === 'wreck') {
      // Round something burning: a wreck, a burning vehicle or house, else an overrun nest.
      const pp = g.playerPos, cands = [];
      for (const v of g.vehicles) {
        const p = v.wreck ? v.group.position : v.alive && v.burning ? v.pos : null;
        if (p && p.distanceTo(pp) < 170) cands.push({ p, r: 13, h: 5 });
      }
      for (const h of g.houseFires ? g.houseFires.burning : []) if (Math.hypot(h.x - pp.x, h.z - pp.z) < 200) cands.push({ p: new THREE.Vector3(h.x, h.y, h.z), r: 22, h: 10 });
      for (const q of sts) if (q.overrun) cands.push({ p: q.pos, r: 9, h: 4 });
      if (!cands.length) return null;
      const c = cands[(Math.random() * cands.length) | 0];
      s.c = c.p.clone(); s.r = c.r; s.h = c.h;
      s.fov = 55;
    } else {
      // High over the field: our line at the bottom of the frame, the ground they crossed beyond.
      const cx = sts.reduce((a, q) => a + q.pos.x, 0) / sts.length, cz = Math.max(...sts.map((q) => q.pos.z));
      s.c = new THREE.Vector3(cx, heightAt(cx, cz - 30), cz - 30);
      s.len = 8; s.fov = 52;
    }
    return s;
  }

  update(dt) {
    if (!this.active) return;
    const g = this.game, cam = g.camera;
    this.total += dt;
    let s = this.shot;
    s.t += dt;
    if (s.t >= s.len || (s.kind === 'soldier' && !s.man.alive && s.t > 1.5)) { s = this.shot = this.next(); }
    const u = Math.min(1, s.t / s.len);
    // A quick dip to black at each cut (not into the first shot: that leaves the gun directly).
    this.fade = s.kind === 'pullout' ? 0 : Math.max(0, 1 - s.t / 0.45, (s.t - (s.len - 0.35)) / 0.35);
    const p = this.pos, l = this.look;
    if (s.kind === 'pullout') {
      const k = ease(u);
      p.lerpVectors(s.p0, s.p1, k); p.y += Math.sin(k * Math.PI) * 4;
      l.lerpVectors(s.l0, s.l1, ease(Math.min(1, u * 1.4)));
    } else if (s.kind === 'soldier') {
      const e = s.man, run = Math.sin(g.time * 9);
      _v.copy(s.goal).sub(e.pos).setY(0).normalize();
      // Over his shoulder, swaying with his stride: his back and rifle, and our guns ahead.
      const side = s.dir * 0.55;
      p.set(e.pos.x - _v.x * 1.5 - _v.z * side + _v.z * run * 0.05, e.pos.y + (e.prone ? 0.8 : 1.78) + Math.abs(run) * 0.06, e.pos.z - _v.z * 1.5 + _v.x * side);
      l.copy(s.goal); l.y += 0.6 + run * 0.15;
    } else if (s.kind === 'trench') {
      const x = THREE.MathUtils.lerp(s.x0, s.x1, ease(u));
      p.set(x, 0, s.z); p.y = heightAt(x, s.z) + 2.4;
      l.set(x + s.dir * 6, 0, s.z + 8); l.y = heightAt(l.x, l.z) + 0.6;
    } else if (s.kind === 'wreck') {
      const a = s.a + s.dir * u * 1.1;
      p.set(s.c.x + Math.sin(a) * s.r, 0, s.c.z + Math.cos(a) * s.r); p.y = s.c.y + s.h;
      l.copy(s.c); l.y += 1.5;
    } else {
      const a = s.a * 0.25 - 0.12 + s.dir * u * 0.35;
      p.set(s.c.x + Math.sin(a) * 40, s.c.y + 52 - u * 6, s.c.z + 55 + Math.cos(a) * 12);
      l.copy(s.c);
    }
    // Never inside the ground.
    p.y = Math.max(p.y, heightAt(p.x, p.z) + 0.5);
    cam.position.copy(p);
    _m.lookAt(p, l, cam.up);
    cam.quaternion.setFromRotationMatrix(_m);
    const fov = s.fov || 60;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    this.focus = p.distanceTo(l);
  }
}
