// The rest of the battle: the fight going on along the front either side of this one, heard
// and not seen. A recording loops quietly under everything, louder while an attack is on and
// fading to a mutter between waves; now and then a flare-up swells somewhere off to one side
// and dies away. Silent until the recording has loaded.
import { MAP } from './terrain.js';

const rnd = (a, b) => a + Math.random() * (b - a);

export class FarBattle {
  constructor(game) { this.game = game; this.bed = null; this.swellT = rnd(4, 10); this.quiet = false; }

  update(dt) {
    const g = this.game, au = g.audio;
    if (!au.ctx || g.over) return;
    if (!this.bed) this.bed = au.battleBed();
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
  }

  /** Quiet it when the game is paused, over or left. */
  silence() { if (this.bed && !this.quiet) { this.bed.set(0); this.quiet = true; } }
  reset() { this.swellT = rnd(4, 10); }
}
