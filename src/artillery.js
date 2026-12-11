// Our artillery and naval guns: fire missions, salvos, the battery's reload, and every shell
// in the air (ours, theirs and the ambient barrage). Methods of Game (mixed in by game.js).
import * as THREE from 'three';
import { heightAt } from './terrain.js';
import { ARCADE_ARTY, ARTY_HELD } from './rules.js';


export class Artillery {
  callArtillery() {
    if (this.over) return;
    // Nothing to fire yet: you ask Command where it is, and hear it's still reloading.
    if (this.arty <= 0) { if (this.artyNext != null) this.radio.voCue('artillery_wait', { sign: 'able1' }); return; }
    this.arty--;
    // The barrage comes down where the gunner is aiming: he calls the fall of shot onto his sights.
    const c = this.aimPoint(new THREE.Vector3());
    c.z = Math.min(c.z, -22); // never on our own trench
    // Up the line to the battery: a green officer may "correct" it on the way.
    c.copy(this.officers.adjustFire(c));
    this.radio.voArtillery(c);
    // The battery takes a while to lay its guns: longer some times than others, and now and
    // then much longer while it finishes another mission. Arcade batteries are quicker.
    const wait = this.cheat('infArty') ? 2.5 + Math.random() * 3
      : 5 + Math.random() * 8 + (Math.random() < 0.2 ? 5 + Math.random() * 6 : 0);
    // The spot is marked from now until the guns fire (fading as they get ready), and that's
    // where the shells will land.
    const mark = this.markers.arty(c, this.artySpread(c));
    const job = { c, t: wait, mark };
    this.markers.follow(mark, job);
    this.fireMissions.push(job);
    this.hud.banner('FIRE MISSION REQUESTED', 1.5);
  }

  /** The battery fires a mission: the guns go off, the radio says so, and a few seconds later
   *  the shells come down. */
  /** How wide a barrage falls round `c`: wider the further out. */
  artySpread(c) { return 9 + Math.max(0, -c.z - 40) * 0.06; }

  fireMission(c, mark = null) {
    this.radio.voArtillery(c, true);
    // Arcade batteries fire a heavier barrage.
    const rounds = this.cheat('infArty') ? 16 : 8, gap = this.cheat('infArty') ? 0.2 : 0.35;
    // Our battery on the flank fires the barrage: flashes and the roar of the guns, gun by gun.
    const lead = this.ourLine.salvo(rounds, gap) || 0;
    // Time of flight, a little longer the further out.
    const flight = 3 + Math.random() * 1.2 + Math.max(0, -c.z - 40) * 0.015;
    // The further out, the wider the shells spread.
    const spread = this.artySpread(c);
    let last = 0;
    for (let i = 0; i < rounds; i++) {
      const p = new THREE.Vector3(c.x + (Math.random() - 0.5) * spread * 2, 0, Math.min(-18, c.z + (Math.random() - 0.5) * spread * 2));
      // Gun by gun: one after another, never two landing together (at least half a gap apart).
      const t = lead + flight + i * gap + Math.random() * gap * 0.5; last = Math.max(last, t);
      this.windDrift(p, flight); p.z = Math.min(-18, p.z);
      this.shells.push({ pos: p, t, friendly: true, mission: true, fall: i === 0 });
    }
    this.markers.expire(mark, 0);
    this.hud.banner('ARTILLERY ON THE WAY', 1.5);
  }

  /** A destroyer's salvo: a few heavy shells on a tank or a knot of men well out in the field. */
  navalSalvo() {
    const far = this.enemies.filter((e) => e.alive && !e.isMedic && e.pos.z < -40);
    const tanks = this.vehicles.filter((v) => v.alive && v.kind === 'tank' && v.pos.z < -35);
    if (!far.length && !tanks.length) return false;
    const tgt = tanks.length ? tanks[(Math.random() * tanks.length) | 0].pos : far[(Math.random() * far.length) | 0].pos;
    for (let i = 0; i < 4; i++) {
      const p = new THREE.Vector3(tgt.x + (Math.random() - 0.5) * 10, 0, Math.min(-30, tgt.z + (Math.random() - 0.5) * 10));
      this.windDrift(p, 2.5); p.z = Math.min(-30, p.z);
      this.shells.push({ pos: p, t: 1.6 + i * 0.35 + Math.random() * 0.15, r: 6.5, p: 12, friendly: true });
    }
    if (!this.navalHint) { this.navalHint = true; this.notify('Naval gunfire: the destroyers are shooting for you', 'good'); }
    return true;
  }

  /** A Katyusha battery's ripple: a dozen rockets streak over from behind and saturate the
   *  thickest knot of attackers out in the field. */
  rocketSalvo() {
    const far = this.enemies.filter((e) => e.alive && !e.isMedic && e.pos.z < -35);
    if (far.length < 3) return false;
    // Aim at the man with the most others near him.
    let best = far[0], bestN = -1;
    for (const e of far) { let n = 0; for (const o of far) if (e.pos.distanceToSquared(o.pos) < 300) n++; if (n > bestN) { bestN = n; best = e; } }
    const c = best.pos;
    for (let i = 0; i < 14; i++) {
      const p = new THREE.Vector3(c.x + (Math.random() - 0.5) * 24, 0, Math.min(-28, c.z + (Math.random() - 0.5) * 20));
      this.windDrift(p, 4); p.z = Math.min(-28, p.z); // rockets weathercock: the wind takes them further
      this.shells.push({ pos: p, t: 1.4 + i * 0.16 + Math.random() * 0.06, r: 4.5, p: 8, friendly: true });
      if (i % 3 === 0) this.spawnTracer(new THREE.Vector3(p.x * 0.3 + (Math.random() - 0.5) * 20, 45, 120), new THREE.Vector3(p.x, heightAt(p.x, p.z) + 1, p.z));
    }
    this.audio.whistle();
    if (!this.navalHint) { this.navalHint = true; this.notify('Katyusha rockets from across the Volga', 'good'); }
    return true;
  }

  /** The opening bombardment: shells walk along our line before the infantry comes. */
  openingBarrage() {
    this.hud.banner('BARRAGE!', 2.4);
    this.audio.whistle();
    for (let i = 0; i < 22; i++) {
      const st = this.stations[(Math.random() * 3) | 0];
      const near = Math.random() < 0.35;
      const x = st.pos.x + (Math.random() - 0.5) * (near ? 10 : 50), z = st.pos.z + (near ? -3 - Math.random() * 6 : -8 - Math.random() * 30 + (Math.random() < 0.3 ? 18 : 0));
      this.shells.push({ pos: this.windDrift(new THREE.Vector3(x, 0, z), 4), t: 0.6 + i * 0.55 + Math.random() * 0.3, r: 4.5, p: 9, whistle: true });
    }
    this.spawnTimer = 9; // the infantry waits for the guns to lift
  }

  /** The battery reloads: a fresh strike every so many seconds (Options), up to three held.
   *  Arcade: it never runs dry. */
  updateBattery(dt) {
    if (this.cheat('infArty') && this.arty < ARCADE_ARTY && (this.artyCool += dt) > 4) { this.arty++; this.artyCool = 0; }
    // A battle where shells are rationed waits twice as long.
    else if (!this.cheat('infArty') && !this.over) {
      const T = this.artyReloadTime;
      if (T > 0 && this.arty < ARTY_HELD) {
        this.artyReloadT += dt;
        if (this.artyReloadT >= T) {
          this.artyReloadT = 0; this.arty++;
          this.notify(this.arty === 1 ? 'Battery ready: 1 artillery strike (ARTY)' : `Battery ready: ${this.arty} artillery strikes`, 'good');
          this.radio.say('arty-ready', 'Battery', 'Guns reloaded, ready for your fire mission', 'good', 20, 2);
        }
      } else this.artyReloadT = 0;
    }
  }

  /** Artillery: support shells and ambient enemy barrage in no-man's land. */
  updateShells(dt) {
    // A battery ready to fire waits for the net to clear (up to six seconds) so its "on the way"
    // is heard as the guns go off (a less urgent call it simply cuts off).
    const onAir = this.radio.voCur && this.radio.time < this.radio.voCur.end && this.radio.voCur.priority >= 6;
    for (const m of this.fireMissions) {
      m.t -= dt;
      if (m.t <= 0 && !this.over && (!onAir || m.t < -6)) { m.fired = true; this.fireMission(m.c, m.mark); }
    }
    this.fireMissions = this.fireMissions.filter((m) => !m.fired);
    for (const sh of this.shells) {
      sh.t -= dt;
      // Our own barrage: the first shell whistles in, and the attack flinches as it lands.
      if (sh.fall && sh.t < 1.3) { sh.fall = false; this.audio.whistle(); this.shock = Math.min(0.4, this.shock + 0.2); }
      // Mortar bombs and shells: the recorded falling whistle, timed to end as they land.
      if ((sh.whistle || sh.incoming) && !sh.whistled && this.audio.samples.fall && sh.t < (sh.incoming ? 3.2 : 2.4)) {
        sh.whistled = true;
        const d = sh.pos.distanceTo(this.playerPos);
        if (d < (sh.incoming ? 130 : 60)) this.audio.fallWhistle(sh.t, d, this.panOf(sh.pos));
      }
      if (sh.whistle && sh.t < 1.15 && !sh.whistled) { sh.whistled = true; if (sh.pos.distanceTo(this.playerPos) < 35) this.audio.mortarWhistle(); }
      // Enemy shells coming in on our line: a rising shriek, loudest for the ones landing close.
      // Someone at the nest it's coming down on sees it and yells.
      if ((sh.incoming || sh.whistle) && sh.t < 1.8 && !sh.called) { sh.called = true; this.callIncoming(sh.pos); }
      if (sh.incoming && sh.t < 1.2 && !sh.whistled) { sh.whistled = true; const d = sh.pos.distanceTo(this.playerPos); if (d < 90) this.audio.shellShriek(d); }
      if (sh.t <= 0) {
        // Enemy rounds coming down near you, more than this one: the roar of the barrage under the blasts.
        if (sh.incoming || sh.whistle) {
          const d = sh.pos.distanceTo(this.playerPos);
          const more = this.shells.some((o) => o !== sh && o.t > 0 && (o.incoming || o.whistle) && o.pos.distanceTo(this.playerPos) < 60)
            || (this.enemyArty.shoot && this.enemyArty.shoot.left > 0 && this.enemyArty.shoot.st.pos.distanceTo(this.playerPos) < 40);
          if (d < 50 && more) this.audio.barrageNear(d, this.panOf(sh.pos));
        }
        this.explode(new THREE.Vector3(sh.pos.x, heightAt(sh.pos.x, sh.pos.z), sh.pos.z), sh.r || 7, sh.p || 11);
      }
    }
    this.shells = this.shells.filter((sh) => sh.t > 0);
    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0 && !this.over) {
      this.ambientTimer = 3.5 + Math.random() * 6;
      const x = (Math.random() - 0.5) * 140, z = -45 - Math.random() * 110;
      this.explode(new THREE.Vector3(x, heightAt(x, z), z), 5.5, 10);
    }
  }
}
