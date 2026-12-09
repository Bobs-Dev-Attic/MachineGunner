// Paratroopers. On night battles, from the third wave, transports come over low in the dark and
// drop sticks of paratroopers behind our line. You hear the drone of their engines first; then
// the canopies blossom pale overhead and the men drift down, steering for open ground between
// and behind the nests. They land, roll, shrug off their harness and come at the nests from the
// flanks and the rear, where the guns can barely swing. The riflemen in the line turn round to
// meet them, the searchlights sweep up to catch them in the air, and a flare shows them up.
// A man shot under his canopy falls; his empty chute sinks slowly after him.
import * as THREE from 'three';
import { heightAt, waterLevel } from './terrain.js';
import { animateSoldier } from './soldier.js';
import { disposeTree, keepShared } from './dispose.js';

const ALT = 85;            // height the transports fly at
const SPEED = 42;          // slowed right down for the drop (m/s)
const GAP = 0.24;          // between men leaving the door (s)
const STICK = 6;           // men per aircraft
const SINK = 6.5;          // under the canopy (m/s)
const FREEFALL = 1.1;      // before the canopy opens (s)
const _v = new THREE.Vector3();

export class Paradrops {
  constructor(game) {
    this.game = game;
    this.planes = []; this.chutes = [];
    this.t = Infinity; this.waves = 0;
    // Shared canopy parts: a shallow dome of canvas and its rigging lines.
    this.domeGeo = new THREE.SphereGeometry(3, 12, 4, 0, Math.PI * 2, 0, 1.1);
    this.domeMat = new THREE.MeshLambertMaterial({ color: 0x9a977c, side: THREE.DoubleSide });
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      pts.push(Math.cos(a) * 2.67, 5.96, Math.sin(a) * 2.67, 0, 0, 0);
    }
    this.lineGeo = new THREE.BufferGeometry();
    this.lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.lineMat = new THREE.LineBasicMaterial({ color: 0x3a3830, transparent: true, opacity: 0.8 });
    keepShared(this.domeGeo, this.domeMat, this.lineGeo, this.lineMat);
  }

  /** A new battle: nothing in the air. */
  reset() {
    for (const p of this.planes) this.dropPlane(p);
    for (const c of this.chutes) disposeTree(c.group);
    this.planes = []; this.chutes = [];
    this.t = Infinity;
  }

  /** A wave starts: at night, from the third wave, they may come over some time into it. */
  wave(w) {
    const g = this.game;
    this.t = Infinity;
    if (!g.weather.night || w < 3) return;
    if (Math.random() > (g.arcadeOn ? 0.95 : 0.7)) return;
    this.t = 16 + Math.random() * 24;
    // More aircraft as the war goes on: 1 at first, up to 3 (4 in Arcade), flying abreast.
    this.flight = Math.min(g.arcadeOn ? 4 : 3, 1 + Math.floor((w - 3) / 3) + (g.arcadeOn ? 1 : 0));
  }

  /** A flight of transports coming in from the enemy side, one lane apart. */
  launch() {
    const g = this.game;
    const x0 = (Math.random() - 0.5) * 60;
    for (let i = 0; i < this.flight; i++) {
      const x = x0 + (i - (this.flight - 1) / 2) * 26 + (Math.random() - 0.5) * 6;
      const group = this.buildPlane();
      const pos = new THREE.Vector3(x, ALT + (Math.random() - 0.5) * 8, -520 - i * 35);
      group.position.copy(pos);
      g.scene.add(group);
      this.planes.push({ group, pos, n: STICK + (g.wave >= 6 ? 2 : 0), dropT: 0, engine: g.audio.engine('plane'), warned: false });
    }
    this.warned = false;
    g.radio.say('para-drone', 'HQ', 'Aircraft coming over low: listen out', 'warn', 0, 6);
  }

  buildPlane() {
    const G = new THREE.Group();
    const skin = new THREE.MeshLambertMaterial({ color: 0x2b3029, flatShading: true });
    const dark = new THREE.MeshLambertMaterial({ color: 0x161814, flatShading: true });
    const fus = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.0, 19, 8), skin); fus.rotation.x = Math.PI / 2; G.add(fus);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.25, 3, 8), skin); nose.rotation.x = Math.PI / 2; nose.position.z = 11; G.add(nose);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(29, 0.35, 3.4), skin); wing.position.set(0, 0.2, 2); G.add(wing);
    const tp = new THREE.Mesh(new THREE.BoxGeometry(9, 0.25, 2), skin); tp.position.set(0, 0.6, -8.5); G.add(tp);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.2, 2.4), skin); fin.position.set(0, 2.1, -8.6); G.add(fin);
    const glow = new THREE.SpriteMaterial({ color: 0xff8a3a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    for (const s of [-1, 1]) {
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.65, 3.4, 8), dark); eng.rotation.x = Math.PI / 2; eng.position.set(s * 5.2, 0, 3.4); G.add(eng);
      // Exhaust glow: about all you see of them in the dark.
      const ex = new THREE.Sprite(glow); ex.scale.setScalar(1.1); ex.position.set(s * 5.2, -0.2, 1.4); G.add(ex);
    }
    return G;
  }

  dropPlane(p) {
    p.engine.stop();
    disposeTree(p.group);
  }

  update(dt) {
    const g = this.game;
    if (!g.over && !g.inBreak && (this.t -= dt) <= 0) { this.t = Infinity; this.launch(); }
    for (const p of this.planes) {
      p.pos.z += SPEED * dt;
      p.group.position.copy(p.pos);
      p.group.rotation.z = Math.sin(g.time * 0.7 + p.pos.x) * 0.03;
      const d = p.pos.distanceTo(g.playerPos);
      p.engine.set(Math.pow(THREE.MathUtils.clamp(1 - d / 650, 0, 1), 1.5) * 1.1, g.panOf(p.pos), 0.62);
      // The stick goes out over our line.
      if (p.n > 0 && p.pos.z > -20 && p.pos.z < 60) {
        p.dropT -= dt;
        if (p.dropT <= 0) { p.dropT = GAP + Math.random() * 0.08; p.n--; this.jump(p.pos); }
      }
      if (p.pos.z > 520) { p.done = true; this.dropPlane(p); }
    }
    this.planes = this.planes.filter((p) => !p.done);
    this.updateChutes(dt);
  }

  /** A man out of the door. */
  jump(at) {
    const g = this.game;
    if (g.over) return;
    const e = g.spawnEnemy({ weapon: Math.random() < 0.55 ? 'smg' : 'rifle' });
    e.pos.set(at.x + (Math.random() - 0.5) * 1.5, at.y - 2, at.z - 4);
    e.rig.root.position.copy(e.pos);
    // Where he means to come down: open ground between and behind the nests, not in water.
    let lx = 0, lz = 0;
    for (let k = 0; k < 6; k++) {
      lx = THREE.MathUtils.clamp(at.x + (Math.random() - 0.5) * 50, -62, 62);
      lz = 9 + Math.random() * 30;
      if (waterLevel(lx, lz) < heightAt(lx, lz) - 0.1) break;
    }
    e.state = 'para';
    e.para = { phase: 'fall', t: 0, vy: -2, vx: 0, vz: SPEED * 0.55, lx, lz, chute: null, sway: Math.random() * 6 };
    e.paraSide = Math.random() < 0.5 ? -1 : 1;
    e.vel.set(0, 0, 0);
    const group = new THREE.Group();
    const dome = new THREE.Mesh(this.domeGeo, this.domeMat); dome.position.y = 4.6; dome.scale.y = 0.75;
    group.add(dome, new THREE.LineSegments(this.lineGeo, this.lineMat));
    group.visible = false;
    g.scene.add(group);
    const c = { group, dome, owner: e, state: 'packed', t: 0, vel: new THREE.Vector3() };
    this.chutes.push(c);
    e.para.chute = c;
    if (!this.warned) {
      this.warned = true;
      g.hud.banner('PARATROOPERS!', 2.4);
      g.radio.say('paras', 'HQ', 'Paratroopers! They\'re dropping behind our line', 'bad', 0, 9);
      if (!g.paraHint) { g.paraHint = true; g.notify('Paratroopers behind the line: swing the gun round or switch nests. The riflemen will turn on them', 'info'); }
    }
  }

  /** A man in the air: freefall, the canopy opening, steering down, the landing. */
  updateMan(e, dt) {
    const g = this.game, P = e.para;
    P.t += dt;
    const ground = heightAt(e.pos.x, e.pos.z);
    if (P.phase === 'fall') {
      P.vy -= 9.8 * dt;
      P.vz *= Math.pow(0.25, dt);
      if (P.t > FREEFALL) {
        P.phase = 'canopy'; P.t = 0;
        P.chute.state = 'open'; P.chute.group.visible = true;
      }
    } else if (P.phase === 'canopy') {
      // The opening shock, then a steady sink; he hauls on his risers to steer for his spot.
      P.vy += (-SINK - P.vy) * Math.min(1, dt * 2.5);
      const sx = P.lx - e.pos.x, sz = P.lz - e.pos.z, sd = Math.hypot(sx, sz) || 1;
      const steer = Math.min(3.2, sd);
      P.vx += ((sx / sd) * steer + g.wind.x * 0.8 - P.vx) * Math.min(1, dt * 0.8);
      P.vz += ((sz / sd) * steer + g.wind.z * 0.8 - P.vz) * Math.min(1, dt * 0.8);
    }
    e.pos.x += P.vx * dt; e.pos.z += P.vz * dt; e.pos.y += P.vy * dt;
    e.vel.set(P.vx, P.vy, P.vz);
    if (e.pos.y <= ground + 0.02) {
      // Down: a roll, off with the harness, and on.
      e.pos.y = ground;
      e.vel.set(0, 0, 0);
      P.chute.state = 'collapse'; P.chute.t = 0; P.chute.owner = null;
      e.para = null; e.landed = true;
      e.target = g.pickStation(e.pos);
      e.state = 'fall'; e.stateT = 0.4;
      e.rig.root.position.copy(e.pos); e.rig.root.rotation.z = 0;
      return;
    }
    // Hanging in the harness, legs drawn up, swinging a little.
    const sw = Math.sin(P.t * 1.6 + P.sway) * (P.phase === 'canopy' ? 0.12 : 0);
    e.rig.root.position.copy(e.pos);
    e.rig.root.rotation.y = Math.atan2(P.vx, P.vz);
    e.rig.root.rotation.z = sw;
    animateSoldier(e.rig, 'jump', 0.2, Math.min(1, dt * 6), 0, e.inj);
    const c = P.chute;
    if (c.state === 'open') {
      c.t += dt;
      const k = Math.min(1, c.t / 0.7);
      c.group.scale.set(0.15 + 0.85 * k, 1, 0.15 + 0.85 * k);
      c.group.position.set(e.pos.x, e.pos.y + 1.5, e.pos.z);
      c.group.rotation.set(0, e.rig.root.rotation.y, sw);
      c.vel.set(P.vx, P.vy, P.vz);
    }
  }

  updateChutes(dt) {
    const g = this.game;
    for (const c of this.chutes) {
      // The man under it was shot: the empty canopy sinks slowly, turning.
      if (c.state === 'open' && c.owner && !c.owner.alive) { c.state = 'empty'; c.owner = null; c.t = 0; }
      if (c.state === 'empty') {
        c.t += dt;
        c.vel.x += (g.wind.x - c.vel.x) * dt; c.vel.z += (g.wind.z - c.vel.z) * dt; c.vel.y += (-3 - c.vel.y) * dt * 2;
        c.group.position.addScaledVector(c.vel, dt);
        c.group.rotation.z += dt * 0.4; c.group.rotation.y += dt * 0.3;
        if (c.group.position.y < heightAt(c.group.position.x, c.group.position.z) + 1) { c.state = 'collapse'; c.t = 0; }
      } else if (c.state === 'collapse') {
        // Spilling its air and settling on the ground downwind.
        c.t += dt;
        const k = Math.min(1, c.t / 1.6), p = c.group.position;
        const gy = heightAt(p.x, p.z);
        p.y += (gy - 0.6 - p.y) * Math.min(1, dt * 3);
        p.x += g.wind.x * dt * 0.3; p.z += g.wind.z * dt * 0.3;
        c.group.rotation.z += (1.35 - c.group.rotation.z) * Math.min(1, dt * 2);
        c.dome.scale.y = 0.75 - 0.6 * k;
        if (c.t > 40) { c.done = true; disposeTree(c.group); }
      }
    }
    this.chutes = this.chutes.filter((c) => !c.done);
  }

  /** Men still in the air (for the searchlights). */
  inAir() { return this.game.enemies.filter((e) => e.alive && e.state === 'para' && e.para && e.para.phase === 'canopy'); }
}
