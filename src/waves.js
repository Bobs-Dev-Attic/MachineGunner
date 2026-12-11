// The waves: what comes on in each (difficulty.js), spawning men, vehicles, mortar teams and
// aircraft, the wave in progress, and its end. Methods of Game (mixed in by game.js).
import * as THREE from 'three';
import { MAP, heightAt, waterLevel } from './terrain.js';
import { LOOK, buildSoldier, rollLook } from './soldier.js';
import { ARTY_BANK } from './rules.js';
import { rollPersonality } from './personality.js';
import { SniperTeam, MGNest } from './teams.js';
import { releasePack } from './dogs.js';
import { Jeep, FlameTank, Tank, Plane } from './vehicles.js';
import { _v, _v3 } from './scratch.js';
import { squadSize, Rifleman } from './squad.js';
import { rollFoeTemper } from './officers.js';

export class Waves {
  /** Time of day for an endless wave: mostly day, with dawn and dusk attacks and night raids later on. */
  randomTod(w) {
    // A night once fallen usually holds for a second wave.
    if (this.weather.tod === 'night' && !this.nightHeld && Math.random() < 0.75) { this.nightHeld = true; return 'night'; }
    this.nightHeld = false;
    if (w >= 3 && (w % 4 === 3 || Math.random() < 0.2)) return 'night';
    const r = Math.random();
    return w >= 2 && r < 0.3 ? (r < 0.15 ? 'dawn' : 'dusk') : 'day';
  }

  // ------------------------------------------------------------ waves
  startWave() {
    this.wave++;
    if (this.mode === 'campaign') this.missionWave++;
    this.inBreak = false; this.openFireCalled = false; this.attackCalled = false; this.hereCalled = false; this.watchCalled = false;
    const D = this.diff = this.difficulty(this.wave);
    // A historical mission fixes what the enemy brought that day.
    const spec = this.mode === 'campaign' ? this.mission.waves[this.missionWave - 1] || {} : {};
    if (this.mode === 'campaign') Object.assign(D, this.mission.mods || {}, spec.mods || {});
    this.toSpawn = D.men; this.nextGroup = 0;
    // The attack's morale (see updateMorale) and the last-wave stalemate clock start afresh.
    this.waveMen = 0; this.waveLost = 0; this.officerLost = false; this.armourLost = 0;
    this.fallBack = false; this.moraleT = 1; this.stuckT = 0;
    if (!MAP.noAirborne) { this.paras.wave(this.wave); this.gliders.wave(this.wave); }
    else { this.paras.t = Infinity; this.gliders.reset(); }
    // Night attacks run longer: more men come on through the dark.
    if (this.weather.night) this.toSpawn = Math.min(D.menCap || 90, Math.round(this.toSpawn * 1.25));
    this.spawnTimer = 0.5;
    // Their signal to go: green stars, high over the field.
    if (!MAP.ship) this.weather.signal(0x6cff70, 'foe', 1 + (Math.random() < 0.5 ? 1 : 0));
    // A nest's gunner calls it down the line as they come on: "Hold the line!"
    {
      const ours = this.stations.filter((st) => st.crew?.alive && !st.overrun), st = ours[(Math.random() * ours.length) | 0];
      if (st) this.radio.soon(2 + Math.random() * 2, 'line', 'Hold', st);
    }
    // Ammunition bearers top up every gun's spare belts between waves.
    for (const st of this.stations) { st.belts = Math.max(st.belts, st.beltLoad); st.dry = false; }
    // Vehicles join from wave 2 (jeeps), 3 (aircraft) and 4 (armour).
    this.vq = [];
    if (this.wave >= 2) for (let i = 0; i < D.jeeps; i++) this.vq.push({ kind: 'jeep', t: 6 + i * 14 + Math.random() * 20 });
    // At night armour comes up under cover of the dark: from the third wave, and one more than by day.
    const tanks = this.weather.night && this.wave >= 3 ? Math.min(4, D.tanks + 1) : D.tanks;
    for (let i = 0; i < tanks; i++) this.vq.push({ kind: 'tank', t: (this.weather.night ? 6 : 10) + i * 20 + Math.random() * 10 });
    // Flame tanks come only in the dark, from the third wave: they need to get close unseen.
    if (this.weather.night && this.wave >= 3) {
      const ft = Math.min(this.arcadeOn ? 4 : 3, 1 + Math.floor((this.wave - 3) / 3) + (this.arcadeOn ? 1 : 0));
      for (let i = 0; i < ft; i++) this.vq.push({ kind: 'flametank', t: 14 + i * 18 + Math.random() * 12 });
    }
    for (let i = 0; i < D.mortars; i++) this.vq.push({ kind: 'mortar', t: 3 + i * 11 + Math.random() * 10 });
    for (let i = 0; i < D.snipers; i++) this.vq.push({ kind: 'sniper', t: 6 + i * 20 + Math.random() * 12 });
    for (let i = 0; i < D.mgnests; i++) this.vq.push({ kind: 'mgnest', t: 4 + i * 18 + Math.random() * 8 });
    // Attack dogs from wave 3, more packs as the war goes on.
    if (this.opts.dogs) for (let i = 0; i < D.dogPacks; i++) this.vq.push({ kind: 'dogs', t: 6 + i * 16 + Math.random() * 14 });
    this.planeT = this.wave >= 3 && D.planeGap < 1e6 ? Math.min(14 + Math.random() * 20, D.planeGap) : Infinity;
    this.raid = D.raid || 0; this.raidLeft = this.raid; this.raidT = 3;
    this.officerPending = this.wave >= 2;
    const cond = this.weather.label();
    this.hud.banner(cond ? `${this.waveLabel} · ${cond}` : this.waveLabel, 2.4);
    this.radio.wave(this, D, tanks);
    if (spec.note) this.notify(spec.note, 'info');
    else if (this.mode === 'campaign' && this.missionWave === 1) this.notify(`${this.mission.title}: ${this.mission.brief}`, 'info');
    if (spec.supply) this.supplyDrop(spec.supply);
    // A wave can bring a different army into the attack (`foe`).
    if (this.mode === 'campaign') LOOK.foe = spec.foe || this.missionFoe;
    // Fire support: destroyers offshore (`naval`) or rocket launchers across the river
    // (`rockets`), for the mission or one wave.
    const camp = this.mode === 'campaign';
    this.support = camp && (spec.naval ?? this.mission.naval) ? 'naval' : camp && (spec.rockets ?? this.mission.rockets) ? 'rockets' : null;
    this.navalT = this.support ? (this.support === 'rockets' ? 20 : 10) + Math.random() * 8 : Infinity;
    if (this.mode === 'campaign' && this.missionWave === 1 && this.mission.barrage) this.openingBarrage();
    if (this.weather.night) this.notify('Night attack: use FLARE to light up the field', 'info');
    if (this.wave >= 2 && Math.random() < D.smoke) this.screenT = 4 + Math.random() * 4; // attack behind smoke
    // What's coming, so the player can see the war getting harder.
    const parts = this.toSpawn ? [`${this.toSpawn} men`] : [];
    if (this.raid) parts.push(`${this.raid} aircraft` + (D.kamikaze ? ' (kamikazes among them)' : ''));
    const nt = this.vq.filter((q) => q.kind === 'tank').length, nf = this.vq.filter((q) => q.kind === 'flametank').length;
    if (nt) parts.push(nt === 1 ? '1 tank' : `${nt} tanks`);
    if (nf) parts.push(nf === 1 ? '1 flame tank' : `${nf} flame tanks`);
    if (D.mortars) parts.push(D.mortars === 1 ? '1 mortar' : `${D.mortars} mortars`);
    if (D.mgnests) parts.push(D.mgnests === 1 ? '1 MG team' : `${D.mgnests} MG teams`);
    this.notify(`${D.tier}: ${parts.join(', ')}`, this.wave >= 5 ? 'warn' : 'info');
    if (!this.raid || this.toSpawn) this.audio.whistleBlow();
    else this.audio.siren?.();
  }

  /** Supplies by parachute (or, with `kind` 'sea', by landing craft): shells for the guns, flares and medical kit. */
  supplyDrop(kind) {
    this.arty = Math.min(ARTY_BANK, this.arty + 3); this.weather.flareStock += 3;
    this.health = Math.min(100, this.health + 30);
    for (const st of this.stations) if (st.crew.alive) st.crew.hp = Math.min(st.crew.maxHp, st.crew.hp + 40);
    const sea = kind === 'sea' || kind === 'river';
    this.hud.banner(sea ? 'RESUPPLY' : 'SUPPLY DROP', 2.4);
    this.notify(kind === 'river' ? 'Supplies across the river: 3 artillery strikes, flares and medical kit' : `Supplies ${sea ? 'landed' : 'dropped'}: 3 artillery strikes, flares and medical kit`, 'good');
    if (sea) return;
    // Parachuted bundles drifting down behind the line.
    for (let i = 0; i < 8; i++) {
      const x = (Math.random() - 0.5) * 90, z = 8 + Math.random() * 25;
      this.particles.haze.spawn({ x, y: 30 + Math.random() * 15, z }, { x: 0, y: -2.5, z: 0 }, 0.6, 0xe8e2d0, 8);
    }
  }

  spawnEnemy(force = {}) {
    const special = force.weapon || force.medic || force.ride;
    const D = this.diff || this.difficulty(Math.max(1, this.wave));
    const grenadier = special ? false : this.wave >= 2 && Math.random() < D.grenadier;
    const officer = !grenadier && !special && this.officerPending && Math.random() < 0.3;
    if (officer) this.officerPending = false;
    let weapon = 'rifle';
    const r = Math.random();
    if (!grenadier && !officer && this.wave >= 2 && r < D.flamer) weapon = 'flamer';
    else if (!grenadier && r > 1 - D.smg) weapon = 'smg';
    if (force.weapon) weapon = force.weapon;
    if (force.medic) weapon = 'none';
    if (force.ride) weapon = Math.random() < 0.5 ? 'smg' : 'rifle';
    // Engineers with demolition charges, sent for the objective (in a pass: men told to slip
    // through and away down the road, with no charge to carry).
    const O = this.objective, sapper = !special && !grenadier && !officer && O.active && weapon !== 'flamer'
      && Math.random() < (O.kind === 'pass' ? 0.16 : 0.13)
      && this.enemies.filter((o) => o.alive && o.sapper).length < 2 + Math.floor(this.wave / 3);
    const pers = rollPersonality(this.wave, force.archetype);
    if (officer) pers.courage = Math.max(pers.courage, 0.8);
    // Bayonets fixed for the assault: most of the riflemen in a banzai charge, about half elsewhere.
    const bayonet = weapon === 'rifle' && !force.medic && Math.random() < (LOOK.foe === 'japanese' ? 0.9 : 0.45);
    const rig = buildSoldier({ grenadier, officer, weapon, scale: pers.size, build: pers.build, lean: pers.lean, medic: !!force.medic, sapper: sapper && O.kind !== 'pass', look: rollLook({ officer, archetype: pers.archetype }), bayonet });
    let x = force.x ?? (Math.random() - 0.5) * 100, z = force.z ?? -88 - Math.random() * 25;
    const e = {
      rig, grenadier, officer, alive: true,
      useBridge: !!MAP.bridge && Math.random() < 0.7, bridgeLane: (Math.random() - 0.5) * 3.4,
      pos: new THREE.Vector3(x, heightAt(x, z), z), vel: new THREE.Vector3(),
      weapon, pers,
      hp: THREE.MathUtils.clamp((officer ? 140 : weapon === 'flamer' ? 120 : 100) * Math.pow(pers.size, 2.5) * Math.pow(pers.build, 1.2) * pers.tough, 45, 280) * D.hp,
      speed: (3.2 + Math.random() * 0.6 + Math.min(this.wave, 12) * 0.06) * pers.speed * D.speed * (grenadier ? 1.1 : weapon === 'flamer' ? 0.85 : 1),
      inj: { armL: 0, armR: 0, legL: 0, legR: 0, disarmed: false }, crippled: false, bleed: 0, fear: 0,
      voiceT: 0, cried: false, getupFails: 0, spinDir: 1, crawlStep: 0,
      state: 'advance', stateT: 2 + Math.random() * 4, phase: Math.random() * 6,
      lane: x * 0.25 + (Math.random() - 0.5) * 20, zig: 0, zigT: 0,
      suppress: 0, fireT: 0, thrown: false, throwT: 0, blend: 1,
      jumpT: 0, jumped: [], wounded: false, prone: false, proneFire: 0, proneShot: false,
      flameRange: 13 + Math.random() * 4, flameT: 0, flameOn: false, flameAcc: 0, flameSnd: 0, burnAcc: 0,
      fuel: weapon === 'flamer' ? 1 : 0, empty: false, torchT: 0, torchDir: 0, torchAcc: 0,
      target: null, isMedic: !!force.medic, patient: force.patient || null, medic: null, vehicle: null, seat: null, stepT: 0,
      sapper,
      // A stick grenade kept for the sandbags (grenadiers have one more after their long throw).
      nades: !force.medic && weapon !== 'flamer' && (grenadier || Math.random() < 0.3) ? 1 : 0, cq: null, cqT: 0,
      // An officer's temperament (officers.js): a veteran, or green, or nervous; each orders badly.
      temper: officer ? rollFoeTemper() : null, born: this.time, ordered: false,
    };
    e.target = this.pickStation(e.pos, 30);
    e.lane = (x - e.target.pos.x) * 0.25 + (Math.random() - 0.5) * 16;
    if (e.isMedic) {
      // Stretcher bearer: unarmed, quick, runs straight to the man he was sent for.
      e.hp = 90 * Math.pow(pers.size, 2.5); e.speed = (4 + Math.random() * 0.5) * pers.speed;
      e.state = 'medicRun'; e.patient.medic = e;
    }
    if (force.ride) {
      e.vehicle = force.ride.vehicle; e.seat = force.ride.seat; force.ride.seat.e = e;
      e.state = 'ride';
    }
    for (const m of rig.hitMeshes) m.userData.enemy = e;
    rig.root.position.copy(e.pos);
    this.scene.add(rig.root);
    this.enemies.push(e);
    e.hp0 = e.hp;
    if (!force.medic) this.waveMen++;
    if (officer) this.audio.whistleBlow();
    return e;
  }

  spawnVehicle(kind) {
    if (kind === 'mortar') { this.spawnMortarTeam(); return; }
    if (kind === 'sniper') { this.teams.push(new SniperTeam(this)); return; }
    if (kind === 'mgnest') { this.teams.push(new MGNest(this)); return; }
    if (kind === 'dogs') {
      const target = this.pickStation(new THREE.Vector3((Math.random() - 0.5) * 60, 0, 0), 20);
      const pack = releasePack(this, 2 + Math.floor(Math.random() * (this.wave >= 6 ? 3 : 2)), target);
      this.dogs.push(...pack);
      this.hud.banner('ATTACK DOGS!', 1.8);
      this.audio.bark(pack[0].pos.distanceTo(this.playerPos), this.panOf(pack[0].pos), 1);
      this.radio.spot('dogs', pack[0].pos);
      return;
    }
    const target = this.pickStation(new THREE.Vector3((Math.random() - 0.5) * 60, 0, 0), 20);
    const x = THREE.MathUtils.clamp(target.pos.x + (Math.random() - 0.5) * 40, -55, 55);
    if (kind === 'jeep') {
      const j = new Jeep(this, x, target);
      for (const seat of j.seats) {
        if (seat.role === 'passenger' && seat.x < 0 && seat.z < 0 && Math.random() < 0.4) continue; // not always full
        this.spawnEnemy({ ride: { vehicle: j, seat }, x: j.pos.x, z: j.pos.z });
      }
      this.vehicles.push(j);
      this.radio.spot('jeep', j.pos);
    } else if (kind === 'tank' || kind === 'flametank') {
      const flame = kind === 'flametank';
      const tk = flame ? new FlameTank(this, x, target) : new Tank(this, x, target);
      this.vehicles.push(tk);
      this.radio.spot('tank', tk.pos);
      this.hud.banner(flame ? 'FLAME TANK!' : 'ENEMY ARMOR!', 2.2);
      this.spotCall('shoutArmor', tk.pos);
      if (!this.armourHint) { this.armourHint = true; this.notify('Bullets bounce off: hit the driver\'s visor or call artillery', 'info'); }
      if (this.arty <= 0) { this.arty = 1; this.notify('Battery ready: 1 artillery strike', 'good'); }
    }
  }

  /** Two-man mortar team: runs to a firing spot well out in the field and lobs rounds at a nest. */
  spawnMortarTeam() {
    const target = this.pickStation(new THREE.Vector3((Math.random() - 0.5) * 60, 0, 0), 20);
    const spot = new THREE.Vector3(THREE.MathUtils.clamp(target.pos.x + (Math.random() - 0.5) * 40, -60, 60), 0, -68 - Math.random() * 18);
    spot.y = heightAt(spot.x, spot.z);
    const P = this.mortarParts;
    const tube = new THREE.Group();
    tube.add(new THREE.Mesh(P.plate, P.mat));
    const barrel = new THREE.Mesh(P.tube, P.mat); barrel.position.set(0, 0.42, 0.2); barrel.rotation.x = 0.75; tube.add(barrel);
    for (const sx of [-0.18, 0.18]) { const l = new THREE.Mesh(P.leg, P.mat); l.position.set(sx, 0.3, 0.5); l.rotation.set(-0.35, 0, sx); tube.add(l); }
    const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.85, 0.57); tube.add(muzzle);
    tube.position.copy(spot);
    tube.rotation.y = Math.atan2(target.pos.x - spot.x, target.pos.z - spot.z);
    tube.visible = false;
    this.scene.add(tube);
    const team = { kind: 'mortar', spot, tube, muzzle, target, members: [], deployed: false, withdrawn: false, done: false, fireT: 4, shots: 0, shotTarget: null };
    const fwd = new THREE.Vector3(Math.sin(tube.rotation.y), 0, Math.cos(tube.rotation.y)), side = new THREE.Vector3(fwd.z, 0, -fwd.x);
    const posts = [spot.clone().addScaledVector(fwd, -0.6).addScaledVector(side, 0.45), spot.clone().addScaledVector(fwd, -0.2).addScaledVector(side, -0.75)];
    posts.forEach((post, i) => {
      const e = this.spawnEnemy({ medic: false, weapon: 'none', x: spot.x + (i - 0.5) * 2, z: -110 - Math.random() * 4 });
      e.team = team; e.teamRole = i === 0 ? 'gunner' : 'loader'; e.post = post; e.target = target;
      e.state = 'mortarRun'; e.loadT = 0;
      team.members.push(e);
    });
    this.mortars.push(team);
  }

  updateMortars(dt) {
    for (const t of this.mortars) {
      if (t.done) continue;
      const members = t.members.filter((e) => e.alive && e.team === t);
      if (!members.length) { t.done = true; continue; }
      const crew = members.filter((e) => e.state === 'mortarCrew');
      if (!t.deployed) {
        if (crew.length && crew.length === members.length) {
          t.deployed = true; t.tube.visible = true;
          this.radio.spot('mortar', t.spot);
        }
        continue;
      }
      if (t.withdrawn || !crew.length) continue;
      if (t.target.overrun) t.target = this.pickStation(t.spot);
      // Lay the tube on the target; heavy fire nearby keeps the crew's heads down.
      t.tube.rotation.y += Math.atan2(Math.sin(Math.atan2(t.target.pos.x - t.spot.x, t.target.pos.z - t.spot.z) - t.tube.rotation.y),
        Math.cos(Math.atan2(t.target.pos.x - t.spot.x, t.target.pos.z - t.spot.z) - t.tube.rotation.y)) * Math.min(1, dt);
      const pinned = crew.some((e) => e.suppress > 1.6);
      t.fireT -= dt * (pinned ? 0.25 : 1);
      if (t.fireT > 0) continue;
      t.fireT = crew.length >= 2 ? 5 + Math.random() * 2.5 : 9 + Math.random() * 3; // one man alone is slow
      for (const e of crew) if (e.teamRole === 'loader' || crew.length === 1) e.loadT = 0.6;
      t.muzzle.getWorldPosition(_v);
      for (let i = 0; i < 6; i++) this.particles.smoke.spawn(_v, { x: (Math.random() - 0.5), y: 1.5 + Math.random(), z: (Math.random() - 0.5) }, 0.35, 0xa8a49a, 2.5);
      this.particles.fire.spawn(_v, { x: 0, y: 2, z: 0 }, 0.25, 0xffc060, 0.08);
      this.audio.mortarThump(_v.distanceTo(this.playerPos), this.panOf(_v));
      // Ranging in: the first bombs fall wide; poor visibility makes them slower to find the nest.
      if (t.shotTarget !== t.target) { t.shotTarget = t.target; t.shots = 0; }
      const err = Math.max(1.4, 14 * Math.pow(0.62, t.shots++)) * (0.6 + Math.random() * 0.6) * (1 + (1 - this.weather.visibility) * 0.8);
      const a = Math.random() * Math.PI * 2;
      const p = new THREE.Vector3(t.target.pos.x + Math.cos(a) * err, 0, t.target.pos.z + Math.sin(a) * err);
      // A mortar bomb goes high and hangs in the air: the wind takes it furthest of all.
      this.shells.push({ pos: this.windDrift(p, 9), t: 5.5 + Math.random(), r: 4.5, p: 8, whistle: true });
    }
  }

  /** Weather and time of day for the next wave. */
  pickConditions(w) {
    let kind, tod;
    if (this.mode === 'campaign') {
      const spec = this.mission.waves[this.missionWave];
      if (!spec) return;
      kind = spec.w; tod = spec.tod || (spec.night ? 'night' : 'day');
    } else {
      tod = this.endless.tod === 'random' ? this.randomTod(w) : this.endless.tod;
      if (this.endless.weather !== 'random') kind = this.endless.weather;
      else {
        // Endless: each map has its own kind of weather.
        const pool = MAP.weather;
        kind = w < 2 ? pool[0] : pool[(Math.random() * pool.length) | 0];
      }
    }
    this.weather.set(kind, tod);
    const label = this.weather.label();
    this.notify(`Next wave: ${label ? label.toLowerCase() : 'clear'}`, tod === 'night' ? 'warn' : 'info');
  }

  spawnPlane() {
    const pool = this.stations.filter((st) => !st.overrun);
    const target = Math.random() < 0.45 ? this.station : pool[(Math.random() * pool.length) | 0];
    // From the third wave most aircraft carry a stick of bombs, bigger as the war goes on.
    const w = this.wave, bombs = w >= 3 && Math.random() < Math.min(0.9, 0.5 + (w - 3) * 0.08) ? 2 + Math.min(2, Math.floor((w - 3) / 3)) : 0;
    // In the Pacific some come down on the guns themselves (`kamikaze`: the chance each one does).
    const kamikaze = Math.random() < (this.diff?.kamikaze || 0);
    this.planes.push(new Plane(this, target, bombs, { kamikaze }));
    this.hud.banner(kamikaze ? 'KAMIKAZE!' : 'AIRCRAFT!', 1.6);
  }

  dropBomb(pos, vel) {
    const mesh = new THREE.Mesh(this.bombGeo, this.grenadeMat);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.bombs.push({ mesh, vel });
    // How long it will fall, and roughly where it will land: the whistle ends as it hits.
    const h = Math.max(0.5, pos.y - Math.max(heightAt(pos.x, pos.z), waterLevel(pos.x, pos.z)));
    const tf = (vel.y + Math.sqrt(vel.y * vel.y + 2 * 9.8 * h)) / 9.8;
    const land = _v3.set(pos.x + vel.x * tf, pos.y, pos.z + vel.z * tf);
    const dl = Math.hypot(land.x - this.playerPos.x, land.z - this.playerPos.z);
    if (dl < 140 && !this.audio.fallWhistle(tf, dl, this.panOf(land))) this.audio.bombWhistle();
  }

  endWave(early = false) {
    // The last man of the attack down: "Enemy troops eliminated."
    if (!early && !this.enemies.some((e) => e.alive && !e.isMedic)) this.radio.voCue('wave_cleared');
    if (this.mode === 'campaign' && this.missionWave >= this.mission.waves.length) { this.missionComplete(); return; }
    this.inBreak = true; this.breakTimer = this.difficulty(this.wave + 1).breakT;
    // Stragglers still out there: the next wave isn't far behind them.
    if (early) this.breakTimer = Math.min(this.breakTimer, 6);
    this.radio.lull();
    if (this.restoreBags()) this.notify('Sandbags rebuilt', 'good');
    this.pickConditions(this.wave + 1);
    // Crews that pulled out took their tubes; keep a few abandoned ones as wreckage.
    for (const m of this.mortars) if (m.withdrawn) this.scene.remove(m.tube);
    this.mortars = this.mortars.filter((m) => !m.withdrawn);
    while (this.mortars.length > 5) this.scene.remove(this.mortars.shift().tube);
    // Snipers leave nothing behind; a silenced gun pit stays out there (a couple at most).
    for (const t of this.teams) if (t.kind === 'sniper' || t.withdrawn) t.dispose();
    this.teams = this.teams.filter((t) => t.kind === 'mg' && !t.withdrawn);
    while (this.teams.length > 2) this.teams.shift().dispose();
    this.health = Math.min(100, this.health + 25);
    if (!(this.mode === 'campaign' && this.mission.artyRation)) this.arty = Math.min(ARTY_BANK, this.arty + 1);
    else if (this.arty <= 0) this.notify('Artillery rationed: no rounds to spare', 'warn');
    this.air.waveWon(this.wave);
    this.score += 500 * this.wave;
    this.hud.banner(early ? `WAVE ${this.wave} BROKEN · NEXT WAVE COMING` : `WAVE ${this.wave} REPELLED`, 3);
    // Reinforcements: lost nests are retaken and dead gunners replaced by green recruits.
    for (const st of this.stations) {
      if (st.overrun) { st.overrun = false; st.repairGun(); this.notify(`${st.name} retaken`, 'good'); }
      if (!st.crew.alive) st.reliefT = 0; // a replacement sets off from the rear straight away
      else st.crew.hp = Math.min(st.crew.maxHp, st.crew.hp + 30);
    }
    // More riflemen come up from the rear to fill gaps in the line.
    if (this.opts.squad !== false && !MAP.noSquad) {
      const need = squadSize(this.wave + 1) - this.squad.filter((r) => r.alive).length;
      for (let i = 0; i < need; i++) this.squad.push(new Rifleman(this, true));
      if (need > 0) this.notify(need === 1 ? 'A rifleman is moving up' : `${need} riflemen moving up`, 'good');
    }
  }

  // ------------------------------------------------------------ main update
  /** The wave in progress: groups of men, vehicles, aircraft and the wave's end. */
  updateWaves(dt) {
    if (this.inBreak) {
      this.breakTimer -= dt;
      // The lull before the next one: down the line, "Watch the line!"
      if (this.wave >= 1 && !this.watchCalled && this.breakTimer <= 8 && !this.over) {
        this.watchCalled = true;
        const ours = this.stations.filter((st) => st.crew?.alive && !st.overrun), st = ours[(Math.random() * ours.length) | 0];
        if (st) this.radio.soon(0.3, 'line', 'Watch', st);
      }
      if (this.breakTimer <= 0) this.startWave();
    } else {
      this.spawnTimer -= dt;
      const alive = this.enemies.filter((e) => e.alive).length + this.dogs.filter((d) => d.alive).length;
      const D = this.diff || this.difficulty(Math.max(1, this.wave));
      // The infantry come on a platoon section at a time: groups of 10-15 men from one part
      // of the field, spread out a little. The last few left over join the final group.
      const gMin = D.groupMin || 10, gMax = D.groupMax || 15;
      if (!this.nextGroup) {
        const left = this.toSpawn;
        this.nextGroup = left <= gMax ? left : left < 2 * gMin ? Math.ceil(left / 2)
          : gMin + ((Math.random() * (Math.min(gMax, left - gMin) - gMin + 1)) | 0);
      }
      const n = Math.min(this.toSpawn, this.nextGroup);
      if (this.toSpawn > 0 && this.spawnTimer <= 0 && alive + Math.min(n, gMin) <= D.maxAlive) {
        const x = (Math.random() - 0.5) * 100, z = -95 - Math.random() * 20;
        for (let i = 0; i < n; i++) this.spawnEnemy({ x: x + (Math.random() - 0.5) * (8 + n * 1.2), z: z - Math.random() * (5 + n * 0.7) });
        this.toSpawn -= n; this.nextGroup = 0;
        this.radio.group(n, { x, z: z + 20 });
        this.spawnTimer = (D.groupGap || 10) * (0.8 + Math.random() * 0.5);
      }
      for (const q of this.vq) if ((q.t -= dt) <= 0) this.spawnVehicle(q.kind);
      this.vq = this.vq.filter((q) => q.t > 0);
      if ((this.navalT -= dt) <= 0) {
        if (this.support === 'rockets') this.navalT = this.rocketSalvo() ? 38 + Math.random() * 16 : 5;
        else this.navalT = this.navalSalvo() ? 22 + Math.random() * 14 : 4;
      }
      this.planeT -= dt;
      if (this.planeT <= 0) { this.planeT = (this.diff ? this.diff.planeGap : 40) + Math.random() * 25; this.spawnPlane(); }
      // An air raid (`raid`: aircraft in the wave): they come in one after another, and the
      // wave isn't over until the last of them is down or gone.
      if (this.raidLeft > 0 && (this.raidT -= dt) <= 0) {
        this.raidLeft--; this.raidT = (this.diff.raidGap || 9) * (0.6 + Math.random() * 0.8);
        this.spawnPlane();
      }
      const armour = this.vehicles.filter((v) => v.alive && v.kind === 'tank');
      // Men still pressing the attack: not medics or support teams, and not those falling back.
      const fighters = this.enemies.filter((e) => e.alive && !e.isMedic && !e.team && !e.retreat);
      const fighting = fighters.length + this.dogs.filter((d) => d.alive).length;
      const committed = this.toSpawn === 0 && this.vq.length === 0 && this.paras.t === Infinity && !this.paras.inAir().length && !this.gliders.pending()
        && !(this.raidLeft > 0 || (this.raid && this.planes.some((p) => !p.done)));
      const lastWave = this.mode === 'campaign' && this.missionWave >= this.mission.waves.length;
      this.updateMorale(dt, fighters, committed);
      // Armour and mortars won't sit out there alone once the infantry attack has failed.
      if (committed && fighting < 3) {
        for (const t of armour) t.withdraw();
        for (const m of this.mortars) if (!m.withdrawn && !m.done) { m.withdrawn = true; if (m.deployed) this.notify('Enemy mortar pulling out', 'good'); }
        for (const t of this.teams) if (!t.withdrawn && !t.done) t.withdrawn = true;
      }
      const tanksIn = armour.filter((t) => !t.withdrawing).length;
      if (committed && alive === 0 && armour.length === 0) this.endWave();
      // To keep the action going, the next wave comes on while the last two or three
      // stragglers of this one are still out there (they fight on into the next).
      else if (committed && fighting < 3 && tanksIn === 0 && !lastWave) this.endWave(true);
      // The last wave of a battle: one or two men stuck out there, going nowhere, don't hold
      // up the victory.
      else if (committed && lastWave && fighting < 3 && tanksIn === 0) {
        let moved = false;
        for (const e of fighters) {
          if (!e.stuckAt) e.stuckAt = e.pos.clone();
          else if (e.stuckAt.distanceToSquared(e.pos) > 2.25) { e.stuckAt.copy(e.pos); moved = true; }
        }
        this.stuckT = moved ? 0 : this.stuckT + dt;
        if (this.stuckT > 15 || fighting === 0) {
          if (fighting) this.notify(fighting === 1 ? 'The last man out there is pinned down: the position is held' : 'The last two out there are pinned down: the position is held', 'good');
          this.endWave();
        }
      }
    }
  }
}
