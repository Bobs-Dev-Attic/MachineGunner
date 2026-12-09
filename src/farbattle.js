// The rest of the battle: the fight going on along the front either side of this one, heard
// and not seen. A recording loops quietly under everything, louder while an attack is on and
// fading to a mutter between waves; now and then a flare-up swells somewhere off to one side
// and dies away. Silent until the recording has loaded.
import { MAP } from './terrain.js';

const rnd = (a, b) => a + Math.random() * (b - a);

export class FarBattle {
  constructor(game) { this.game = game; this.bed = null; this.swellT = rnd(4, 10); this.yellT = rnd(6, 14); this.shotT = rnd(2, 6); this.fightT = rnd(20, 40); this.quiet = false; }

  update(dt) {
    const g = this.game, au = g.audio;
    if (!au.ctx) return;
    if (!this.bed) this.bed = au.battleBed();
    // The battle's over: only the murmur of the front far off (the whole mix is faded too).
    if (g.over) { if (!this.quiet) this.bed.set(0.8); return; }
    // At sea the rest of the battle is farther off; at night it slackens.
    const far = MAP.ship ? 0.55 : 1;
    const night = g.weather.cur.night > 0.5 ? 0.75 : 1;
    const level = (g.inBreak ? 0.4 : 1) * far * night;
    this.bed.set(level); this.quiet = false;
    if ((this.swellT -= dt) <= 0) {
      this.swellT = g.inBreak ? rnd(14, 30) : rnd(5, 14);
      const side = Math.random() < 0.5 ? -1 : 1;
      au.battleSwell(side * rnd(0.35, 0.9), level);
    }
    // Rifles cracking away somewhere off to the sides, and now and then a firefight flaring up:
    // more of it while an attack is on.
    if ((this.shotT -= dt) <= 0) {
      this.shotT = g.inBreak ? rnd(6, 16) : rnd(1.5, 5);
      au.distantShots(rnd(150, 450) / far, (Math.random() < 0.5 ? -1 : 1) * rnd(0.3, 0.95), 1 + ((Math.random() * (g.inBreak ? 2 : 4)) | 0));
    }
    if ((this.fightT -= dt) <= 0) {
      this.fightT = g.inBreak ? rnd(40, 80) : rnd(18, 40);
      au.firefight(rnd(250, 500) / far, (Math.random() < 0.5 ? -1 : 1) * rnd(0.4, 0.95));
    }
    // The crackle of the nearest fire, if anything is burning close enough to hear.
    if ((this.fireT = (this.fireT || 0) - dt) <= 0) {
      this.fireT = 0.4;
      let best = null, bd = 45;
      for (const f of g.fires) { if (f.kind && f.kind !== 'fire') continue; const d = Math.hypot(f.pos.x - g.playerPos.x, f.pos.z - g.playerPos.z) / Math.max(0.5, f.scale || 1); if (d < bd) { bd = d; best = f; } }
      if (best) au.fire(Math.pow(1 - bd / 45, 1.5), g.panOf(best.pos), bd);
    }
    // A man yelling somewhere out on the field while the attack is on.
    if (!g.inBreak && (this.yellT -= dt) <= 0) {
      this.yellT = rnd(7, 18);
      const alive = g.enemies.filter((e) => e.alive);
      const e = alive[(Math.random() * alive.length) | 0];
      if (e) {
        const d = e.pos.distanceTo(g.playerPos);
        au.yell(Math.max(0.08, Math.min(0.8, 1 - d / 150)), g.enemyPan(e), e.pers?.voice ?? 1, d);
      }
    }
  }

  /** Quiet it when the game is paused, over or left. */
  silence() { this.game.audio.hushLoops?.(); if (this.bed && !this.quiet) { this.bed.set(0); this.quiet = true; } }
  reset() { this.swellT = rnd(4, 10); this.yellT = rnd(6, 14); this.shotT = rnd(2, 6); this.fightT = rnd(20, 40); }
}
