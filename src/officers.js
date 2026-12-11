// Officers are not all good at it. Ours, on the radio, has the company for the battle; the
// enemy's come up with the waves. Each is steady, green (keen, sure of himself and wrong) or
// nervous (seeing the worst everywhere), and a bad one gives bad orders.
//
// Ours (one a battle, introduced on the net as the fight starts):
//   green    "Cease fire, those could be our men!": the other nests hold fire for a few seconds,
//            until a sergeant tells him they're the enemy; and he "corrects" your fire missions,
//            so the shells land long (artillery.js asks adjustFire()).
//   nervous  orders a nest back to the second line (its crew goes to ground, silent, until its
//            sergeant says they're staying), and spends one of your fire missions on the tree
//            line, out where there's nobody yet.
// Theirs (enemyai.js asks foeOrders() each frame for a man who is an officer):
//   green    blows his whistle far too early and sends the men round him straight across the
//            open, no cover, no stopping: bunched and running at your gun.
//   nervous  halts the attack in the open at middle range: everyone near him down flat, for
//            your guns and the artillery; and his men give up sooner (waves.js morale).
import * as THREE from 'three';
import { surnames } from './stations.js';

const pick = (a) => a[(Math.random() * a.length) | 0];

/** A temperament: steady about half the time, green or nervous otherwise. */
export function rollTemper(r = Math.random()) { return r < 0.5 ? 'steady' : r < 0.78 ? 'green' : 'nervous'; }
/** The enemy's: a veteran half the time, green or nervous otherwise. */
export function rollFoeTemper(r = Math.random()) { const t = rollTemper(r); return t === 'steady' ? 'veteran' : t; }

export class Officers {
  constructor(game) { this.game = game; this.reset(); }

  reset() {
    this.temper = rollTemper();
    this.rank = this.temper === 'green' ? 'Lt.' : 'Capt.';
    this.who = this.rank; // named when he comes on the net: the army isn't known yet
    this.introduced = false;
    this.badT = 40 + Math.random() * 30; // the first bad order: not before the fight is on
    this.fixes = 0;
  }

  update(dt) {
    const g = this.game, R = g.radio;
    if (g.over || !R) return;
    if (!this.introduced && !g.inBreak && g.time > 3) {
      this.introduced = true;
      this.who = `${this.rank} ${pick(surnames())}`; // a name from the army that's fighting here
      const t = {
        steady: `${this.who} has the company. Steady as you go, keep your fire for the targets that matter.`,
        green: `${this.who} has taken over the company. New out from home: keen, and sure of himself.`,
        nervous: `${this.who} has the company. He's been jumpy since the last attack.`,
      }[this.temper];
      R.say('co-intro', 'Company', t, 'info', 999, 3);
    }
    if (g.inBreak || this.temper === 'steady') return;
    if ((this.badT -= dt) > 0) return;
    const done = this.temper === 'green' ? this.ceaseFire() : Math.random() < 0.55 ? this.pullBack() : this.wasteFire() || this.pullBack();
    this.badT = done ? 70 + Math.random() * 30 : 6; // nothing fitted: look again shortly
  }

  /** Living attackers within `m` metres of our line. */
  near(m) {
    let n = 0;
    for (const e of this.game.enemies) if (e.alive && !e.isMedic && e.pos.z > -m) n++;
    return n;
  }

  /** Green: "Cease fire!" with the enemy coming on. The other guns obey him for a few seconds. */
  ceaseFire() {
    const g = this.game, R = g.radio;
    if (this.near(100) < 3) return false;
    R.say('co-cease', this.who, pick(['Cease fire! Cease fire! Those could be our own men out there!', 'Hold your fire, all guns! Wait for my order!']), 'bad', 0, 4);
    for (const st of g.stations) if (!st.isPlayer && st.crew.alive && !st.overrun) st.holdT = 5 + Math.random() * 3;
    g.notify(`${this.who} ordered a cease fire: the other guns have stopped`, 'bad');
    R.soon(6.5, 'co-belay', 'Sergeant', pick(['They\'re the enemy, sir! All guns, open fire!', 'Those aren\'t ours, sir! Fire, fire!']), 'warn', 0, 4);
    return true;
  }

  /** Nervous: a nest ordered back to the second line. It goes to ground until its sergeant says no. */
  pullBack() {
    const g = this.game, R = g.radio;
    if (this.near(120) < 4) return false;
    const ok = g.stations.filter((st) => !st.isPlayer && st.crew.alive && !st.overrun);
    if (!ok.length) return false;
    const st = pick(ok);
    R.say('co-pull', this.who, `${st.name.toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}, pull back! Fall back to the second line!`, 'bad', 0, 4);
    st.panicT = Math.max(st.panicT || 0, 8 + Math.random() * 4);
    g.notify(`${this.who} ordered ${st.name} back: it has stopped firing`, 'bad');
    R.soon(st.panicT, 'co-stay', st.name, pick(['Belay that! We\'re staying, back on the gun!', 'Like hell we are. Gun up, we hold here!']), 'warn', 0, 4);
    return true;
  }

  /** Nervous: calls the battery onto the tree line far out, where there's nobody yet, using one of
   *  your fire missions. */
  wasteFire() {
    const g = this.game, R = g.radio;
    if (g.arty <= 0 || g.fireMissions.length || this.near(80) > 0 || this.near(200) < 3) return false;
    g.arty--;
    const c = new THREE.Vector3((Math.random() - 0.5) * 60, 0, -108 - Math.random() * 10);
    R.say('co-waste', this.who, 'Battery, fire mission! The tree line, fire for effect!', 'bad', 0, 4);
    const mark = g.markers.arty(c, g.artySpread(c));
    const job = { c, t: 5 + Math.random() * 4, mark };
    g.markers.follow(mark, job);
    g.fireMissions.push(job);
    g.notify(`${this.who} spent one of your fire missions on the tree line`, 'bad');
    return true;
  }

  /** Your fire mission as it goes up the line: a green officer may "correct" it, so the shells
   *  land long. Returns the point they will actually fall on. */
  adjustFire(c) {
    const g = this.game;
    if (this.temper !== 'green' || Math.random() > 0.35) return c;
    const out = c.clone();
    out.z -= 35 + Math.random() * 25; out.x += (Math.random() - 0.5) * 12;
    g.radio.say('co-fix', this.who, pick(['Correction: add two hundred, over. They\'ll be further out by now.', 'Make that two hundred further, Battery. Over.']), 'bad', 0, 4);
    g.notify(`${this.who} changed your fire mission: the shells will land long`, 'bad');
    this.fixes++;
    return out;
  }

  /** An enemy officer's own order, once, when the moment comes (enemyai.js, each frame). */
  foeOrders(e, dist) {
    const g = this.game;
    if (e.ordered || !e.temper || e.temper === 'veteran' || !e.alive || e.state === 'flee') return;
    if (e.temper === 'green' && dist > 55 && dist < 130 && g.time - (e.born || 0) > 4) {
      // Far too early: the whole lot of them straight at the guns.
      e.ordered = true;
      g.audio.whistleBlow();
      let n = 0;
      for (const o of g.enemies) {
        if (!o.alive || o.isMedic || o.team || o.vehicle || o.state === 'flee' || o.pos.distanceToSquared(e.pos) > 1600) continue;
        o.rushing = true; o.rushT = undefined; o.cov = null; o.inCover = null; o.suppress = 0;
        o.lane = (e.pos.x - o.target.pos.x) * 0.25 + (Math.random() - 0.5) * 6; // bunched on him
        if (o.state === 'prone' || o.state === 'kneel' || o.state === 'crouch' || o.state === 'aim') { o.state = 'advance'; o.stateT = 6; }
        n++;
      }
      g.radio.say('foe-charge', 'OP', `Their officer's sending them straight across the open! ${n} men, bunched up!`, 'warn', 20, 3);
    } else if (e.temper === 'nervous' && dist > 35 && dist < 80) {
      // Halts the attack where it stands: down flat, out in the open.
      e.ordered = true;
      let n = 0;
      for (const o of g.enemies) {
        if (!o.alive || o.isMedic || o.team || o.vehicle || o.state === 'flee' || o.pos.distanceToSquared(e.pos) > 900) continue;
        o.state = 'prone'; o.stateT = 6 + Math.random() * 4; o.proneFire = 0; o.rushing = false; o.cov = null;
        n++;
      }
      if (n >= 3) g.radio.say('foe-halt', 'OP', 'They\'ve gone to ground out in the open. Good target for the guns.', 'good', 20, 3);
    }
  }
}
