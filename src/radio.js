// The field radio: the observation post calls out enemy positions by clock bearing and range
// from your gun, and the other nests report when they change belts, run dry or need help.
// Messages queue up and go out one at a time with a burst of static; each kind of call has its
// own cooldown so the net doesn't drown the battle.
import { LOOK } from './soldier.js';

const CLOCK = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
const pick = (a) => a[(Math.random() * a.length) | 0];

/** "Left gun" from "LEFT NEST". */
export const gunCall = (st) => ({ L: 'Left gun', C: 'Centre gun', R: 'Right gun' }[st.site.id] || st.name.toLowerCase());

export class Radio {
  constructor(game) {
    this.game = game;
    this.reset();
  }

  reset() {
    this.q = []; this.cool = new Map(); this.busy = 0; this.scanT = 2; this.time = 0; this.lastGroup = null;
  }

  /** Bearing and range from the player's gun: "ten o'clock, 180 yards". */
  where(pos) {
    const g = this.game, st = g.station || g.stations[0];
    const dx = pos.x - g.playerPos.x, dz = pos.z - g.playerPos.z;
    // Twelve o'clock is straight out from the nest.
    const a = Math.atan2(dx, -dz) + (st ? st.facing : 0);
    const h = ((Math.round(a / (Math.PI / 6)) % 12) + 12) % 12;
    const m = Math.hypot(dx, dz);
    // The Commonwealth and the Americans range in yards; everyone else in metres.
    const yards = !['soviet', 'french'].includes(LOOK.kit);
    const d = Math.max(10, Math.round((yards ? m * 1.094 : m) / 10) * 10);
    return `${CLOCK[h]} o'clock, ${d} ${yards ? 'yards' : 'metres'}`;
  }

  /** Queue a call unless one with the same key went out within `cool` seconds. */
  say(key, from, text, kind = 'info', cool = 15, prio = 1) {
    const t = this.cool.get(key);
    if (t != null && this.time - t < cool) return false;
    this.cool.set(key, this.time);
    this.q.push({ from, text, kind, prio, t: this.time });
    return true;
  }

  // ---- calls the game makes
  spot(what, pos, extra = '') {
    const msg = {
      tank: ['Enemy tank', 'Armour moving up', 'Panzer coming in'],
      jeep: ['Enemy vehicle', 'Armoured car coming in'],
      mortar: ['Mortar team setting up', 'Enemy mortar digging in'],
      mg: ['Enemy machine gun', 'MG team digging in'],
      sniper: ['Sniper', 'Scope glint'],
      dogs: ['Dogs loose', 'Attack dogs coming in'],
      flank: ['Enemy working round the flank', 'Men on the flank'],
    }[what] || ['Enemy'];
    const fromOP = LOOK.kit === 'soviet' ? 'Observer' : 'OP';
    return this.say('spot:' + what, fromOP, `${pick(msg)}, ${this.where(pos)}${extra}`, what === 'tank' || what === 'flank' ? 'bad' : 'warn', what === 'tank' ? 8 : 18, 2);
  }

  group(n, pos) {
    const word = n >= 10 ? 'Platoon strength' : n >= 7 ? 'Half a platoon' : 'Section';
    return this.say('group', LOOK.kit === 'soviet' ? 'Observer' : 'OP', `${word}, ${n} men, moving up at ${this.where(pos)}`, 'warn', 9, 1);
  }

  /** A nest reporting: 'reload', 'dry', 'resupplied', 'close', 'hit', 'pinned'. */
  nest(st, what) {
    const who = gunCall(st);
    const T = {
      reload: [['Changing belts!', 'Reloading, cover us!', 'New belt going in!'], 'info', 22, 0],
      dry: [['Out of ammo! Send belts up!', 'We\'re dry! Need ammunition!', 'Last belt gone, need ammo here!'], 'bad', 25, 3],
      resupplied: [['Belts are up, back in action.', 'Ammo runner made it, firing again.'], 'good', 10, 2],
      close: [['They\'re right on top of us, need fire on our front!', 'Enemy in our wire! Need help!', 'They\'re closing in, cover us!'], 'bad', 20, 3],
      hit: [['Gunner\'s hit! Need a medic!', 'We\'ve got wounded here!', 'Man down at the gun, need help!'], 'bad', 30, 3],
      pinned: [['We\'re pinned down!', 'Taking heavy fire, can\'t get our heads up!'], 'warn', 25, 1],
      hot: [['Barrel\'s red hot, letting it cool!'], 'info', 40, 0],
    }[what];
    if (!T) return false;
    return this.say(`${st.site.id}:${what}`, who, pick(T[0]), T[1], T[2], T[3]);
  }

  update(dt) {
    this.time += dt;
    const g = this.game;
    // Watch the field once a second: a gun with the enemy at its sandbags calls for help,
    // a big bunch of men gets called in.
    if ((this.scanT -= dt) <= 0) {
      this.scanT = 1;
      if (!g.inBreak && !g.over) this.scan();
    }
    if ((this.busy -= dt) > 0 || !this.q.length) return;
    // Most urgent first; stale chatter is dropped.
    this.q = this.q.filter((m) => this.time - m.t < 9);
    if (!this.q.length) return;
    this.q.sort((a, b) => b.prio - a.prio || a.t - b.t);
    const m = this.q.shift();
    g.hud.radio && g.hud.radio(m.from, m.text, m.kind);
    g.audio.radio && g.audio.radio();
    this.busy = 1.4 + m.text.length * 0.018;
  }

  scan() {
    const g = this.game;
    for (const st of g.stations) {
      if (!st.crew || !st.crew.alive || st.overrun) continue;
      let near = 0, onTop = 0;
      for (const e of g.enemies) {
        if (!e.alive || e.state === 'dragged') continue;
        const d = Math.hypot(e.pos.x - st.pos.x, e.pos.z - st.pos.z);
        if (d < 18) near++;
        if (d < 11) onTop++;
      }
      // About to be overrun: "Fire at will!" (your own loader, at your nest).
      if ((onTop >= 2 || near >= 4) && g.time >= (st.fawT || 0)) {
        st.fawT = g.time + 25;
        g.audio.shoutFireAtWill(st.isPlayer ? 1.2 : st.pos.distanceTo(g.playerPos), st.isPlayer ? 0.35 : g.panOf(st.pos));
      }
      if (st.isPlayer) continue;
      if (near >= 2) this.nest(st, 'close');
      if (st.crew.hp < st.crew.maxHp * 0.45) this.nest(st, 'hit');
    }
    // Men slipping round the end of the line.
    const fl = g.enemies.find((e) => e.alive && !e.isMedic && Math.abs(e.pos.x) > 44 && e.pos.z > -35 && e.pos.z < 5);
    if (fl) this.spot('flank', fl.pos);
    // The thickest bunch of attackers out in the field.
    let best = null, bn = 0;
    const alive = g.enemies.filter((e) => e.alive && !e.isMedic && e.pos.z < -15);
    for (const e of alive) {
      let n = 0;
      for (const o of alive) if (Math.abs(o.pos.x - e.pos.x) < 12 && Math.abs(o.pos.z - e.pos.z) < 12) n++;
      if (n > bn) { bn = n; best = e; }
    }
    // Called in once; again only if it grows or moves on.
    if (best && bn >= 6) {
      const L = this.lastGroup;
      if (!L || Math.hypot(best.pos.x - L.x, best.pos.z - L.z) > 25 || bn >= L.n + 3 || this.time - L.t > 45) {
        if (this.group(bn, best.pos)) this.lastGroup = { x: best.pos.x, z: best.pos.z, n: bn, t: this.time };
      }
    }
  }
}
