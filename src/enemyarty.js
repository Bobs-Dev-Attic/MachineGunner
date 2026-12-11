// Enemy artillery. From the second wave a battery somewhere behind the enemy lines shells our
// trenches. Each shoot picks one nest: the first rounds come down wide while the observer ranges
// in, then the shells walk onto the nest and the trench line beside it. You hear the guns thump
// far off a couple of seconds before each salvo arrives (at night their flashes flicker on the
// horizon), then the shriek of the shells coming in. The radio warns which nest is being shelled,
// so there's time to get off that gun. The guns lift when their own infantry closes on our wire.
import * as THREE from 'three';

const _v = new THREE.Vector3();

export class EnemyArtillery {
  constructor(game) {
    this.game = game;
    this.reset();
  }

  reset() {
    this.t = 25; this.shoot = null;
  }

  /** How often the battery fires, by wave (s between shoots; Infinity: none). */
  gap(w) {
    if (w < 2) return Infinity;
    return Math.max(22, 62 - w * 4.5) + Math.random() * 20;
  }

  /** Is the enemy infantry so close to our line that their guns must lift? */
  tooClose() {
    return this.game.enemies.some((e) => e.alive && !e.vehicle && e.pos.z > -18);
  }

  start() {
    const g = this.game, w = g.wave;
    const pool = g.stations.filter((s) => !s.overrun);
    if (!pool.length) return;
    // They favour the gun doing them the most harm: the player's, more often than not.
    const st = Math.random() < 0.5 && !g.station.overrun ? g.station : pool[(Math.random() * pool.length) | 0];
    const n = Math.min(10, 4 + Math.floor(w / 3));
    this.shoot = { st, left: n, k: 0, salvoT: 0, gunsX: (Math.random() - 0.5) * 300 };
    g.radio.say('arty-in', st.name, 'Incoming! Enemy artillery ranging on us', 'bad', 0, 9);
    if (st !== g.station) g.radio.say('arty-warn', 'HQ', `Shells falling on the ${st.name} nest`, 'warn', 0, 6);
    else g.notify('Enemy artillery ranging on your nest: move or take cover', 'bad');
  }

  update(dt) {
    const g = this.game;
    if (g.over || g.inBreak) return;
    if (!this.shoot) {
      this.t -= dt;
      if (this.t <= 0) {
        this.t = this.gap(g.wave);
        if (this.t < Infinity && !this.tooClose()) this.start();
      }
      return;
    }
    const s = this.shoot;
    if (this.tooClose()) { this.shoot = null; return; }   // their guns lift
    s.salvoT -= dt;
    if (s.salvoT > 0) return;
    // A salvo: 1 ranging round, then pairs and threes as they fire for effect.
    const salvo = s.k === 0 ? 1 : Math.min(s.left, 1 + ((Math.random() * 3) | 0));
    s.salvoT = s.k === 0 ? 5 : 2.2 + Math.random() * 2.2;
    const flight = 2.6;
    // The guns, far off: a dull thump each, and at night a flicker on the horizon.
    g.audio.cannon(700, THREE.MathUtils.clamp(s.gunsX / 300, -0.8, 0.8));
    if (g.booms) g.booms.sky = Math.min(1, g.booms.sky + g.nightDark() * 0.18 * salvo);
    for (let i = 0; i < salvo; i++) {
      // Ranging in: the error shrinks with every round they see land.
      const err = Math.max(4, 34 * Math.pow(0.62, s.k)) * (0.6 + Math.random() * 0.7);
      const a = Math.random() * Math.PI * 2;
      // Along the trench: often onto the nest, sometimes either side of it along our line.
      const along = Math.random() < 0.35 ? (Math.random() - 0.5) * 30 : 0;
      const p = _v.set(s.st.pos.x + along + Math.cos(a) * err, 0, s.st.pos.z + Math.sin(a) * err * 0.8 + 1);
      g.shells.push({ pos: g.windDrift(p.clone(), flight + 1.5), t: flight + i * 0.45 + Math.random() * 0.2, r: 5, p: 9, incoming: true });
      s.k++; s.left--;
    }
    if (s.left <= 0) this.shoot = null;
  }
}
