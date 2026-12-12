// The field radio: the observation post calls out enemy positions by clock bearing and range
// from your gun, and the other nests report when they change belts, run dry or need help.
// Higher up warns of attacks coming and gives orders in the lulls, aircraft call mayday, and
// the other companies' traffic comes over the net.
// Messages queue up and go out one at a time with a burst of static; each kind of call has its
// own cooldown so the net doesn't drown the battle.
import { LOOK } from './soldier.js';
import { frenchLocale } from './options.js';
import { matchCues, repeatRule, clockCall } from './radiocues.js';

const pick = (a) => a[(Math.random() * a.length) | 0];

/** "Left gun" from "LEFT NEST". */
export const gunCall = (st) => ({ L: 'Left gun', C: 'Centre gun', R: 'Right gun' }[st.site.id] || st.name.toLowerCase());

// The spotter's ladder: yards called, and how near (m) on our compressed field, matching the
// radio's own range calls where they overlap.
const RADIO_YARDS = [1000, 800, 500, 300, 200, 100];
const SPOT = [[1000, 125], [900, 110], [800, 95], [700, 88], [600, 80], [500, 72], [400, 63], [300, 55], [200, 38], [100, 22], [50, 13]];

export class Radio {
  constructor(game) {
    this.game = game;
    this.reset();
  }

  reset() {
    this.q = []; this.cool = new Map(); this.busy = 0; this.scanT = 2; this.time = 0; this.lastGroup = null;
    this.lastTx = 0; this.chatT = 20 + Math.random() * 20; this.later = []; this.adviseT = 25;
    this.voWave = new Set(); this.voCool = new Map(); this.voCur = null; this.voPend = []; this.voLines = []; this.voNear = 0; this.spotNear = 0;
    this.game.audio?.voStop?.(); // a clip from the last battle doesn't carry over
  }

  /** Bearing and range from the player's gun: "ten o'clock, 180 yards". */
  where(pos) {
    const g = this.game, st = g.station || g.stations[0];
    // Twelve o'clock is straight out from the nest.
    return clockCall(pos.x - g.playerPos.x, pos.z - g.playerPos.z, st ? st.facing : 0, LOOK.kit);
  }

  /** Queue a call unless one with the same key went out within `cool` seconds. */
  say(key, from, text, kind = 'info', cool = 15, prio = 1) {
    const t = this.cool.get(key);
    if (t != null && this.time - t < cool) return false;
    this.cool.set(key, this.time);
    this.q.push({ from, text, kind, prio, t: this.time });
    return true;
  }

  /** A call of your own (or straight back to you) that goes out at once: it cuts off a less
   *  urgent recorded call and jumps the queue; behind a more urgent one it waits its turn. */
  sayNow(from, text, kind = 'info', prio = 7) {
    const g = this.game;
    if (this.voCur && this.time < this.voCur.end) {
      if (this.voCur.priority >= prio) { this.q.push({ from, text, kind, prio: prio + 10, t: this.time }); return true; }
      g.audio.voStop(); this.voCur = null; this.voLines = [];
    }
    this.busy = 0;
    this.q.push({ from, text, kind, prio: prio + 10, t: this.time });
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
    if (what === 'tank' && this.voCue('armor_spotted')) return true;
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
    if (what === 'reload' && this.voReload(st)) return true;
    if (what === 'dry' && this.voCue('ammo_empty')) return true;
    if (what === 'hit' && this.voCue('man_hit')) return true;
    return this.say(`${st.site.id}:${what}`, who, pick(T[0]), T[1], T[2], T[3]);
  }

  // ---- spoken traffic: recorded exchanges (public/sfx/vo_*.mp3) played by the cue sheet
  // (cues_radio.json): its priority, how often each may repeat, and its transcript, shown on the
  // set as it plays. One clip at a time: a more urgent one cuts off a less urgent one, the rest
  // wait their turn. Each method returns false if there's no clip for it, so the caller can
  // fall back to a text call over the static.

  /** The nests' call signs: yours is Able One, the other two Bravo Two and Charlie Three,
   *  left to right. */
  callsign(st) {
    const g = this.game, mine = g.station || g.stations[1];
    if (st === mine) return 'able1';
    const others = g.stations.filter((o) => o !== mine).sort((a, b) => a.pos.x - b.pos.x);
    return others.indexOf(st) === 0 ? 'bravo2' : 'charlie3';
  }

  /** Play the cue for `event`; `pick` narrows it (a call sign, a range, a sector). */
  voCue(event, want = {}) {
    const g = this.game, cues = g.audio.voCues;
    if (!cues || g.over) return false;
    const opts = matchCues(cues, event, want, (file) => g.audio.samples['vo:' + file]);
    if (!opts.length) return false;
    const c = pick(opts);
    // How often it may come up again (the sheet's "repeat").
    const key = `${event}:${want.yards ?? want.sign ?? ''}`, part = want.part || null;
    const rule = repeatRule(c), every = rule.every;
    if (rule.oncePerWave && this.voWave.has(key)) return false;
    if (every && this.time - (this.voCool.get(event) ?? -1e9) < every) return false;
    // "Skip if any other radio line is playing": the minor calls never wait or interrupt.
    const minor = rule.minor;
    const busy = this.voCur && this.time < this.voCur.end;
    if (minor && (busy || this.busy > 0)) return false;
    if (busy && c.priority <= this.voCur.priority) {
      // Wait for the air: a newer call of the same kind replaces an older one waiting.
      this.voPend = this.voPend.filter((p) => p.c.event !== event || p.part !== part);
      this.voPend.push({ c, part, key, every, t: this.time });
      this.voWave.add(key); if (every) this.voCool.set(event, this.time);
      return true;
    }
    this.voWave.add(key); if (every) this.voCool.set(event, this.time);
    return this.voPlay(c, part);
  }

  /** Play a cue; `part` 'a' or 'b' plays only the call or only the reply. */
  voPlay(c, part = null) {
    const g = this.game, dur = g.audio.vo(c.file, part);
    if (!dur) return false;
    this.voCur = { priority: c.priority, end: this.time + dur };
    this.voLines = [];
    // Hold the text calls (and their static) until the clip has finished.
    this.busy = Math.max(this.busy, dur + 0.4);
    this.lastTx = this.time;
    // The transcript, caller then reply.
    const [ask, reply] = String(c.transcript || '').split(' / ');
    const sign = /able1/.test(c.file) ? 'Able One' : /bravo2/.test(c.file) ? 'Bravo Two' : /charlie3/.test(c.file) ? 'Charlie Three' : 'Able One';
    const kind = /eliminated|retreating/.test(c.event) ? 'good' : c.priority >= 7 ? 'bad' : c.priority >= 5 ? 'warn' : 'info';
    if (part === 'b') { if (reply) g.hud.radio && g.hud.radio(c.event === 'artillery_called' ? 'Bravo Two' : 'Command', reply, kind); return true; }
    if (ask) g.hud.radio && g.hud.radio(sign, ask, kind);
    if (reply && part !== 'a') this.voLines.push({ t: this.time + Math.max(1.5, dur * 0.48), from: c.event === 'artillery_called' ? 'Bravo Two' : 'Command', text: reply, kind });
    return true;
  }

  /** Cut-off and waiting clips, the reply lines, the range calls. */
  voUpdate() {
    const g = this.game;
    for (let i = this.voLines.length - 1; i >= 0; i--) {
      const L = this.voLines[i];
      if (this.time >= L.t) { this.voLines.splice(i, 1); g.hud.radio && g.hud.radio(L.from, L.text, L.kind); }
    }
    if (this.voCur && this.time >= this.voCur.end) this.voCur = null;
    if (!this.voCur && this.voPend.length) {
      this.voPend = this.voPend.filter((p) => this.time - p.t < 8); // stale news is dropped
      this.voPend.sort((a, b) => b.c.priority - a.c.priority || a.t - b.t);
      const p = this.voPend.shift();
      if (p) this.voPlay(p.c, p.part);
    }
  }

  /** How close the nearest attacker is: the range calls, closest first if several at once.
   *  The battlefield is drawn small, so the ranges are scaled down to its depth. */
  voRange() {
    const g = this.game, P = g.playerPos;
    let d = Infinity;
    for (const e of g.enemies) {
      if (!e.alive || e.isMedic || e.retreat || e.state === 'dragged') continue;
      d = Math.min(d, Math.hypot(e.pos.x - P.x, e.pos.z - P.z));
    }
    // One ladder of ranges as they close, the closest crossed only: every hundred yards from 1,000,
    // and fifty. Where the radio has a call for the range too (1,000, 800, 500, 300, 200, 100), it's
    // a toss-up who calls it: the radio, or the spotter at your nest (and him if the radio can't
    // get on the air). The rest are the spotter's alone.
    let s = -1;
    for (let i = 0; i < SPOT.length; i++) if (d <= SPOT[i][1]) s = i;
    if (s < 0 || s < this.spotNear) return;
    this.spotNear = s + 1;
    const y = SPOT[s][0];
    const r = RADIO_YARDS.indexOf(y);
    // Everything the radio would have said further out counts as said.
    for (const ry of RADIO_YARDS) if (ry > y) this.voWave.add(`enemy_distance:${ry}`);
    if (r >= 0) {
      this.voWave.add(`enemy_distance:${y}`);
      this.voNear = r + 1;
      if (Math.random() < 0.5) {
        this.voWave.delete(`enemy_distance:${y}`);
        if (this.voCue('enemy_distance', { yards: y })) return;
      }
    }
    const me = g.station;
    // French troops (or a French-language device): the French spotter, in metres, where he has the call.
    const fr = (LOOK.kit === 'french' || frenchLocale()) && g.audio.samples['shoutRangeFr' + y];
    if (me && me.crew.alive && !g.over) this.soon(0.2, 'line', (fr ? 'RangeFr' : 'Range') + y, me);
  }

  /** A nest reloading in the fight: about one in three is called in. */
  voReload(st) {
    if (this.game.inBreak || Math.random() > 1 / 3) return false;
    return this.voCue('reloading', { sign: this.callsign(st) });
  }

  /** The artillery's fall of shot by sector: 1-3 left to right, Charlie-Delta-Echo near to far. */
  artySector(pt) {
    return [pt.x < -15 ? 1 : pt.x < 15 ? 2 : 3, pt.z > -45 ? 'charlie' : pt.z > -75 ? 'delta' : 'echo'];
  }
  /** The fire mission: the call for it now, and the battery's answer when its guns fire
   *  (`fired`). Either goes out as text if there's no recording. */
  voArtillery(pt, fired = false) {
    const [n, band] = this.artySector(pt);
    if (this.voCue('artillery_called', { file: `vo_artillery_${n}_${band}.mp3`, part: fired ? 'b' : 'a' })) return true;
    const words = ['one', 'two', 'three'][n - 1] + ' ' + band[0].toUpperCase() + band.slice(1);
    if (fired) return this.sayNow('Bravo Two', `Shot, over. Rounds on the way, sector ${words}`, 'warn', 6);
    return this.sayNow('Able One', `Fire mission, sector ${words}, over`, 'warn', 6);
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
    this.voWave.clear(); this.voNear = 0; this.spotNear = 0; // the cue sheet: reset when a new wave starts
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
  lull() {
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
    this.voUpdate();
    // Watch the field once a second: a gun with the enemy at its sandbags calls for help,
    // a big bunch of men gets called in.
    if ((this.scanT -= dt) <= 0) {
      this.scanT = 1;
      if (!g.inBreak && !g.over) { this.scan(); this.voRange(); }
    }
    // Calls held back a few seconds (so they don't land on top of a banner or each other).
    for (let i = this.later.length - 1; i >= 0; i--) {
      const L = this.later[i];
      if ((L.t -= dt) <= 0) {
        this.later.splice(i, 1);
        // News for the lull is stale once the next attack is on.
        if (L.args[0] === 'line') { // a shout from one of the nests: ['line', what, station]
          const [, what, st] = L.args;
          if (st.crew?.alive && !st.overrun && !g.over) g.audio.shoutLine(what, st.isPlayer ? 1.2 : st.pos.distanceTo(g.playerPos), st.isPlayer ? 0.35 : g.panOf(st.pos));
        } else if (!(L.args[0].startsWith('lull') && !g.inBreak)) this.say(...L.args);
      }
    }
    // The rest of the net: other units' traffic, now and then, when the air is clear.
    if (!g.over && !this.q.length && this.busy <= 0 && (this.chatT -= dt) <= 0) {
      this.chatT = (g.inBreak ? 14 : 26) + Math.random() * 26;
      // In the fight, now and then a recorded exchange between two other units on the net.
      if (this.time - this.lastTx > 6 && !(!g.inBreak && Math.random() < 0.4 && this.voCue('chatter'))) this.chatter();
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

  /** Your loader's advice: a tank up and fighters to hand, "Call in an airstrike!"; a big attack
   *  coming on and the battery ready, "Call in artillery!". Not more than once in 40 s. */
  advise() {
    const g = this.game, me = g.station;
    if (!me || !me.crew.alive || g.time < this.adviseT) return;
    const air = g.air;
    const tank = g.vehicles.some((v) => v.alive && (v.kind === 'tank' || v.kind === 'flametank'));
    let said = false;
    if (tank && air.count > 0 && !air.sortie && !air.planes.length) said = g.audio.shoutLine('Air', 1.2, 0.35);
    else if (g.arty > 0 && !g.fireMissions.length) {
      let n = 0;
      for (const e of g.enemies) if (e.alive && !e.retreat && e.pos.z > -150) n++;
      if (n >= 14) said = g.audio.shoutLine('Arty', 1.2, 0.35);
    }
    if (said) this.adviseT = g.time + 40;
  }

  scan() {
    const g = this.game;
    this.advise();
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
      // The enemy at the wire: the crew shout it (your loader too), now and then.
      if (near >= 2 && g.time >= (st.closeT || 0) && g.audio.shoutLine('Close', st.isPlayer ? 1.2 : st.pos.distanceTo(g.playerPos), st.isPlayer ? 0.35 : g.panOf(st.pos))) st.closeT = g.time + 30;
      // On the wire, then on top of the nest: the spoken calls, for your nest too.
      const spoke = onTop >= 2 ? this.voCue('breakthrough', { sign: this.callsign(st) })
        : near >= 2 ? this.voCue('enemy_danger_close', { sign: this.callsign(st) }) : false;
      if (st.isPlayer) continue;
      // A pressed nest asks where the artillery is while the battery reloads: Bravo Two while
      // there's a while to go, Charlie Three when it's nearly ready (that's what their clips say).
      let asked = false;
      if (near >= 2 && !spoke && Math.random() < 0.3) {
        const an = g.artyNext, sign = this.callsign(st);
        if (an != null && an > 0 && (sign === 'charlie3') === (an < 15)) asked = this.voCue('artillery_wait_other', { sign });
      }
      if (near >= 2 && !spoke && !asked) this.nest(st, 'close');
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
