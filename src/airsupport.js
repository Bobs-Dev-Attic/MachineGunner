// Air support. Call it in (AIR, or C): the request goes over the radio, and some seconds
// later (it varies) a pair of our fighters comes in low from behind our
// line, dives over the trenches and strafes down the line the gunner is aiming along: two
// streams of rounds walking across the ground ahead of them, kicking up dirt, cutting down the
// men in their path and shooting up jeeps (bullets only spark off a tank). They pull up out over
// the enemy side, bank away and are gone. Only on the enemy's side of the wire: the run starts
// well out in front of our trenches. Strikes come one every second wave won, and the squadron
// turns another pair round every so many seconds (Options; most in hand: 3). Arcade's battery
// rule keeps them coming every 45 s.
import * as THREE from 'three';
import { heightAt } from './terrain.js';
import { disposeTree } from './dispose.js';

const SPEED = 78;          // m/s on the run
const RUN = 80;            // length of the strafed strip (m)
const MAX = 3;             // strikes in hand at most
const _v = new THREE.Vector3(), _d = new THREE.Vector3();

export class AirSupport {
  constructor(game) {
    this.game = game;
    this.planes = [];
    this.count = 0; this.coolT = 0;
  }

  reset() {
    for (const p of this.planes) this.drop(p);
    this.planes = []; this.sortie = null;
    this.count = this.game.cheat('infArty') ? 2 : 0;
    this.coolT = 0;
  }

  /** Seconds until another pair of fighters is ready (0: only those earned by winning waves). */
  get reloadTime() {
    if (this.game.cheat('infArty')) return 45;
    return this.game.opts.airReload ?? 120;
  }
  /** Seconds until the next strike is ready, or null if none is on the way. */
  get next() {
    const T = this.reloadTime;
    return T > 0 && this.count < MAX ? Math.max(0, T - this.coolT) : null;
  }

  /** A wave won: one more strike every second wave. */
  waveWon(w) {
    if (w >= 2 && w % 2 === 0 && this.count < MAX) {
      this.count++;
      this.game.notify(`Air support available: ${this.count} strike${this.count > 1 ? 's' : ''} (AIR)`, 'good');
    }
  }

  /** Call the fighters onto the strip the gun is aimed along. */
  call() {
    const g = this.game;
    if (this.count <= 0 || g.over) return false;
    if (this.sortie) { g.notify('Fighters already called: on their way', 'warn'); return false; }
    if (this.planes.length) { g.notify('Fighters already on their run', 'warn'); return false; }
    this.count--;
    const aim = g.aimPoint(new THREE.Vector3());
    // Run from near our side of the aim point out into the enemy's ground, along the line of fire.
    _d.set(aim.x - g.playerPos.x, 0, aim.z - g.playerPos.z);
    if (_d.lengthSq() < 1 || _d.z > -0.2) _d.set(0, 0, -1);
    _d.normalize();
    const start = aim.clone().setY(0).addScaledVector(_d, -RUN / 2);
    // Never onto our own line: the strip starts well out in front of the trenches.
    if (start.z > -22) start.z = -22;
    const end = start.clone().addScaledVector(_d, RUN);
    // The request goes up the line, and the fighters take a while to come: usually 8 to 18 s,
    // now and then much longer while they finish another job; quicker in arcade. They come in
    // on the strip as it was called, wherever the attack has moved since.
    const wait = g.cheat('infArty') ? 3 + Math.random() * 3
      : 8 + Math.random() * 10 + (Math.random() < 0.2 ? 6 + Math.random() * 8 : 0);
    // The strip is marked from now until the fighters come in, fading as they get near.
    const mark = g.markers.air(aim, start, end);
    this.sortie = { start, end, dir: _d.clone(), t: wait, ackT: 3.5, mark };
    g.markers.follow(mark, this.sortie);
    const [n, band] = g.radio.artySector(aim);
    const sector = ['one', 'two', 'three'][n - 1] + ' ' + band[0].toUpperCase() + band.slice(1);
    const N = g.radio.net();
    this.pilot = N.pilot[(Math.random() * N.pilot.length) | 0];
    this.hq = N.hq;
    g.radio.sayNow('Able One', `${N.hq}, Able One. Request air strike, sector ${sector}, over`, 'warn', 6);
    g.hud.banner('AIR STRIKE REQUESTED', 1.8);
    return true;
  }

  /** The fighters arrive: two of them dive onto the strip, and their leader calls it. */
  launch() {
    const g = this.game, { start, end, dir, mark } = this.sortie;
    // Faded out by now: take it down.
    g.markers.expire(mark, 0);
    this.sortie = null;
    const _d = dir;
    for (const s of [-1, 1]) {
      // Each fighter a little to one side and a little behind the other.
      const side = new THREE.Vector3(-_d.z, 0, _d.x).multiplyScalar(s * 4.5);
      this.planes.push(this.build(start.clone().add(side), end.clone().add(side), _d.clone(), s > 0 ? 0.6 : 0));
    }
    g.shock = Math.min(0.4, g.shock + 0.2); // fighters overhead rattle the whole attack
    g.hud.banner('AIR SUPPORT INBOUND', 1.8);
    g.radio.sayNow(this.pilot || 'Blue Leader', `Able One, ${this.pilot || 'Blue Leader'}. Rolling in from behind you, guns hot. Keep your heads down`, 'good', 7);
  }

  build(start, end, dir, delay) {
    const g = this.game;
    const G = new THREE.Group();
    G.rotation.order = 'YXZ';
    const skin = new THREE.MeshLambertMaterial({ color: 0x8d9488, flatShading: true });
    const dark = new THREE.MeshLambertMaterial({ color: 0x2a2c28, flatShading: true });
    const band = new THREE.MeshLambertMaterial({ color: 0xd8b23a, flatShading: true });
    const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.65, 8.5, 8), skin); fus.rotation.x = Math.PI / 2; G.add(fus);
    const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.68, 1.3, 10), band); cowl.rotation.x = Math.PI / 2; cowl.position.z = 4.2; G.add(cowl);
    const prop = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 0.06), dark); prop.position.z = 4.95; G.add(prop);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.2, 2.1), skin); wing.position.set(0, -0.25, 1.0); G.add(wing);
    const tp = new THREE.Mesh(new THREE.BoxGeometry(4, 0.15, 1.2), skin); tp.position.set(0, 0.15, -3.7); G.add(tp);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.6, 1.3), skin); fin.position.set(0, 0.85, -3.7); G.add(fin);
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), dark); canopy.scale.set(0.9, 0.8, 1.8); canopy.position.set(0, 0.55, 0.6); G.add(canopy);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffd27a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    flash.scale.setScalar(1.2); flash.visible = false; G.add(flash);
    g.scene.add(G);
    // Come in from behind our line, high, and dive onto the start of the strip.
    const gy = heightAt(start.x, start.z);
    const p = {
      group: G, prop, flash, start, end, dir, t: -delay, pos: new THREE.Vector3(), vel: new THREE.Vector3(),
      engine: g.audio.engine('plane'), fireAcc: 0, gunSnd: 0, gy,
    };
    // Path parameter s: distance along the run, with the strip from s=0 to s=RUN. The approach
    // starts 420 m back (behind us), the pull-out runs 260 m on.
    p.s0 = -420; p.s1 = RUN + 260;
    this.place(p, p.s0);
    return p;
  }

  /** Where the fighter is at distance `s` along its run, and its velocity. */
  place(p, s) {
    const base = p.start.clone().addScaledVector(p.dir, s);
    const gh = Math.max(p.gy, heightAt(base.x, base.z));
    // Height: high on the approach, diving to 22 m over the strip, then climbing away.
    let h;
    if (s < -260) h = 95;
    else if (s < 0) h = 22 + (95 - 22) * Math.pow(-s / 260, 1.6);
    else if (s < RUN) h = 22 - Math.sin((s / RUN) * Math.PI) * 4;
    else h = 22 + Math.pow((s - RUN) / 260, 1.4) * 120;
    p.pos.set(base.x, gh + h, base.z);
    return h;
  }

  drop(p) {
    p.engine.stop();
    disposeTree(p.group);
  }

  update(dt) {
    const g = this.game;
    // Arcade: the battery rule keeps the fighters coming too.
    // Otherwise the squadron turns another pair round every so many seconds (Options).
    const T = this.reloadTime;
    if (T > 0 && this.count < MAX && !g.over) {
      this.coolT += dt;
      if (this.coolT >= T) {
        this.coolT = 0; this.count++;
        if (!g.cheat('infArty')) {
          g.notify(this.count === 1 ? 'Air support ready: 1 strike (AIR)' : `Air support ready: ${this.count} strikes`, 'good');
          g.radio.say('air-ready', 'HQ', 'Fighters refuelled and rearmed, ready for another run', 'good', 20, 2);
        }
      }
    } else if (this.count >= MAX) this.coolT = 0;
    if (this.sortie) {
      const S = this.sortie;
      // Higher up answers the request.
      if (S.ackT != null && (S.ackT -= dt) <= 0) { S.ackT = null; g.radio.sayNow(this.hq, `Able One, ${this.hq}. Roger, fighters assigned. Stand by, out`, 'info', 5); }
      if ((S.t -= dt) <= 0 && !g.over) this.launch();
    }
    for (const p of this.planes) {
      p.t += dt;
      if (p.t < 0) continue;
      const s = p.s0 + p.t * SPEED;
      const prev = p.pos.clone();
      this.place(p, s);
      p.vel.copy(p.pos).sub(prev).divideScalar(Math.max(dt, 1e-3));
      // Nose along the flight path, banking off to one side on the climb-out.
      const G = p.group;
      G.position.copy(p.pos);
      G.rotation.y = Math.atan2(p.vel.x, p.vel.z);
      G.rotation.x = -Math.atan2(p.vel.y, Math.hypot(p.vel.x, p.vel.z));
      G.rotation.z = s > RUN + 40 ? Math.min(1.1, (s - RUN - 40) / 150) * (p.start.x > 0 ? 1 : -1) : 0;
      p.prop.rotation.z += dt * 60;
      const d = p.pos.distanceTo(g.playerPos);
      p.engine.set(Math.pow(THREE.MathUtils.clamp(1 - d / 500, 0, 1), 1.4) * 1.3, g.panOf(p.pos), 1.25);
      // Guns: from just before the strip to its end, the rounds walk along the ground ahead.
      const firing = s > -18 && s < RUN - 8;
      p.flash.visible = firing && Math.random() < 0.7;
      if (p.flash.visible) { p.flash.position.set((Math.random() < 0.5 ? -1 : 1) * 2.6, -0.3, 1.6); p.flash.scale.setScalar(0.8 + Math.random() * 0.8); }
      if (firing) {
        p.gunSnd -= dt;
        if (p.gunSnd <= 0) { p.gunSnd = 0.12; g.audio.planeGuns(d, g.panOf(p.pos)); }
        p.fireAcc += dt * 110;   // six heavy guns a fighter
        while (p.fireAcc >= 1) { p.fireAcc--; this.round(p, s); }
      }
      if (s > p.s1) { p.done = true; this.drop(p); }
    }
    this.planes = this.planes.filter((q) => !q.done);
  }

  /** One round from a wing gun into the ground some way ahead of the fighter. */
  round(p, s) {
    const g = this.game;
    const ahead = Math.min(RUN, Math.max(0, s + 16 + Math.random() * 10));
    const wing = Math.random() < 0.5 ? -1 : 1;
    const side = _v.set(-p.dir.z, 0, p.dir.x).multiplyScalar(wing * 2 + (Math.random() - 0.5) * 3);
    const hit = p.start.clone().addScaledVector(p.dir, ahead).add(side);
    hit.y = heightAt(hit.x, hit.z);
    if (Math.random() < 0.3) g.particles.dirt(hit, 0.7);
    if (Math.random() < 0.07) {
      const from = p.group.localToWorld(new THREE.Vector3(wing * 2.6, -0.3, 1.6));
      g.spawnTracer(from, hit.clone());
    }
    // Men in the path.
    for (const e of g.enemies) {
      if (!e.alive || e.state === 'para') continue;
      const dx = e.pos.x - hit.x, dz = e.pos.z - hit.z;
      if (dx * dx + dz * dz > 1.7) continue;
      if (Math.random() < (e.prone ? 0.4 : 0.7)) {
        g.particles.blood(new THREE.Vector3(e.pos.x, e.pos.y + 1, e.pos.z), p.dir);
        g.killEnemy(e, { part: 'torso', point: new THREE.Vector3(e.pos.x, e.pos.y + 1, e.pos.z), dir: _v.set(p.dir.x, -0.6, p.dir.z).normalize(), impulse: 40, cause: 'shot' });
        g.score += 60;
      } else e.suppress += 2;
    }
    for (const dog of g.dogs) {
      if (dog.alive && Math.hypot(dog.pos.x - hit.x, dog.pos.z - hit.z) < 1.2 && Math.random() < 0.6) { dog.blast(hit, 3); g.dogKilled(dog, null); }
    }
    // Vehicles: jeeps get shot up; armour only sparks.
    for (const v of g.vehicles) {
      if (!v.alive || !v.pos || Math.hypot(v.pos.x - hit.x, v.pos.z - hit.z) > (v.radius || 3)) continue;
      g.particles.spark(new THREE.Vector3(hit.x, hit.y + 1, hit.z));
      if (v.kind !== 'tank') { v.hp -= 6; if (v.hp <= 0 && v.destroy) v.destroy(true); }
    }
    g.suppressNear(new THREE.Vector3(hit.x, hit.y + 6, hit.z), _d.set(0, -1, 0), 8, 1.2, 5);
  }
}
