// The field radio: the observation post calls out enemy positions by clock bearing and range
// from your gun, and the other nests report when they change belts, run dry or need help.
// Higher up warns of attacks coming and gives orders in the lulls, aircraft call mayday, and
// the other companies' traffic comes over the net.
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
    this.lastTx = 0; this.chatT = 20 + Math.random() * 20; this.later = [];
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

  // ---- the rest of the net: warnings from higher up, orders, other units, aircraft
  /** Who is who on our side, by army. */
  net() {
    const k = LOOK.kit;
    if (k === 'soviet') return { hq: 'Regiment', cos: ['1st Company', '2nd Company', '3rd Company', 'Mortar Company'], pilot: ['Falcon Three', 'Falcon Five', 'Sokol Two'], bomber: ['Bomber Six', 'Eagle Two'], grid: 'square' };
    if (['british', 'aussie', 'indian', 'desert'].includes(k)) return { hq: 'Brigade', cos: ['A Company', 'B Company', 'C Company', 'D Company'], pilot: ['Blue Two', 'Red Section', 'Yellow Three'], bomber: ['K for King', 'Bomber'], grid: 'map reference' };
    if (k === 'french') return { hq: 'Battalion', cos: ['1st Company', '2nd Company', '3rd Company'], pilot: ['Blue Two', 'Red Leader'], bomber: ['Bomber'], grid: 'grid' };
    return { hq: 'Battalion', cos: ['Able Company', 'Baker Company', 'Charlie Company', 'Easy Company'], pilot: ['Red Two', 'Blue Leader', 'Yellow Four'], bomber: ['Big Friend', 'Lancer Four'], grid: 'grid' };
  }

  /** Queue a call to go out after `t` seconds. */
  soon(t, ...args) { this.later.push({ t, args }); }

  /** A new attack coming in: what higher up knows about it. */
  wave(g, D, tanks) {
    const N = this.net(), out = [];
    if (g.weather.night) out.push(['Movement out in front of you. They\'re using the dark', 'Listening post reports men crawling up through the wire']);
    else if ((g.mode === 'campaign' ? g.missionWave : g.wave) === 1) out.push(['Enemy forming up in front of you. Hold your fire till they\'re in range', 'Patrol reports the enemy moving up. Stand to']);
    else out.push(['Enemy forming up for another attack. Expect it any minute', 'Recon reports enemy infantry moving up in strength', 'Observation reports troops massing in the tree line']);
    const num = ['no', 'one', 'two', 'three', 'four', 'five', 'six'][tanks] || 'several';
    if (tanks) out.push([`Armour reported on the road, ${num} tank${tanks > 1 ? 's' : ''} heading your way`, `${num[0].toUpperCase() + num.slice(1)} enemy tank${tanks > 1 ? 's' : ''} moving up. Get your anti-tank teams ready`]);
    if (g.wave >= 3 && D.planeGap < 1e6 && Math.random() < 0.6) out.push(['Enemy aircraft reported heading this way. Watch the sky', 'Air warning: enemy fighters inbound']);
    out.forEach((o, i) => this.soon(3 + i * 4, `wave:${i}`, N.hq, pick(o), i && tanks ? 'bad' : 'warn', 0, 3));
  }

  /** The lull after an attack: orders and news from higher up. */
  lull(g) {
    const N = this.net(), co = pick(N.cos);
    const orders = ['Hold this position at all costs. Nobody falls back', 'Good work, gun line. Dig in, they\'ll be back',
      'Conserve ammunition. Resupply is held up on the road', 'Ammunition and water coming up to you now',
      'Reinforcements are on their way. Hold till they get there', 'Stretcher bearers are coming up. Get your wounded ready',
      'Keep your heads down and check your fields of fire', 'Change your barrels while you can. They\'ll come again soon'];
    const news = [`${co} reports their sector quiet`, `${co} has been pushed back on your flank. Watch that side`,
      'Enemy pulling back to regroup. Expect another push', 'Our guns will be firing on their assembly area',
      `${co} lost their officer. Sergeant has command`, 'Patrols report more of them coming up from the rear'];
    this.soon(4, 'lull:a', N.hq, pick(orders), 'info', 0, 1);
    if (Math.random() < 0.7) this.soon(9, 'lull:b', N.hq, pick(news), 'info', 0, 1);
  }

  /** A gun position lost: higher up wants the gap closed. */
  overrun(st) {
    const N = this.net();
    const gun = gunCall(st).toLowerCase();
    this.soon(2.5, 'overrun', N.hq, pick([`We've lost the ${gun}. Close that gap!`, `The ${gun} has gone silent. Cover their front!`]), 'bad', 0, 4);
  }

  /** An aircraft falling out of a far-off fight: ours calls mayday, or ours got one of theirs. */
  planeDown(bomber) {
    const N = this.net(), p = pick(N.pilot);
    if (bomber) return this.say('mayday', pick(N.bomber), pick(['Mayday, mayday! Lost two engines, crew bailing out!', 'Mayday! We\'re hit and burning, going down!']), 'bad', 30, 2);
    if (Math.random() < 0.55) return this.say('mayday', p, pick(['Mayday, mayday, mayday! I\'m hit, going down!', 'Mayday! Engine\'s on fire, bailing out!', 'I\'m hit, I\'m hit! Going in!']), 'bad', 30, 2);
    return this.say('splash', p, pick(['Got him! He\'s going down in flames', 'Splash one! Scratch one bandit', 'He\'s burning, he\'s going in!']), 'good', 30, 1);
  }

  /** Traffic between other units, overheard. */
  chatter() {
    const N = this.net(), g = this.game, co = pick(N.cos), co2 = pick(N.cos.filter((c) => c !== co));
    const n = () => (Math.random() * 10) | 0, grid = () => `${n()}${n()}${n()} ${n()}${n()}${n()}`;
    const lines = g.inBreak ? [
      [co, `${N.hq}, ${co}. Situation quiet. Over`],
      [co, `Request more ammunition and water at our position. Over`],
      [N.hq, `${co}, send me your casualty report. Over`],
      [co2, `${N.hq}, ${co2}. Patrol is back in, no contact. Over`],
    ] : [
      [co, `${N.hq}, ${co}! We're under heavy attack, need support! Over`],
      [N.hq, `${co}, say again, you're breaking up. Over`],
      [co, `Fire mission! ${N.grid === 'square' ? 'Square' : N.grid === 'map reference' ? 'Map reference' : 'Grid'} ${grid()}, infantry in the open. Over`],
      [co2, `Need stretcher bearers at the crossroads!`],
      [co, `${N.hq}, ${co}. They're into our forward positions!`],
      [N.hq, `All stations: enemy armour reported on the river road`],
      [co2, `${co2} holding. They're falling back on our front`],
      ['Mortars', `Rounds on the way. Over`],
    ];
    const [from, text] = pick(lines);
    this.say('chatter', from, text, 'info', 0, 0);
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
    // Calls held back a few seconds (so they don't land on top of a banner or each other).
    for (let i = this.later.length - 1; i >= 0; i--) {
      const L = this.later[i];
      if ((L.t -= dt) <= 0) {
        this.later.splice(i, 1);
        // News for the lull is stale once the next attack is on.
        if (!(L.args[0].startsWith('lull') && !g.inBreak)) this.say(...L.args);
      }
    }
    // The rest of the net: other units' traffic, now and then, when the air is clear.
    if (!g.over && !this.q.length && this.busy <= 0 && (this.chatT -= dt) <= 0) {
      this.chatT = (g.inBreak ? 14 : 26) + Math.random() * 26;
      if (this.time - this.lastTx > 6) this.chatter();
    }
    if ((this.busy -= dt) > 0 || !this.q.length) return;
    // Most urgent first; stale chatter is dropped.
    this.q = this.q.filter((m) => this.time - m.t < 9);
    if (!this.q.length) return;
    this.q.sort((a, b) => b.prio - a.prio || a.t - b.t);
    const m = this.q.shift();
    g.hud.radio && g.hud.radio(m.from, m.text, m.kind);
    this.busy = 1.4 + m.text.length * 0.018;
    g.audio.radio && g.audio.radio(Math.min(4.6, this.busy - 0.3), m.kind);
    this.lastTx = this.time;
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
