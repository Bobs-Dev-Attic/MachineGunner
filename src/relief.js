import * as THREE from 'three';
import { heightAt, waterLevel } from './terrain.js';
import { buildSoldier, animateSoldier, Ragdoll, rollLook } from './soldier.js';
import { crewLabel, TRAITS } from './stations.js';
import { rollBody } from './personality.js';

// Friendly reinforcements: when a nest falls silent a replacement gunner is sent up from the
// rear. He runs forward across our own ground (zig-zagging, ducking when shells land close)
// and takes over the gun when he gets there. Enemy riflemen take shots at him in the open, and
// shells and mortar bombs can kill him on the way; then another is sent.

const START_Z = 17;

export class ReliefRunner {
  constructor(game, station, fast = false) {
    this.game = game; this.st = station; this.alive = true; this.done = false;
    const x = THREE.MathUtils.clamp(station.pos.x + (Math.random() - 0.5) * 24, -60, 60);
    this.pos = new THREE.Vector3(x, heightAt(x, START_Z), START_Z + Math.random() * 2.5);
    this.body = rollBody();
    this.body.look = rollLook({ ally: true, archetype: Math.random() < 0.4 ? 'recruit' : 'regular' }); // his face and kit go with him to the gun
    this.speed = ((fast ? 4.8 : 3.9) + Math.random() * 0.5) * (1 + (this.body.size - 1) * 0.35) * (1 - (this.body.build - 1) * 0.4); // loaded down with ammunition
    this.phase = Math.random() * 6; this.zig = 0; this.zigT = 0; this.duckT = 0;
    this.hp = 100; this.wounded = false;
    this.rig = buildSoldier({ ally: true, weapon: 'rifle', scale: this.body.size, build: this.body.build, look: this.body.look, lean: 0.25 + Math.random() * 0.2 });
    this.rig.root.position.copy(this.pos);
    game.scene.add(this.rig.root);
  }

  update(dt) {
    if (!this.alive) return;
    const g = this.game, st = this.st;
    // No longer needed: the crew came back or the nest is in enemy hands for now.
    if (st.crew.alive) { this.dispose(); return; }
    if (this.duckT > 0) {
      // Flat on his face while the shells fall, then up and on.
      this.duckT -= dt;
      animateSoldier(this.rig, 'prone', this.phase, Math.min(1, dt * 9));
      this.rig.root.position.set(this.pos.x, heightAt(this.pos.x, this.pos.z), this.pos.z);
      return;
    }
    // The last stretch is to the back of the nest.
    const tx = st.pos.x + Math.sin(st.facing) * 1.6, tz = st.pos.z + Math.cos(st.facing) * 1.6;
    const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.8) {
      if (st.overrun) { this.duckT = 1; return; } // wait for the line to be retaken
      this.arrive();
      return;
    }
    this.zigT -= dt;
    if (this.zigT <= 0) { this.zigT = 0.7 + Math.random() * 1.3; this.zig = (Math.random() - 0.5) * 0.7; }
    let hx = dx / d, hz = dz / d;
    if (d > 8) { hx += -hz * this.zig; hz += hx * this.zig; const l = Math.hypot(hx, hz); hx /= l; hz /= l; }
    let sp = this.speed * (d < 4 ? 0.6 : 1) * (1 - g.weather.mud * 0.3) * (this.wounded ? 0.6 : 1);
    if (waterLevel(this.pos.x, this.pos.z) > heightAt(this.pos.x, this.pos.z)) sp *= 0.45;
    this.pos.x += hx * sp * dt; this.pos.z += hz * sp * dt;
    this.pos.y = heightAt(this.pos.x, this.pos.z);
    this.phase += dt * sp * 2.4 / this.body.size;
    const root = this.rig.root;
    root.position.copy(this.pos);
    root.rotation.y = Math.atan2(hx, hz);
    animateSoldier(this.rig, 'run', this.phase, Math.min(1, dt * 12));
  }

  arrive() {
    const g = this.game, st = this.st;
    st.newCrew(Math.random() * 0.25, this.body); // the man who ran up is the one at the gun
    if (st.isPlayer) st.setPlayer(true);
    st.ammo = st.isPlayer ? st.ammo : 250; st.heat = 0; st.overheated = false; st.reloading = 0;
    g.notify(`Replacement ${crewLabel(st.crew)} (${TRAITS[st.crew.trait]}) reached ${st.name.toLowerCase()}`, 'good');
    this.dispose();
  }

  /** Caught by a blast on the way up. */
  blast(center, power) {
    if (!this.alive) return;
    const v = new THREE.Vector3(this.pos.x - center.x, 0, this.pos.z - center.z).normalize().multiplyScalar(power * 0.6);
    v.y = power * 0.5;
    this.die(v, 'was killed on the way up');
  }

  /** Hit by a rifle or SMG round fired from `from`. */
  shot(from) {
    if (!this.alive) return;
    const g = this.game;
    const dir = new THREE.Vector3(this.pos.x - from.x, 0, this.pos.z - from.z).normalize();
    g.particles.blood(new THREE.Vector3(this.pos.x, this.pos.y + 1.1, this.pos.z), dir);
    const pd = this.pos.distanceTo(g.playerPos);
    if (pd < 60 && !g.audio.yell(Math.max(0.2, 1 - pd / 60), g.panOf(this.pos), 0.95, pd)) g.audio.pain(Math.max(0.2, 1 - pd / 60), g.panOf(this.pos), 0.95);
    this.hp -= 40 + Math.random() * 35;
    if (this.hp <= 0) { this.die(dir.multiplyScalar(3).setY(1), 'was shot on the way up'); return; }
    // Wounded: down for a moment, then on at a limp.
    this.wounded = true;
    this.duckT = Math.max(this.duckT, 0.9 + Math.random() * 0.8);
  }

  /** A round cracks past or kicks up dirt beside him: sometimes he dives for cover. */
  nearMiss() {
    if (!this.alive) return;
    const g = this.game;
    g.particles.dirt(new THREE.Vector3(this.pos.x + (Math.random() - 0.5) * 2, this.pos.y + 0.05, this.pos.z + (Math.random() - 0.5) * 2));
    if (this.duckT <= 0 && Math.random() < 0.3) this.duckT = 0.5 + Math.random() * 0.8;
  }

  die(vel, how) {
    const g = this.game;
    this.alive = false; this.done = true;
    g.ragdolls.push(new Ragdoll(this.rig, g.world, g.scene, g.bodyMat, vel));
    this.rig.root.removeFromParent();
    g.notify(`Replacement for ${this.st.name.toLowerCase()} ${how}`, 'bad');
    this.st.reliefT = 6; // another is sent shortly
  }

  /** Shells close by: hit the dirt. */
  shaken() { if (this.alive && this.duckT <= 0) this.duckT = 0.8 + Math.random() * 1.2; }

  dispose() {
    this.alive = false; this.done = true;
    this.rig.root.removeFromParent();
  }
}
