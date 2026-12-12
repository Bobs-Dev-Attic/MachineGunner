import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { ARCADE_DEFAULTS } from './options.js';
import { ARCADE_LEVELS, waveDifficulty } from './difficulty.js';
import { DepthOfField } from './dof.js';
import { FLORA, createEnvironment, floraFor, seasonOf, WIRE_LINES } from './environment.js';
import { createTerrain, heightAt, MAPS, NEST, setMap, MAP, raycastTerrain, waterLevel, scorch, addCrater, clearFreshCraters, onBridge } from './terrain.js';
import { GROUP, LOOK, Ragdoll } from './soldier.js';
import { createWater } from './water.js';
import { RainFX } from './rainfx.js';
import { Tracks } from './tracks.js';
import { Particles } from './particles.js';
import { Markers } from './markers.js';
import { Blood } from './blood.js';
import { WallMarks } from './marks.js';
import { Casings } from './casings.js';
import { Weather } from './weather.js';
import { Radio } from './radio.js';
import { buildGun } from './gun.js';
import { createStations, crewLabel, soakHeat, climate, SOAK_PER_SHOT, soakCool, SOAK_DRAIN } from './stations.js';
import { TracerGlow } from './tracerglow.js';
import { BoomLights } from './boomlight.js';
import { Searchlights } from './searchlights.js';
import { HouseFires } from './housefire.js';
import { EnemyArtillery } from './enemyarty.js';
import { DeathCam } from './deathcam.js';
import { BattleIntro } from './intro.js';
import { Cover } from './cover.js';
import { Paradrops } from './paras.js';
import { Gliders } from './gliders.js';
import { Impacts } from './impacts.js';
import { SkyWar } from './skywar.js';
import { FarBattle } from './farbattle.js';
import { OurLine } from './ourline.js';
import { Litter } from './litter.js';
import { Objective } from './objective.js';
import { AirSupport } from './airsupport.js';
import { Officers } from './officers.js';
import { _shA, _shB, _shX, _shC, _shZ, _shY, _v, _v2, _q, _v3, _dir, raycaster, _m } from './scratch.js';
const _sb = new THREE.Vector3();
const RUBBLE_GEO = new THREE.IcosahedronGeometry(1, 0).scale(1, 0.55, 1).translate(0, -0.15, 0);
import { MISSIONS } from './campaign.js';
import { BELT, ARCADE_ARTY, RELOAD_TIME, YAW_LIMIT, PITCH_MIN, PITCH_MAX, RELOAD_LOADER, SWITCH_TIME, NEST_GUARD, ARTY_HELD, FLARES_HELD, MAX_FIRES, HEAT_PER_SHOT, MAX_CORPSES, COOL_RATE, FIRE_RATE } from './rules.js';
import { squadSize, Rifleman } from './squad.js';
import { getNumber, setItem } from './storage.js';
import { ReliefRunner } from './relief.js';
import { LightPool } from './lightpool.js';
import { EnemyAI } from './enemyai.js';
import { Waves } from './waves.js';
import { Artillery } from './artillery.js';

// One list of the arcade rules and their defaults: options.js.
export { ARCADE_DEFAULTS, ARCADE_LEVELS };

export class Game {
  constructor(renderer, audio, hud) {
    this.renderer = renderer; this.audio = audio; this.hud = hud;
    this.dof = new DepthOfField(renderer);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, 1, 0.03, 320);

    // ---- physics
    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    // Fewer solver passes on phones: ragdolls and wrecks settle a touch softer, at about half the
    // physics cost.
    this.world.solver.iterations = matchMedia('(pointer: coarse)').matches ? 6 : 10;
    this.groundMat = new CANNON.Material('ground');
    this.bodyMat = new CANNON.Material('body');
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.groundMat, this.bodyMat, { friction: 0.7, restitution: 0.05 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.bodyMat, this.bodyMat, { friction: 0.5, restitution: 0.05 }));
    this.world.defaultContactMaterial.friction = 0.6;

    this.mapId = 'fields'; this.mapKey = 'fields|' + JSON.stringify(FLORA);
    this.mode = 'endless'; this.mission = null; this.missionIdx = -1; this.missionWave = 0;
    this.endless = { weather: 'random', tod: 'day', fog: 'auto' };
    // shake 0..1 (camera shake), calm (fewer, dimmer flashes), gore (blood and torn limbs): Options.
    this.opts = { dogs: true, arcade: { ...ARCADE_DEFAULTS }, shake: 1, calm: false, gore: true };
    this.dogs = []; this.runners = []; this.squad = [];
    this.terrain = createTerrain(this.scene, this.world, this.groundMat);
    // Ground bodies belong to the GROUND collision group.
    for (const b of this.world.bodies) { b.collisionFilterGroup = GROUP.GROUND; b.collisionFilterMask = GROUP.RAGDOLL | GROUP.DEBRIS; }
    this.env = createEnvironment(this.scene, this.world, this.groundMat);
    for (const b of this.world.bodies) { b.collisionFilterGroup = GROUP.GROUND; b.collisionFilterMask = GROUP.RAGDOLL | GROUP.DEBRIS; }
    this.water = createWater(this.scene);
    this.rainfx = new RainFX(this);
    this.tracks = new Tracks(this);
    this.wind = new THREE.Vector3(1.1, 0, 0.35);
    this.particles = new Particles(this.scene, this.wind);
    this.markers = new Markers(this);
    // Every wound also marks the ground.
    this.blood = new Blood(this);
    this.particles.onBlood = (pos, dir) => this.blood.spatter(pos, dir);
    this.marks = new WallMarks(this);
    this.casings = new Casings(this);
    this.weather = new Weather(this);
    this.mortars = [];
    this.teams = []; // snipers and machine-gun nests
    this.radio = new Radio(this);
    // Mortar tube: base plate, angled tube and bipod.
    const mm = new THREE.MeshLambertMaterial({ color: 0x2c2d28, flatShading: true });
    this.mortarParts = { plate: new THREE.BoxGeometry(0.5, 0.06, 0.5), tube: new THREE.CylinderGeometry(0.045, 0.05, 1.1, 7), leg: new THREE.BoxGeometry(0.025, 0.7, 0.025), mat: mm };
    this.fires = [];

    // Distant artillery flashes on the horizon.
    this.horizonFlash = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshBasicMaterial({ color: 0xffb070, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.horizonFlash.visible = false;
    this.scene.add(this.horizonFlash);
    // Ambient orange light that pulses when flames are close.
    this.flameLight = new THREE.PointLight(0xff7a2a, 0, 25, 2);
    this.flameLight.position.set(0, heightAt(0, 0) + 1.5, -4); // moved to the player's nest
    this.scene.add(this.flameLight);

    // ---- gun rig: yaw -> pitch -> (gun, camera)
    const g0 = heightAt(0, 0);
    this.yawObj = new THREE.Object3D();
    this.yawObj.position.set(0, g0 + 1.02, -0.45);
    this.pitchObj = new THREE.Object3D();
    this.yawObj.add(this.pitchObj);
    this.scene.add(this.yawObj);
    this.gun = buildGun();
    this.pitchObj.add(this.gun.group);
    this.gunBase = new THREE.Vector3(0.17, -0.1, -0.1);
    this.gunAds = new THREE.Vector3(0, 0.07, -0.05);
    this.gunPos = new THREE.Vector3();
    this.gun.group.position.copy(this.gunBase);
    this.camBase = new THREE.Vector3(0, 0.2, 0.68);
    this.camera.position.copy(this.camBase);
    this.pitchObj.add(this.camera);
    this.playerPos = new THREE.Vector3(0, g0 + 1.1, 0);
    this.stations = createStations(this);
    this.wreckProps = [];
    this.vehicles = []; this.planes = []; this.bombs = [];
    this.feedT = 0;
    this.bombGeo = new THREE.CylinderGeometry(0.16, 0.12, 1.1, 6); this.bombGeo.rotateX(Math.PI / 2);

    // Tracer pool (each with a glow that shows up at night)
    this.tracerGlow = new TracerGlow(this.scene);
    this.tracers = [];
    const tracerGeo = new THREE.BoxGeometry(0.035, 0.035, 2.6);
    const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffc46b });
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(tracerGeo, tracerMat);
      m.visible = false; this.scene.add(m);
      const t = { mesh: m, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0, len: 0, active: false };
      this.tracerGlow.attach(t, false);
      this.tracers.push(t);
    }
    // Incoming fire: pale green tracers that streak toward (and past) the guns.
    this.etracers = [];
    const etGeo = new THREE.BoxGeometry(0.05, 0.05, 3.2);
    const etMat = new THREE.MeshBasicMaterial({ color: 0xc8ffa0, fog: false });
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(etGeo, etMat);
      m.visible = false; this.scene.add(m);
      const t = { mesh: m, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0, len: 0, active: false, whizzed: false };
      this.tracerGlow.attach(t, true);
      this.etracers.push(t);
    }
    this.gibs = []; // severed limbs trailing blood
    this.fovPunch = 0;
    // Light from blasts (and the fires they leave) on the ground round them, strongest at night.
    this.booms = new BoomLights(this);
    // Searchlights on the flanks of our line, sweeping the field at night.
    this.searchlights = new Searchlights(this);
    // Buildings set alight by shellfire, lighting the field at night.
    this.houseFires = new HouseFires(this);
    // The enemy's guns, shelling our line from the second wave on.
    this.enemyArty = new EnemyArtillery(this);
    this.deathCam = new DeathCam(this);
    this.intro = new BattleIntro(this);
    this.cover = new Cover(this);
    this.paras = new Paradrops(this);
    this.gliders = new Gliders(this);
    this.impacts = new Impacts(this);
    this.skyWar = new SkyWar(this);
    this.farBattle = new FarBattle(this);
    this.ourLine = new OurLine(this); this.ourLine.build();
    this.litter = new Litter(this); this.litter.build();
    this.objective = new Objective(this);
    this.air = new AirSupport(this);
    this.officers = new Officers(this);
    // The battle's subsystems, in update order. Each has update(dt); those with reset() are reset
    // for every new battle (Objective is built from the mission instead, in reset()).
    this.systems = [this.radio, this.tracks, this.blood, this.marks, this.casings, this.markers,
      this.booms, this.searchlights, this.houseFires, this.enemyArty, this.cover, this.paras, this.gliders,
      this.impacts, this.skyWar, this.farBattle, this.ourLine, this.litter, this.objective, this.air, this.officers];
    // Muzzle flash light for each of the other nests' guns, so at night their bursts light up
    // their sandbags and the ground round them. A fixed set: the light count never changes.
    this.nestLights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffb060, 0, 20, 1); this.scene.add(l); return l; });

    this.grenadeGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.3, 5);
    this.grenadeMat = new THREE.MeshLambertMaterial({ color: 0x3a3a2a, flatShading: true });

    this.reset();
  }

  /** Replace the terrain and scenery with another map (between games). */
  loadMap(id) {
    if (!MAPS[id]) id = 'fields';
    // The same map is rebuilt when its trees change (another campaign's species or season).
    const key = id + '|' + JSON.stringify(FLORA) + '|' + NEST.style;
    if (this.mapKey === key) return;
    this.mapId = id; this.mapKey = key;
    this.scene.remove(this.terrain);
    this.world.removeBody(this.terrain.userData.body);
    this.terrain.geometry.dispose(); this.terrain.material.dispose();
    this.rebuildHouses(); // its rubble and stumps go with it
    this.env.dispose();
    setMap(id);
    this.terrain = createTerrain(this.scene, this.world, this.groundMat);
    this.env = createEnvironment(this.scene, this.world, this.groundMat);
    this.ourLine.build();
    this.litter.build();
    this.water.dispose();
    this.water = createWater(this.scene);
    this.rainfx.rebuild();
    this.tracks.clear(); this.blood.clear(); this.marks.clear(); this.casings.clear(); this.booms.clear();
    for (const b of [this.terrain.userData.body, ...this.env.bodies]) { b.collisionFilterGroup = GROUP.GROUND; b.collisionFilterMask = GROUP.RAGDOLL | GROUP.DEBRIS; }
    for (const st of this.stations) st.place();
    this.searchlights.place(); this.houseFires.reset();
    this.particles.dirtC = { desert: [0xa88b5a, 0xc2a46e], forest: [0x6e675a, 0xdfe3e2], town: [0x5f5b52, 0x7a756a], battleship: [0x5e5a50, 0x6c675b], island: [0x5a4a30, 0x8a7a58] }[id] || [0x3d3222, 0x55462f];
  }

  /** Hot air wavering over the barrel: a box of it standing on the jacket, for the post pass. */
  heatShimmer() {
    const k = THREE.MathUtils.smoothstep(this.heat, 0.22, 0.75) * (this.switchT > 0 ? 0 : 1);
    this.dof.shimmer = k;
    if (k <= 0.01) return;
    const gn = this.gun;
    gn.group.updateMatrixWorld(true);
    const A = gn.vents[0].getWorldPosition(_shA), B = gn.muzzle.getWorldPosition(_shB);
    const ax = _shX.subVectors(B, A), len = ax.length();
    ax.normalize();
    A.addScaledVector(ax, -0.08);                       // the jacket runs a little behind the first vent
    const half = (len + 0.08) / 2, H = 0.28 + this.heat * 0.3, W = 0.07;
    const c = _shC.addVectors(A, B).multiplyScalar(0.5); c.y += H / 2 + 0.025;
    _shZ.crossVectors(ax, _shY.set(0, 1, 0)).normalize();
    this.dof.shimBox.makeBasis(ax.multiplyScalar(half), _shY.multiplyScalar(H / 2), _shZ.multiplyScalar(W)).setPosition(c);
  }

  /** How dark it is for muzzle flashes to show up: 0 by day, some at dawn and dusk, 1 at night. */
  nightDark() {
    const c = this.weather.cur;
    return Math.min(1, c.night + c.gold * 0.3 + (1 - c.night) * c.cover * 0.15);
  }

  /** Start a campaign mission (index into MISSIONS) or endless mode (null). */
  setMode(missionIdx, endlessOpts) {
    // Arcade rules can go with an open battlefield or with a historical battle.
    this.arcadeOn = !!(endlessOpts && endlessOpts.arcade);
    if (missionIdx == null) {
      this.mission = null; this.missionIdx = -1;
      if (endlessOpts) this.endless = { ...this.endless, ...endlessOpts };
      this.mode = this.endless.arcade ? 'arcade' : 'endless';
      this.arcadeOn = this.mode === 'arcade';
      const map = this.endless.map || 'fields';
      FLORA.mix = null; FLORA.season = map === 'forest' ? 'winter' : 'summer'; FLORA.snow = map === 'forest';
      NEST.style = null; // the map's own nests
      this.loadMap(map);
    } else {
      this.mode = 'campaign'; this.missionIdx = missionIdx; this.mission = MISSIONS[missionIdx];
      // The trees of the place and season: birch and pine in Russia, olive and cypress in Italy,
      // bare oaks in the Ardennes winter, maples turning in a Volga autumn.
      const m = this.mission;
      FLORA.mix = m.flora || floraFor(m.camp, m.map);
      FLORA.season = m.winter ? 'winter' : seasonOf(m.place);
      FLORA.snow = !!m.winter;
      NEST.style = m.nest || null; // how this battle's nests were built (terrain.js)
      this.loadMap(m.map);
    }
    // Winter kit for a winter battle (and on the snowbound forest map).
    LOOK.winter = !!(this.mission && this.mission.winter) || (!this.mission && (this.endless.map || 'fields') === 'forest');
    // British airborne kit on our side for an airborne battle (and on the canal map).
    // Whose army is on each side (`kit`, `foe`): British airborne on the canal, the Red Army in
    // Stalingrad, our own men otherwise. Their enemy at Stalingrad had few snow smocks.
    const m = this.mission, map = m ? m.map : this.endless.map || 'fields';
    LOOK.kit = m ? m.kit || (m.airborne ? 'airborne' : m.soviet ? 'soviet' : 'us') : map === 'canal' ? 'airborne' : map === 'ruins' ? 'soviet' : 'us';
    LOOK.airborne = LOOK.kit === 'airborne'; LOOK.soviet = LOOK.kit === 'soviet';
    LOOK.foe = this.missionFoe = m ? m.foe || 'german' : map === 'desert' ? 'afrika' : map === 'island' || map === 'battleship' ? 'japanese' : 'german';
    LOOK.desert = map === 'desert';
    LOOK.smocks = !(m && m.smocks === false);
  }

  /** "WAVE 3" in endless, "WAVE 2/4" in a mission. */
  get waveLabel() {
    if (this.mode === 'campaign') return `${this.arcadeOn ? 'ARCADE · ' : ''}WAVE ${Math.max(1, this.missionWave)}/${this.mission.waves.length}`;
    if (this.mode === 'arcade') return `ARCADE${this.opts.arcadeLevel && this.opts.arcadeLevel !== 'normal' ? ' ' + this.arcadeLevel.name : ''} · WAVE ${Math.max(1, this.wave)}`;
    return `WAVE ${Math.max(1, this.wave)}`;
  }

  /** An arcade toggle that is on (always false outside arcade mode). */
  cheat(name) { return !!this.arcadeOn && !!this.opts.arcade[name]; }

  /** How hard wave `w` hits (difficulty.js). */
  difficulty(w) {
    return waveDifficulty(w, { arcade: !!this.arcadeOn, level: this.arcadeLevel, ship: !!MAP.ship, island: MAP.id === 'island' });
  }

  /** Where the best score is kept: Arcade keeps one for each difficulty level. */
  get bestKey() {
    const lvl = this.opts.arcadeLevel || 'normal';
    return this.arcadeOn ? 'mg_best_arcade' + (lvl !== 'normal' ? '_' + lvl : '') : 'mg_best';
  }

  get arcadeLevel() { return ARCADE_LEVELS[this.opts.arcadeLevel] || ARCADE_LEVELS.normal; }

  reset() {
    clearFreshCraters(); // the same ground as the last battle, its shell holes filled in
    this.rebuildHouses();
    if (this.lightPool) this.lightPool.dirty = true; // the map's lights may have changed
    this.deathCam.stop(); if (this.intro.active) this.intro.finish(); this.audio.fadeTo(1, 0.4);
    this.rushCryT = 0; this.getEmT = 0; this.losses = []; this.lossCallT = 0; this.burstCallT = 0; this.trigT = 0; this.incomingCallT = 0; this.hitCallT = 0; this.spotCallT = {};
    for (const sys of this.systems) sys.reset?.();
    for (const d of this.dogs || []) d.dispose();
    for (const r of this.runners || []) r.dispose();
    this.runners = [];
    for (const r of this.squad || []) r.dispose();
    this.squad = [];
    for (const st of this.stations || []) st.reliefT = 12;
    this.dogs = []; this.dogWarned = false; this.mudWarned = false; this.artyCool = 0; this.artyReloadT = 0; this.flareT = 0; this.calmT = 0;
    for (const g of this.gibs || []) g.done = true;
    this.gibs = [];
    for (const t of [...this.etracers, ...this.tracers]) { t.active = false; t.mesh.visible = false; t.streak.visible = t.head.visible = false; }
    this.restoreBags();
    for (const e of this.enemies || []) this.scene.remove(e.rig.root);
    for (const r of this.ragdolls || []) r.dispose();
    for (const g of this.grenades || []) this.scene.remove(g.mesh);
    for (const w of this.looseWeapons || []) w.dispose();
    this.looseWeapons = [];
    for (const v of [...(this.vehicles || []), ...(this.planes || [])]) v.dispose();
    for (const b of this.bombs || []) this.scene.remove(b.mesh);
    this.vehicles = []; this.planes = []; this.bombs = []; this.wreckProps = [];
    this.vq = []; this.planeT = Infinity; this.navalT = Infinity; this.navalHint = false; this.medicT = 4; this.armourHint = false;
    for (const t of this.mortars || []) this.scene.remove(t.tube);
    this.mortars = [];
    for (const t of this.teams) t.dispose();
    this.teams = [];
    for (const f of this.weather.flares) { f.active = false; f.mesh.visible = false; f.glow.visible = false; f.chute.visible = false; f.light.intensity = 0; f.bright = 0; }
    this.won = false; this.missionWave = 0; this.diff = null;
    if (this.mode === 'campaign') {
      const w0 = this.mission.waves[0];
      this.weather.fogOpt = 'auto';
      this.weather.set(w0.w, w0.tod || (w0.night ? 'night' : 'day'), true);
    } else {
      const k = this.endless.weather === 'random' ? (MAP.weather[0] || 'clear') : this.endless.weather;
      this.weather.fogOpt = this.endless.fog || 'auto';
      this.weather.set(k, this.endless.tod === 'random' ? 'day' : this.endless.tod, true);
    }
    // Fresh crews of mixed quality: one old hand and one green replacement on the flanks.
    const flank = Math.random() < 0.5 ? [0.85, 0.12] : [0.12, 0.85];
    this.stations[0].reset(flank[0]); this.stations[2].reset(flank[1]); this.stations[1].reset(0.3 + Math.random() * 0.5);
    // A mission can name a crew after the men who held the place (`crew`: nest index -> [rank, name]).
    if (this.mode === 'campaign' && this.mission.crew) {
      for (const [i, [rank, name]] of Object.entries(this.mission.crew)) { const c = this.stations[i].crew; c.rank = rank; c.name = name; }
    }
    this.stationIdx = 1; this.station = this.stations[1]; this.switchT = 0;
    this.station.setPlayer(true);
    this.yawObj.position.copy(this.station.mount);
    this.playerPos.copy(this.station.aimPos);
    this.flameLight.position.set(this.station.pos.x, this.station.ground + 1.5, this.station.pos.z - 4);
    this.enemies = []; this.ragdolls = []; this.grenades = []; this.shells = []; this.fireMissions = []; this.smokeHoles = [];
    this.yaw = 0; this.pitch = -0.06;
    this.health = 100;
    this.ammo = BELT; this.reloading = 0;
    this.heat = 0; this.soak = 0; this.overheated = false; this.hotCalled = false;
    this.fireAcc = 0; this.shotCount = 0; this.sustained = 0;
    this.shake = 0;
    this.wave = this.mode === 'campaign' ? this.mission.level - 1 : 0; this.kills = 0; this.crewKills = 0; this.score = 0; this.headshots = 0;
    // Riflemen already in position along the line.
    if (this.opts.squad !== false && !MAP.noSquad) for (let i = 0; i < squadSize(this.wave + 1); i++) this.squad.push(new Rifleman(this));
    this.toSpawn = 0; this.spawnTimer = 0; this.breakTimer = 3; this.inBreak = true; this.raid = 0; this.raidLeft = 0;
    this.waveMen = 0; this.waveLost = 0; this.officerLost = false; this.armourLost = 0;
    this.fallBack = false; this.moraleT = 1; this.stuckT = 0; this.shock = 0;
    this.arty = this.cheat('infArty') ? ARCADE_ARTY : 1; this.ambientTimer = 8;
    this.time = 0; this.over = false; this.reloadTime = RELOAD_TIME;
    this.firing = false; this.zoom = false; this.zoomT = 0;
    // Gun recoil springs: z kick, muzzle climb (x), yaw (y) and roll (z).
    this.rec = { z: 0, vz: 0, x: 0, vx: 0, y: 0, vy: 0, r: 0, vr: 0, bolt: 0 };
    this.drift = new THREE.Vector2();   // wandering aim while holding the trigger
    this.beltFeed = 0; this.beltSway = new THREE.Vector2(); this.beltSwayV = new THREE.Vector2(); this.lastYaw = 0;
    this.heatSmokeAcc = 0; this.afterSmoke = 0; this.burstLen = 0; this.plumeLoad = 0;
    this.flameGlow = 0; this.horizonT = 3; this.screenT = 20;
    // Permanent fires on the wrecks; everything else burns out.
    this.fires = this.env.wrecks.map((p) => ({ pos: p.clone(), life: Infinity, scale: 1.4, plume: true, acc: 0, pacc: 0 }));
    // Tyres smouldering out in the field: a small flame and a column of black smoke.
    for (const p of this.litter.tyreFires) this.fires.push({ pos: p.clone(), life: Infinity, scale: 0.5, plume: true, acc: 0, pacc: 0 });
    // What this battle's line is protecting (objective.js), if anything.
    this.lossReason = null; this.groanT = 0; this.bleedT = 0; this.aaT = 0; this.ourPanicT = 0;
    this.objective.build(this.mode === 'campaign' ? this.mission.objective : null);
    this.hud.update(this);
  }

  // ------------------------------------------------------------ input hooks
  aim(dx, dy) {
    const fovScale = this.camera.fov / 68; // finer aim when zoomed
    // A heavy gun bucking under sustained fire is sluggish to steer.
    const heft = this.firing ? 1 - 0.35 * this.sustained : 1;
    dx *= heft; dy *= heft;
    this.yaw = THREE.MathUtils.clamp(this.yaw - dx * fovScale, -YAW_LIMIT, YAW_LIMIT);
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * fovScale, PITCH_MIN, PITCH_MAX);
  }
  toggleZoom(on) { this.zoom = on === undefined ? !this.zoom : on; }
  reload() {
    if (this.reloading > 0 || this.ammo === BELT || this.over || this.switchT > 0) return;
    // The nest's own crewman feeds the belt if he is still alive.
    this.reloadTime = this.cheat('fastReload') ? 0.6 : this.station.crew.alive ? RELOAD_LOADER : RELOAD_TIME;
    this.reloading = this.reloadTime;
    this.audio.reload(this.reloadTime);
    this.audio.shoutReload(this.station.crew.alive ? 1.5 : 0.6, this.station.crew.alive ? -0.3 : 0);
    this.radio.voReload(this.station);
  }

  /** Run to another nest. The gun state (belt, barrel heat) belongs to each gun. */
  switchStation(i) {
    if (this.over || this.switchT > 0) return;
    const to = this.stations[i];
    if (!to || to === this.station) return;
    if (to.overrun) { this.notify(`${to.name} is overrun`, 'bad'); return; }
    const from = this.station;
    Object.assign(from, { ammo: this.ammo, heat: this.heat, soak: this.soak, overheated: this.overheated, reloading: this.reloading > 0 ? 2 : 0 });
    from.yaw = this.yaw; from.pitch = this.pitch;
    from.setPlayer(false);
    this.ammo = to.reloading > 0 ? BELT : to.ammo; this.heat = to.heat; this.soak = to.soak || 0; this.overheated = to.overheated; this.reloading = 0;
    to.setPlayer(true);
    this.station = to; this.stationIdx = i;
    this.switchFrom = this.yawObj.position.clone(); this.switchT = SWITCH_TIME;
    this.firing = false; this.zoom = false; this.sustained = 0;
    this.yaw = THREE.MathUtils.clamp(to.yaw, -YAW_LIMIT, YAW_LIMIT); this.pitch = -0.06;
    const c = to.crew;
    this.hud.banner(to.name, 1.4);
    if (c.alive) this.notify(`${crewLabel(c)} loading for you`, 'info');
    else this.notify('Nobody left to load here', 'warn');
    this.flameLight.position.set(to.pos.x, to.ground + 1.5, to.pos.z - 4);
  }
  cycleStation(d) { this.switchStation((this.stationIdx + d + this.stations.length) % this.stations.length); }

  /** Nearest nest still in our hands, as seen from `pos` (enemies pick their objective with it). */
  pickStation(pos, jitter = 0) {
    let best = null, bd = Infinity;
    for (const st of this.stations) {
      if (st.overrun) continue;
      const d = Math.abs(st.pos.x - pos.x) + Math.abs(st.pos.z - pos.z) * 0.3 + Math.random() * jitter;
      if (d < bd) { bd = d; best = st; }
    }
    return best || this.station;
  }

  /** Damage to a nest: the player if he is there (his loader sometimes catches it), else its crew. */
  hitStation(st, n, burn = false, from = null) {
    // Gaps in the sandbags let more through; so does a thin, hasty nest, less a deep one or a pit.
    if (!burn) n = Math.round(n * (1 + (1 - st.cover) * 0.9) * (NEST_GUARD[st.site.nest] || 1));
    if (st.isPlayer) {
      if (st.crew.alive && !burn && Math.random() < 0.15) st.hurt(n);
      else this.damage(n, burn, from);
    } else st.hurt(n * (burn ? 1.3 : 1), burn ? 'burn' : 'shot');
  }

  notify(text, kind = 'info') { this.hud.notify(text, kind); }

  /** Where `pos` lies round the screen, as an angle: 0 straight ahead, +π/2 to the right. */
  screenBearing(pos) {
    _v.copy(pos).sub(this.camera.getWorldPosition(_v2)).applyQuaternion(_q.copy(this.camera.getWorldQuaternion(_q)).invert());
    return Math.atan2(_v.x, -_v.z);
  }

  /** Stereo pan of a world position relative to where the player is looking. */
  panOf(pos) {
    const dx = pos.x - this.playerPos.x, dz = pos.z - this.playerPos.z;
    const len = Math.hypot(dx, dz) || 1, a = this.station.facing + this.yaw;
    return THREE.MathUtils.clamp((dx * Math.cos(a) - dz * Math.sin(a)) / len, -1, 1);
  }

  /** A tracer from `from` to `to`. `bounce`: it may ricochet off whatever it hits. */
  spawnTracer(from, to, bounce = false) {
    const tr = this.tracers.find((t) => !t.active);
    if (!tr) return null;
    tr.from.copy(from); tr.to.copy(to); tr.t = 0; tr.len = tr.from.distanceTo(to); tr.active = true; tr.mesh.visible = true;
    tr.bounce = bounce && Math.random() < 0.3;
    return tr;
  }
  /** Where the player's gun is pointing on the ground (the sky: as far as a shell would reach). */
  aimPoint(out) {
    const cam = this.camera;
    cam.getWorldPosition(_v2);
    const dir = _v3.set(0, 0, -1).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion()));
    for (let d = 8; d <= 260; d += 2) {
      const x = _v2.x + dir.x * d, y = _v2.y + dir.y * d, z = _v2.z + dir.z * d;
      if (y <= heightAt(x, z)) return out.set(x, 0, z);
    }
    // Aimed above the horizon: the shells land out where the line of sight would come down.
    const flat = Math.hypot(dir.x, dir.z) || 1;
    return out.set(_v2.x + dir.x / flat * 170, 0, _v2.z + dir.z / flat * 170);
  }

  callAir() { this.air.call(); }

  /** Seconds the battery takes to make another strike ready (0: only the one earned each wave). */
  get artyReloadTime() {
    const T = this.opts.artyReload ?? 60;
    return T > 0 && this.mode === 'campaign' && this.mission && this.mission.artyRation ? T * 2 : T;
  }
  /** Seconds until the next strike is ready, or null if none is on the way. */
  get artyNext() {
    if (this.cheat('infArty')) return this.arty < ARCADE_ARTY ? Math.max(0, 4 - this.artyCool) : null;
    const T = this.artyReloadTime;
    if (T <= 0 || this.arty >= ARTY_HELD) return null;
    return Math.max(0, T - this.artyReloadT);
  }
  get flareReloadTime() { return this.opts.flareReload ?? 40; }
  /** Seconds until another flare is brought up, or null. */
  get flareNext() {
    const T = this.flareReloadTime;
    if (this.cheat('infFlares') || T <= 0 || this.weather.cur.night <= 0.5 || this.weather.flareStock >= FLARES_HELD) return null;
    return Math.max(0, T - this.flareT);
  }
  /** A vehicle sighted: the nest nearest its line of advance sees it first and yells
   *  (`shoutArmor`), and not again for the next one right behind it. */
  spotCall(kind, pos) {
    this.spotCallT ||= {};
    if (this.time < (this.spotCallT[kind] || 0)) return;
    this.spotCallT[kind] = this.time + 15;
    let st = null, bd = Infinity;
    for (const s of this.stations) { if (s.overrun || !s.crew.alive) continue; const d = Math.abs(s.pos.x - pos.x); if (d < bd) { bd = d; st = s; } }
    if (st) this.audio[kind](st.isPlayer ? 1.2 : st.pos.distanceTo(this.playerPos), st.isPlayer ? 0.35 : this.panOf(st.pos));
  }

  /** "Incoming!" from the nest nearest to where something is about to come down, if any
   *  nest is close enough to care; not more than one call every few seconds. */
  callIncoming(pos, reach = 28) {
    if (this.time < (this.incomingCallT || 0)) return;
    let best = null, bd = reach;
    for (const st of this.stations) {
      if (st.overrun || (!st.isPlayer && !st.crew.alive)) continue;
      const d = Math.hypot(st.pos.x - pos.x, st.pos.z - pos.z);
      if (d < bd) { bd = d; best = st; }
    }
    if (!best) return;
    this.incomingCallT = this.time + 4 + Math.random() * 3;
    const d = best.isPlayer ? (best.crew.alive ? 1.5 : 0.6) : best.pos.distanceTo(this.playerPos);
    this.audio.shoutIncoming(d, best.isPlayer ? (best.crew.alive ? 0.3 : 0) : this.panOf(best.pos));
  }

  /** The whole reload time the countdown is running down from. */
  get artyPeriod() { return this.cheat('infArty') ? 4 : this.artyReloadTime; }

  /** A flare has caught over `pos`: men on their feet in its light within `r` m hit the dirt
   *  (the bolder ones keep coming). */
  flareCaught(pos, r) {
    for (const e of this.enemies) {
      if (!e.alive || e.team || e.vehicle || e.isMedic) continue;
      if (!(e.state === 'advance' || e.state === 'aim' || e.state === 'kneel' || e.state === 'crouch')) continue;
      const d = Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z);
      if (d > r) continue;
      const courage = e.pers ? e.pers.courage : 0.5;
      if (Math.random() < (0.9 - courage * 0.45) * (1 - d / r * 0.4)) {
        e.state = 'fall'; e.stateT = 0.3 + Math.random() * 0.4;
      }
    }
  }

  fireFlare() {
    if (this.over || this.weather.flareStock <= 0) return;
    const dir = this.camera.getWorldDirection(_v2.set(0, 0, 0)).setY(0).normalize();
    const to = this.playerPos.clone().addScaledVector(dir, 75);
    if (this.weather.launchFlare(this.playerPos.clone().setY(this.playerPos.y + 0.5), to, true)) this.notify('Flare up', 'info');
  }

  /** A shot from a vehicle-mounted MG at a nest (tracer, hit roll, near-miss effects). */
  vehicleShot(veh, from, st, p, dmg) {
    from = from.clone();
    const hit = Math.random() < p * (0.75 + (1 - st.cover) * 0.7);
    if (Math.random() < 0.45) this.incomingTracer(from, st, hit);
    const d = from.distanceTo(this.playerPos);
    this.audio.rifle(d, this.panOf(from));
    const delay = from.distanceTo(st.pos) / 700;
    setTimeout(() => {
      if (this.over) return;
      if (hit) this.hitStation(st, dmg, false, from);
      else if (Math.random() < 0.45) this.bagHit(st, 1, from);
      else {
        if (st.isPlayer && Math.random() < 0.3) this.audio.whiz();
        const a = Math.PI + (Math.random() - 0.5) * 2;
        this.particles.dirt(new THREE.Vector3(st.pos.x + Math.sin(a) * 1.6, st.ground + 0.7 + Math.random() * 0.3, st.pos.z + Math.cos(a) * 1.6));
      }
    }, delay * 1000);
  }

  vehicleDestroyed(v, score, text) {
    this.score += score;
    // Losing armour shakes the infantry that were following it.
    if (v.kind === 'tank') { this.armourLost++; this.shock = Math.min(0.4, this.shock + 0.12); }
    if (score >= 500) this.hud.popup(text);
    else this.notify(text, 'good');
  }

  /** Enemy smoke screen: canisters land across no-man's land and pour out cover. */
  smokeScreen() {
    this.radio.voCue('smoke_screen');
    const z = -40 - Math.random() * 30;
    const n = 3 + ((Math.random() * 3) | 0);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 14 + (Math.random() - 0.5) * 6;
      this.addFire(new THREE.Vector3(x, heightAt(x, z), z + (Math.random() - 0.5) * 8), 16 + Math.random() * 6, 1, 'screen');
    }
    this.hud.banner('ENEMY SMOKE', 1.5);
  }

  /** How thick the smoke is at `p`, 0..1: the columns over fires and wrecks, drifting downwind
   *  as they rise and spreading, and smoke screens low over the field (a flare passing through
   *  one turns to a soft glow, weather.js). */
  smokeAt(p) {
    let best = 0;
    const w = this.wind;
    for (const f of this.fires) {
      const screen = f.kind === 'screen';
      if (!screen && !f.plume) continue;
      const h = p.y - f.pos.y, top = screen ? 10 : 45 * f.scale;
      if (h < 0 || h > top) continue;
      const cx = f.pos.x + (w ? w.x : 0) * h * 0.35, cz = f.pos.z + (w ? w.z : 0) * h * 0.35;
      const r = (screen ? 9 : 2.5 + h * 0.25) * f.scale;
      const d2 = ((p.x - cx) ** 2 + (p.z - cz) ** 2) / (r * r);
      if (d2 < 1) best = Math.max(best, (1 - d2) * (screen ? 0.9 : 0.7) * Math.min(1, f.life / 3) * (1 - h / top * 0.5) * (f.thinT > 0 ? 0.4 : 1));
    }
    // Torn open by a blast a moment ago: a hole that fills back in over a few seconds.
    for (const q of this.smokeHoles) {
      const d = Math.hypot(p.x - q.x, p.z - q.z) / q.r;
      if (d < 1 && p.y - q.y < 14) best *= 1 - (1 - d * d) * Math.min(1, q.t / q.life * 1.6);
    }
    return best;
  }

  /** How much smoke lies between `a` and `b`, 0 (clear) to 1 (nothing seen through it): sampled
   *  along the line; about six metres of the thick of it hides a man completely. */
  smokeBetween(a, b) {
    if (!this.fires.length) return 0;
    const L = a.distanceTo(b);
    if (L < 2) return 0;
    const n = Math.min(14, Math.max(4, Math.ceil(L / 6))), step = L / n;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      _sb.set(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u);
      sum += this.smokeAt(_sb) * step;
      if (sum > 6) return 1;
    }
    return sum / 6;
  }

  /** A shell's crater, where the ground can take one: not in the water, on the bridge, by a nest,
   *  under a tree, a house or a wall, or on the wire (all of those would be left in the air). */
  digCrater(pos, radius) {
    if (radius < 3.5 || MAP.ship || onBridge(pos.x, pos.z)) return; // grenades just scorch
    const r = THREE.MathUtils.clamp(radius * 0.36 + Math.random() * 0.4, 1.4, 3.2);
    const clear = r * 1.5 + 0.8;
    if (this.stations.some((st) => Math.hypot(st.pos.x - pos.x, st.pos.z - pos.z) < clear + 3)) return;
    if (this.env.trees.some((t) => Math.hypot(t.pos.x - pos.x, t.pos.z - pos.z) < clear + (t.alive ? 0 : 2.5))) return; // a log lies long
    if ((this.env.wrecks || []).some((w) => Math.hypot(w.x - pos.x, w.z - pos.z) < clear + 2.5)) return;
    if ((this.env.houses || []).some((h) => Math.hypot(h.x - pos.x, h.z - pos.z) < Math.max(h.L, h.W) * 0.6 + clear)) return;
    if ((this.env.walls || []).some((w) => Math.hypot(w.x - pos.x, w.z - pos.z) < clear + 4)) return;
    if (WIRE_LINES.some((z) => Math.abs(pos.z - z) < clear)) return;
    if (waterLevel(pos.x, pos.z) > heightAt(pos.x, pos.z) - 0.6) return;
    // (The attackers' cover list picks it up within a second: a fresh hole to dive into.)
    addCrater(pos.x, pos.z, r, 0.55 + Math.random() * 0.35 + (radius > 5 ? 0.2 : 0));
  }

  /** Where a round aimed at `p` really comes down after `flight` seconds in the air: blown
   *  downwind. The gunners allow for the wind they know about, not for the gusts, so a calm day
   *  costs a metre or two and a gale ten or more. Moves `p` and returns it. */
  windDrift(p, flight) {
    const ws = this.weather.windStrength || 1, k = (0.18 + (ws > 3 ? 0.14 : 0)) * (0.5 + Math.random() * 0.9);
    p.x += this.wind.x * flight * k; p.z += this.wind.z * flight * k;
    return p;
  }

  /** Shellfire on the buildings: each piece of wall near the burst takes a share of it (a shell's
   *  worth, not a grenade's, brings one down), and once half a house's walls are down its roof
   *  falls in. */
  blastHouses(pos, radius, power) {
    const houses = this.env.houses;
    if (!houses || !houses.length || power <= 6) return;
    const reach = radius * 1.5;
    for (const h of houses) {
      if (!h.segs || Math.hypot(h.x - pos.x, h.z - pos.z) > Math.max(h.L, h.W) * 0.75 + reach) continue;
      for (const s of h.segs) {
        if (s.down || s.roof) continue;
        s.mesh.getWorldPosition(_v);
        const d = Math.max(0, Math.hypot(_v.x - pos.x, _v.z - pos.z) - 0.6);
        if (d > reach) continue;
        s.hp -= (power - 6) * 22 * (1 - d / reach) * (0.7 + Math.random() * 0.6);
        if (s.hp <= 0) this.collapseSeg(s, pos);
      }
      const walls = h.segs.filter((s) => !s.roof), roof = h.segs.find((s) => s.roof);
      if (roof && !roof.down && (walls.filter((s) => s.down).length >= walls.length * 0.5 || Math.hypot(h.x - pos.x, h.z - pos.z) < 2.5)) this.collapseSeg(roof, pos);
    }
  }

  /** A piece of a building comes down: a wall to a jagged stump on a heap of rubble, a roof onto
   *  the floor; stone flying, a cloud of dust, and the marks on it gone with it. */
  collapseSeg(s, from) {
    s.down = true;
    const m = s.mesh, h = s.house;
    this.marks.dropOwner(m);
    m.getWorldPosition(_v);
    const base = _v2.set(_v.x, h.y, _v.z), col = h.mat.color.getHex();
    for (let i = 0; i < 16; i++) {
      const out = _v3.set(_v.x - from.x, 0, _v.z - from.z).normalize();
      this.particles.debris.spawn({ x: _v.x + (Math.random() - 0.5) * 1.5, y: h.y + Math.random() * s.h0, z: _v.z + (Math.random() - 0.5) * 1.5 },
        { x: out.x * (2 + Math.random() * 4) + (Math.random() - 0.5) * 2, y: 1 + Math.random() * 4, z: out.z * (2 + Math.random() * 4) + (Math.random() - 0.5) * 2 },
        0.1 + Math.random() * 0.18, col, 1.6 + Math.random());
    }
    for (let i = 0; i < 7; i++) {
      this.particles.smoke.spawn({ x: base.x + (Math.random() - 0.5) * 3, y: base.y + 0.5 + Math.random() * s.h0 * 0.6, z: base.z + (Math.random() - 0.5) * 3 },
        { x: (Math.random() - 0.5) * 1.2, y: 0.5 + Math.random() * 0.6, z: (Math.random() - 0.5) * 1.2 }, 1.4 + Math.random() * 1.2, 0xa89d8a, 6 + Math.random() * 3);
    }
    const pd = base.distanceTo(this.playerPos), pan = this.panOf(base);
    this.audio.brick(pd, pan); setTimeout(() => this.audio.brick(pd, pan), 120); setTimeout(() => this.audio.brick(pd * 1.2, pan), 300);
    this.ruins ||= [];
    if (s.roof) {
      // Down onto the floor, tipped across the rubble.
      s.save = { p: m.position.clone(), r: m.rotation.clone() };
      m.position.y = 0.05; m.rotation.set((Math.random() - 0.5) * 0.25, m.rotation.y + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.25);
      this.world.removeBody(s.body);
      return;
    }
    // The wall: a ragged stump a fifth to two-fifths of its height, and a heap of its stone below.
    const f = 0.18 + Math.random() * 0.22;
    s.save = { p: m.position.clone(), sy: m.scale.y };
    m.scale.y = f; m.position.y = s.h0 * f / 2 - 0.3;
    this.world.removeBody(s.body);
    m.updateMatrixWorld(true);
    const gp = m.geometry.parameters, q = m.getWorldQuaternion(_q), wp = m.getWorldPosition(_v);
    const stump = new CANNON.Body({ mass: 0, material: this.groundMat });
    stump.addShape(new CANNON.Box(new CANNON.Vec3(gp.width / 2, Math.max(0.1, s.h0 * f / 2), gp.depth / 2)));
    stump.position.set(wp.x, wp.y, wp.z); stump.quaternion.set(q.x, q.y, q.z, q.w);
    this.world.addBody(stump); s.stump = stump;
    const heap = new THREE.Mesh(RUBBLE_GEO, h.mat);
    heap.scale.set(gp.width * 0.6, 0.35 + s.h0 * 0.12, 1.1 + Math.random() * 0.6);
    heap.position.set(base.x, heightAt(base.x, base.z) + 0.1, base.z);
    heap.rotation.set(0, Math.random() * Math.PI, 0);
    this.scene.add(heap); s.heap = heap;
    this.ruins.push(s);
  }

  /** A new battle: every building knocked about in the last one stands again. */
  rebuildHouses() {
    for (const h of this.env.houses || []) {
      for (const s of h.segs || []) {
        if (!s.down) { s.hp = s.roof ? 80 : 60 + s.h0 * 22; continue; }
        s.down = false; s.hp = s.roof ? 80 : 60 + s.h0 * 22;
        if (s.save) { s.mesh.position.copy(s.save.p); if (s.save.r) s.mesh.rotation.copy(s.save.r); if (s.save.sy) s.mesh.scale.y = s.save.sy; }
        if (s.stump) { this.world.removeBody(s.stump); s.stump = null; }
        if (s.heap) { this.scene.remove(s.heap); s.heap = null; }
        this.world.addBody(s.body);
      }
    }
    this.ruins = [];
  }

  /** A blast's shock wave in the smoke: the puffs near it are thrown outward and thinned, a smoke
   *  pot close by is smothered for a few seconds, and the hole fills back in. */
  blastSmoke(pos, radius) {
    const r = radius * 2.4;
    this.smokeHoles.push({ x: pos.x, y: pos.y, z: pos.z, r, t: 4, life: 4 });
    if (this.smokeHoles.length > 12) this.smokeHoles.shift();
    for (const pool of [this.particles.haze, this.particles.smoke]) {
      for (const q of pool.p) {
        const dx = q.x - pos.x, dz = q.z - pos.z, dy = q.y - pos.y;
        if (dy > 14 || dy < -3) continue;
        const d = Math.hypot(dx, dz);
        if (d > r * 1.2) continue;
        const k = 1 - d / (r * 1.2), push = 16 * k / Math.max(1, d);
        q.vx += dx * push; q.vz += dz * push; q.vy += 3 * k;
        // Torn thin: what's left of it goes sooner.
        q.life = Math.min(q.life, q.t + (q.life - q.t) * (1 - k * 0.7));
      }
    }
    for (const f of this.fires) if (f.kind === 'screen' && Math.hypot(f.pos.x - pos.x, f.pos.z - pos.z) < r) f.thinT = 3 + Math.random() * 1.5;
  }

  addFire(pos, life, scale = 1, kind = 'fire', follow = null) {
    if (this.fires.length >= MAX_FIRES) {
      const i = this.fires.findIndex((f) => f.life !== Infinity);
      if (i < 0) return; this.fires.splice(i, 1);
    }
    this.fires.push({ pos, life, scale, kind, follow, acc: 0, pacc: 0, plume: kind === 'fire' && scale > 0.8 });
  }

  updateFires(dt) {
    for (const q of this.smokeHoles) q.t -= dt;
    if (this.smokeHoles.length && this.smokeHoles[0].t <= 0) this.smokeHoles = this.smokeHoles.filter((q) => q.t > 0);
    for (const f of this.fires) {
      f.life -= dt;
      if (f.follow) f.pos.copy(f.follow.position);
      const fade = Math.min(1, f.life / 3);
      if (f.kind === 'screen') {
        // Smothered by a blast a moment ago: only a thin trickle until it gets going again.
        if (f.thinT > 0) f.thinT -= dt;
        f.acc += dt * 5 * fade * (f.thinT > 0 ? 0.15 : 1);
        while (f.acc >= 1) { f.acc--; this.particles.screen(f.pos, f.scale); }
        continue;
      }
      f.acc += dt * 14 * f.scale * fade;
      while (f.acc >= 1) { f.acc--; this.particles.burn(f.pos, f.scale); }
      f.pacc += dt * (f.plume ? 5 : 2.5) * fade;
      while (f.pacc >= 1) { f.pacc--; this.particles.plume(f.pos, f.scale); }
    }
    this.fires = this.fires.filter((f) => f.life > 0);
  }

  // ------------------------------------------------------------ shooting
  fireShot() {
    if (!this.cheat('infAmmo')) this.ammo--;
    this.shotCount++;
    if (!this.cheat('noHeat')) { this.heat = Math.min(1, this.heat + HEAT_PER_SHOT * soakHeat(this.soak) * climate(this).heat); this.soak = Math.min(1, this.soak + SOAK_PER_SHOT); }
    if (this.heat >= 1 && !this.overheated) { this.overheated = true; this.audio.overheat(); this.hud.banner('BARREL OVERHEATED', 1.2); }
    // The belt nearly through the gun: your loader tells you to change it while you can.
    if (this.ammo === 25 && this.station.crew.alive && this.reloading === 0) this.audio.shoutLine('ReloadNow', 0.9, 0.35);
    // Your loader sees the barrel glowing and calls it, once, before it overheats.
    if (this.heat > 0.8 && !this.hotCalled && this.station.crew.alive && !this.overheated) this.hotCalled = this.audio.shoutHot(0.9, 0.35);
    this.sustained = Math.min(1, this.sustained + 0.045);
    this.audio.mgShot();
    this.shake = Math.min(this.shake + 0.05, 0.45);
    // Recoil springs: the gun slams back, the muzzle climbs and twists.
    const r = this.rec, sus = this.sustained;
    r.vz += 1.1 + Math.random() * 0.4;
    r.vx += 1.6 + Math.random() * 1.2 + sus * 1.5;
    r.vy += (Math.random() - 0.5) * (1.5 + sus * 2.5);
    r.vr += (Math.random() - 0.5) * 3;
    r.bolt = 1;
    // The aim itself climbs and wanders more the longer the trigger is held.
    this.pitch = Math.min(PITCH_MAX, this.pitch + 0.0022 + sus * 0.0045 + Math.random() * 0.0015);
    this.drift.x = this.drift.x * 0.8 + (Math.random() - 0.5) * (0.0015 + sus * 0.0055);
    this.drift.y = this.drift.y * 0.8 + (Math.random() - 0.35) * (0.0008 + sus * 0.0035);
    this.yaw = THREE.MathUtils.clamp(this.yaw + this.drift.x, -YAW_LIMIT, YAW_LIMIT);
    this.pitch = THREE.MathUtils.clamp(this.pitch + this.drift.y, PITCH_MIN, PITCH_MAX);
    this.beltFeed = Math.min(this.beltFeed + 1, 3);
    this.afterSmoke = Math.min(1.6, this.afterSmoke + 0.035);
    // A long burst loads the barrel with heat it gives off as smoke for a while after.
    if (++this.burstLen > 15) this.plumeLoad = Math.min(1.6, this.plumeLoad + 0.018 * (1 + this.heat));

    const g = this.gun;
    g.showFlash();
    // At night the flash lights the parapet and throws a flicker of light over the ground ahead.
    const nk = this.nightDark();
    // A gentle falloff so it reaches out over the field instead of just whiting out the sandbags.
    g.light.decay = 1;
    g.light.intensity = (2.6 + Math.random() * 1.6) * (1 + nk * 1.8) * (this.opts.calm ? 0.3 : 1);
    g.light.distance = 10 + nk * 26;
    g.muzzle.getWorldPosition(_v);
    this.camera.getWorldDirection(_v2);
    this.particles.muzzleSmoke(_v, _v2);
    if (Math.random() < 0.35) this.particles.fire.spawn(_v.addScaledVector(_v2, 0.15), { x: _v2.x * 3, y: _v2.y * 3, z: _v2.z * 3 }, 0.05, 0xffc060, 0.05);
    // Spent casing
    g.ejector.getWorldPosition(_v);
    this.yawObj.updateMatrixWorld();
    // Out to the right and a little back, so it falls in the pit beside the gun, not over the parapet.
    _v2.set(0.8 + Math.random() * 0.6, 0.7 + Math.random() * 0.6, 0.35 + Math.random() * 0.3).applyQuaternion(this.yawObj.quaternion);
    // It lands and stays: brass piles up beside the gun, belt links under it.
    this.casings.eject(_v, _v2, true, this.shotCount % 2 === 0);

    // Hitscan from crosshair with spread from heat and sustained fire.
    // Through the SIGHTS, braced and taking care, the rounds group about a third tighter.
    // Holding the trigger, the gun walks off slowly at first and faster as the burst goes on
    // (the first dozen rounds stay fairly tight); a hot barrel opens it up a little more.
    const spread = (0.003 + 0.009 * this.sustained ** 1.6 + this.heat * 0.010) * (1 - 0.35 * (this.zoomT || 0));
    const origin = this.camera.getWorldPosition(new THREE.Vector3());
    this.camera.getWorldDirection(_dir);
    _dir.x += (Math.random() - 0.5) * spread * 2; _dir.y += (Math.random() - 0.5) * spread * 2; _dir.z += (Math.random() - 0.5) * spread * 2;
    _dir.normalize();
    const hit = this.traceBullet(origin, _dir);
    const end = hit ? hit.point : origin.clone().addScaledVector(_dir, 250);

    if (this.shotCount % 3 === 0) {
      this.spawnTracer(g.muzzle.getWorldPosition(_v), end, !!hit && (hit.kind === 'ground' || hit.kind === 'prop'));
    }
    this.resolveHit(hit, _dir, origin);
    this.suppressNear(origin, _dir, hit ? hit.distance : 250);
  }

  traceBullet(origin, dir) {
    let best = null;
    const consider = (d, data) => { if (d < (best ? best.distance : Infinity)) best = { distance: d, ...data }; };

    raycaster.set(origin, dir); raycaster.far = 260;
    // Living enemies: cheap sphere test first, then per-part boxes.
    const meshes = [];
    for (const e of this.enemies) {
      if (!e.alive) continue;
      _v.setFromMatrixPosition(e.rig.parts.torso.matrixWorld);
      const along = _v2.copy(_v).sub(origin).dot(dir);
      if (along < 0) continue;
      const closest = _v2.copy(origin).addScaledVector(dir, along);
      if (closest.distanceToSquared(_v) < 2.4) meshes.push(...e.rig.hitMeshes);
    }
    for (const r of this.ragdolls) {
      for (const m of r.meshes) {
        // World position: a dropped weapon's parts sit inside its group, so `position` is local.
        _v.setFromMatrixPosition(m.matrixWorld);
        const along = _v2.copy(_v).sub(origin).dot(dir);
        if (along > 0 && _v2.copy(origin).addScaledVector(dir, along).distanceToSquared(_v) < 0.6) meshes.push(m);
      }
    }
    // Dogs: small and low, so the same sphere-then-boxes test.
    for (const d of this.dogs) {
      if (!d.alive) continue;
      d.center(_v);
      const along = _v2.copy(_v).sub(origin).dot(dir);
      if (along > 0 && _v2.copy(origin).addScaledVector(dir, along).distanceToSquared(_v) < 1.1) meshes.push(...d.hitMeshes);
    }
    if (meshes.length) {
      const hits = raycaster.intersectObjects(meshes, false);
      if (hits.length) consider(hits[0].distance, { point: hits[0].point, object: hits[0].object, kind: 'body' });
    }
    // Vehicles and aircraft: bounding sphere first.
    const vm = [];
    for (const v of this.vehicles) if (v.alive) this.sphereCandidate(v, origin, dir, vm);
    for (const v of this.planes) if (v.alive) this.sphereCandidate(v, origin, dir, vm);
    for (const v of this.gliders.list) if (v.alive) this.sphereCandidate(v, origin, dir, vm);
    if (vm.length) {
      const hits = raycaster.intersectObjects(vm, false);
      if (hits.length) consider(hits[0].distance, { point: hits[0].point, object: hits[0].object, kind: 'vehicle' });
    }
    const ph = raycaster.intersectObjects(this.env.props, false);
    if (ph.length) consider(ph[0].distance, { point: ph[0].point, object: ph[0].object, face: ph[0].face, instanceId: ph[0].instanceId, kind: 'prop' });
    if (this.wreckProps.length) {
      const wh = raycaster.intersectObjects(this.wreckProps, false);
      if (wh.length) consider(wh[0].distance, { point: wh[0].point, object: wh[0].object, face: wh[0].face, kind: 'prop' });
    }
    const td = raycastTerrain(origin, dir, best ? best.distance : 250);
    if (td < Infinity) consider(td, { point: origin.clone().addScaledVector(dir, td), kind: 'ground' });
    return best;
  }

  sphereCandidate(v, origin, dir, out) {
    const along = _v2.copy(v.pos).sub(origin).dot(dir);
    if (along < 0) return;
    if (_v2.copy(origin).addScaledVector(dir, along).distanceToSquared(v.pos) < v.radius * v.radius) out.push(...v.hitMeshes);
  }

  /** Apply a bullet hit. `by` is the AI nest that fired it (null for the player). */
  resolveHit(hit, dir, origin, by = null) {
    const mine = !by;
    // Rounds cut through leafy tree tops on the way: only near the player, or the player's own.
    if (origin && (mine || origin.distanceTo(this.playerPos) < 160)) this.impacts.crowns(origin, dir, hit ? hit.distance : 250, mine);
    if (!hit) return;
    const p = hit.point;
    if (hit.kind === 'ground') {
      // Rounds into a stream, a flooded shell hole or a rain puddle throw up water, not earth.
      const deep = waterLevel(p.x, p.z), pud = this.rainfx.puddleAt(p.x, p.z);
      const wl = Math.max(deep, pud);
      if (wl > p.y - 0.05) {
        if (dir.y < -0.01) p.addScaledVector(dir, (wl - p.y) / dir.y);
        p.y = wl;
        const shallow = pud > deep;
        // A puddle is only inches deep: a lower, wider spray with mud in it, and rings spreading.
        this.particles.splash(p, shallow ? 0.55 : 0.7);
        if (shallow) {
          this.particles.mud(p, _v.set(dir.x * -1.5, 1.6, dir.z * -1.5), 1);
          this.rainfx.addRing(p.x, wl + 0.02, p.z, 0.9);
          this.rainfx.addRing(p.x, wl + 0.02, p.z, 0.5);
        }
        if (mine || p.distanceTo(this.playerPos) < 30) this.audio.splash(p.distanceTo(this.playerPos), this.panOf(p));
        return;
      }
      this.particles.dirt(p);
      if (this.objective.charges.length) this.objective.shot(p);
      if (this.weather.mud > 0.4) this.particles.mud(p, _v.set(0, 2, 0), 2);
      if (mine) this.audio.impact(hit.distance, this.panOf(p));
      return;
    }
    if (hit.kind === 'prop') {
      if (this.objective.charges.length) this.objective.shot(p);
      const tree = hit.object && hit.object.userData.tree;
      if (tree) {
        // Splinters: rounds chew through the trunk until it gives way.
        for (let i = 0; i < 4; i++) this.particles.debris.spawn(p, { x: -dir.x * 3 + (Math.random() - 0.5) * 3, y: 1 + Math.random() * 2, z: -dir.z * 3 + (Math.random() - 0.5) * 3 }, 0.03 + Math.random() * 0.04, 0x8a6a40, 0.8);
        this.damageTree(tree, mine ? 7 : 4, dir.x, dir.z);
        this.impacts.trunk(tree, p, dir, mine);
      } else this.impacts.surface(hit, dir, mine);
      return;
    }
    const obj = hit.object, ud = obj.userData;
    if (hit.kind === 'vehicle') { if (ud.vehicle) ud.vehicle.onBullet(ud.vpart, p, dir, mine); return; }
    if (ud.dog) {
      const dog = ud.dog;
      if (dog.alive && dog.hit(ud.part, p, dir, mine)) this.dogKilled(dog, by, ud.part === 'head');
      return;
    }
    const enemy = ud.enemy;
    if (enemy && enemy.alive) {
      const credit = mine ? 1 : 0.25; // the crews' kills count for the line, not for your score
      if (ud.part === 'satchel') { this.explode(p.clone(), 6, 9, enemy); this.score += Math.round(150 * credit); if (mine) this.hud.popup('SATCHEL!'); return; }
      // A round into a flamethrower man while his tanks still hold fuel: they go up like a bomb.
      if (enemy.weapon === 'flamer' && enemy.fuel > 0.04 && enemy.state !== 'torch') {
        this.ruptureFlamer(enemy);
        this.score += Math.round(200 * credit); if (mine) { this.hud.popup('TANK RUPTURED!'); this.audio.hitMarker(); this.hud.hitMarker(false); }
        return;
      }
      // A man on fire: any hit puts him down.
      if (enemy.state === 'torch') {
        this.particles.blood(p, dir);
        this.killEnemy(enemy, { part: ud.part, point: p, dir, impulse: 30 * enemy.pers.size, cause: 'shot', burning: true, by });
        this.score += Math.round(100 * credit);
        if (mine) { this.audio.hitMarker(); this.hud.hitMarker(true); this.hud.popup('MERCY'); }
        return;
      }
      this.particles.blood(p, dir);
      // At long range a round has lost some of its force and seldom strikes square: past about
      // 120 m it does less (a bit over half from 200 m), and a man not yet hurt is more often left
      // wounded, down or limping and bleeding, than killed outright. A wounded man can still be
      // finished off at any range.
      const far = THREE.MathUtils.clamp(((hit.distance ?? 0) - 120) / 80, 0, 1);
      let dmg = (ud.part === 'head' ? 200 : ud.part === 'torso' ? 55 : 34) * (1 - 0.45 * far);
      if (far > 0 && enemy.hp > (enemy.hp0 || 100) * 0.6 && enemy.hp - dmg <= 0 && Math.random() < 0.85 * far) dmg = Math.max(0, enemy.hp - (8 + Math.random() * 12));
      enemy.hp -= dmg;
      enemy.suppress += 1.2;
      if (mine) { this.audio.hitMarker(); this.hud.hitMarker(enemy.hp <= 0); }
      if (enemy.hp <= 0) {
        const head = ud.part === 'head';
        this.killEnemy(enemy, { part: ud.part, point: p, dir, impulse: (head ? 30 : 45) * enemy.pers.size, cause: head ? 'head' : 'shot', by });
        if (enemy.isMedic) return; // no points for the stretcher bearers
        this.score += Math.round(((head ? 150 : 100) + (enemy.officer ? 250 : 0) + (enemy.grenadier ? 50 : 0) + (enemy.pers.archetype === 'berserker' ? 100 : 0) + (enemy.bounty || 0)) * credit);
        if (!mine) return;
        if (head) this.headshots++;
        if (enemy.team && enemy.teamRole === 'sniper') this.hud.popup('SNIPER DOWN');
        else if (enemy.team && enemy.teamRole === 'gunner' && enemy.team.kind === 'mg') this.hud.popup('GUNNER DOWN');
        else if (head) this.hud.popup('HEADSHOT');
        else if (enemy.officer) this.hud.popup('OFFICER DOWN');
      } else this.woundEnemy(enemy, ud.part, dir);
      return;
    }
    // Ragdoll / corpse: blood and push the body around.
    this.particles.blood(p, dir);
    if (ud.body && ud.ragdoll && !ud.ragdoll.frozen) ud.ragdoll.applyImpulseAt(ud.body, _v.copy(dir).multiplyScalar(18), p);
  }

  /** Rounds cracking past make men keep their heads down. `k` scales it, `r` is the reach in m. */
  suppressNear(origin, dir, dist, k = 1, r = 3) {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      _v.copy(e.pos); _v.y += 0.9;
      const along = _v2.copy(_v).sub(origin).dot(dir);
      if (along < 0 || along > dist + r) continue;
      const d2 = _v2.copy(origin).addScaledVector(dir, along).distanceToSquared(_v);
      if (d2 < r * r) e.suppress += 0.25 * k;
    }
  }

  /** Score and credit for a dog. */
  dogKilled(dog, by, head = false) {
    if (by) { this.crewKills++; by.crew.kills++; this.score += 30; return; }
    this.kills++; this.score += head ? 160 : 120;
    if (head) this.headshots++;
    this.hud.popup(dog.state === 'maul' ? 'GOT IT OFF!' : 'DOG DOWN');
    // Keep only a few carcasses.
    const dead = this.dogs.filter((d) => !d.alive);
    while (dead.length > 10) dead.shift().dispose();
  }

  killEnemy(e, { part, point, dir, impulse, explosion, burning, cause, by }) {
    e.alive = false;
    if (!e.isMedic) this.waveLost++;
    if (e.officer) this.officerLost = true;
    if (by) { this.crewKills++; by.crew.kills++; by.crew.exp = Math.min(1, by.crew.exp + 0.015); by.crew.skill = Math.min(0.97, by.crew.skill + 0.004); }
    else this.kills++;
    // A stretcher party falls apart if either man is hit.
    if (e.isMedic && e.patient && e.patient.alive && e.patient.medic === e) {
      const pt = e.patient; pt.medic = null;
      if (pt.state === 'dragged') { pt.state = 'down'; pt.stateT = 2 + Math.random() * 2; pt.crippled = true; }
    }
    if (e.medic && e.medic.alive) { e.medic.state = 'medicLeave'; e.medic.patient = null; }
    if (e.seat) { e.seat.e = null; }
    // Last sound he makes.
    const dist = e.pos.distanceTo(this.playerPos);
    if (burning || e.weapon === 'flamer') this.enemyVoice(e, 'burnScream');
    else if (cause === 'head') this.enemyVoice(e, 'headshot');
    else if (cause === 'bleed') this.enemyVoice(e, 'dyingGroan');
    else if (!explosion || Math.random() < 0.55) this.enemyVoice(e, Math.random() < 0.8 ? 'deathScream' : 'pain', dist);
    // Comrades who see him fall get shaken.
    for (const o of this.enemies) {
      if (!o.alive || o === e) continue;
      const d = o.pos.distanceTo(e.pos);
      if (d < 14) o.fear += 0.45 * (1 - d / 14) * (e.officer ? 2 : 1);
    }
    const rd = new Ragdoll(e.rig, this.world, this.scene, this.bodyMat, e.vel);
    this.ragdolls.push(rd);
    if (burning || e.weapon === 'flamer') this.addFire(new THREE.Vector3(), 5 + Math.random() * 4, 0.55, 'fire', rd.B.torso && rd.meshes[0]);
    if (explosion) rd.explode(explosion.center, explosion.power);
    else {
      const body = rd.B[part] || rd.B.torso;
      // Slight upward component so they get knocked off their feet.
      rd.applyImpulseAt(body, _v.copy(dir).setY(dir.y + 0.15).multiplyScalar(impulse), point);
      // Legs keep running for a frame: a small backward kick at the shins makes them crumple.
      rd.B.shinL.applyImpulse(new CANNON.Vec3(e.vel.x * 2, 0, e.vel.z * 2));
      rd.B.shinR.applyImpulse(new CANNON.Vec3(e.vel.x * 2, 0, e.vel.z * 2));
    }
    // Cap persistent corpses.
    while (this.ragdolls.length > MAX_CORPSES) {
      const idx = this.ragdolls.findIndex((r) => r.frozen);
      const old = this.ragdolls.splice(idx >= 0 ? idx : 0, 1)[0];
      old.dispose();
    }
    return rd;
  }

  explode(pos, radius, power, source, incendiary = false, _armour = false, spare = null, spareNest = null) {
    const gh = heightAt(pos.x, pos.z);
    pos.y = Math.max(pos.y, gh);
    const wl = waterLevel(pos.x, pos.z), wet = wl > pos.y - 0.05;
    if (wet) {
      // A shell in the stream: a tall column of water.
      this.particles.splash(new THREE.Vector3(pos.x, wl, pos.z), 4.5);
      this.audio.splash(pos.distanceTo(this.playerPos), this.panOf(pos), true);
    } else {
      // A shell in a puddle throws a sheet of muddy water.
      const pl = this.rainfx.puddleAt(pos.x, pos.z);
      if (pl > pos.y - 0.3) {
        this.particles.splash(new THREE.Vector3(pos.x, pl, pos.z), 2);
        this.rainfx.addRing(pos.x, pl + 0.02, pos.z, 2.5);
      }
    }
    this.blastSmoke(pos, radius);
    if (!wet && !incendiary) this.digCrater(pos, radius);
    this.blastHouses(pos, radius, power);
    this.particles.explosion(pos, radius > 5 ? 1.2 : 1);
    scorch(pos.x, pos.z, radius * 0.7);
    if (incendiary) {
      for (let i = 0; i < 60; i++) {
        const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 6;
        this.particles.flame.spawn(pos, { x: Math.cos(a) * s, y: 3 + Math.random() * 5, z: Math.sin(a) * s }, 0.2 + Math.random() * 0.2,
          Math.random() < 0.5 ? 0xff8a2a : 0xffc04a, 0.6 + Math.random() * 0.5);
      }
      this.addFire(new THREE.Vector3(pos.x, gh, pos.z), 10 + Math.random() * 6, 1.2);
    } else if (!wet && Math.random() < 0.4) {
      this.addFire(new THREE.Vector3(pos.x, gh, pos.z), 8 + Math.random() * 14, 0.5 + Math.random() * 0.5);
    }
    const pd = pos.distanceTo(this.playerPos);
    this.audio.explosion(pd, this.panOf(pos), radius);
    this.shake = Math.min(1.2, this.shake + Math.max(0, 1.5 - pd / 40));
    this.booms.flash(pos, THREE.MathUtils.clamp(radius / 5.5, 0.7, 1.4));
    if (source && source.alive) this.gib(this.killEnemy(source, { explosion: { center: pos, power }, burning: incendiary }), pos, 0.9);
    // Shockwave: corpses already on the ground get thrown again (a few at most, to keep physics cheap).
    let woken = 0;
    for (const r of this.ragdolls) {
      const tp = r.frozen ? r.meshes[0].position : r.B.torso.position;
      const d = Math.hypot(tp.x - pos.x, tp.y - pos.y, tp.z - pos.z);
      if (d > radius * 2.2) continue;
      if (r.frozen) { if (woken >= 4 || d > radius * 1.6) continue; woken++; r.unfreeze(); }
      r.explode(pos, power * (d < radius ? 0.8 : 0.45));
      if (d < radius * 0.6 && Math.random() < 0.5) this.gib(r, pos, 0.5);
    }
    for (const e of this.enemies) {
      if (!e.alive || e === spare) continue;
      // Lying flat, down in a hole or behind something solid, a blast has to be closer to hurt.
      const d = e.pos.distanceTo(pos) / this.cover.shield(e, pos);
      if (d < radius) {
        const rd = this.killEnemy(e, { explosion: { center: pos, power }, burning: incendiary });
        this.score += 100;
        if (d < radius * 0.75) this.gib(rd, pos, 1 - d / radius);
      } else if (d < radius * 2.6) {
        // Outside the kill radius: fragments and the blast wave.
        const k = 1 - (d - radius) / (radius * 1.6);
        e.suppress += 3; e.fear += 0.5;
        if (!incendiary && Math.random() < 0.7 * k * (e.prone ? 0.45 : 1)) { if (this.shrapnelHit(e, pos)) continue; }
        if (Math.random() < 0.65 * k && !e.team && (e.state === 'advance' || e.state === 'aim' || e.state === 'kneel' || e.state === 'crouch')) {
          e.state = Math.random() < 0.5 ? 'down' : 'fall'; e.stateT = e.state === 'down' ? 1 + Math.random() * 2 : 0.45;
          e.rig.root.rotation.y = Math.atan2(e.pos.x - pos.x, e.pos.z - pos.z) + Math.PI;
        }
      }
    }
    for (const v of this.vehicles) if (v.alive) v.onBlast(pos, radius, power);
    this.gliders.blast(pos, radius, power);
    for (const r of [...this.runners, ...this.squad]) {
      if (!r.alive) continue;
      const d = r.pos.distanceTo(pos);
      if (d < radius * (r.exposure !== undefined ? 0.6 + r.exposure * 0.4 : 0.9)) r.blast(pos, power);
      else if (d < radius * 2.5) { r.shaken(); if (Math.random() < 0.3) this.ourPanic(r.pos); }
    }
    // A shell close by the gun: your loader (or you) cries out.
    if (!this.over && this.playerPos.distanceTo(pos) < radius * 2.2 && Math.random() < 0.45) this.ourPanic(this.playerPos);
    for (const d of this.dogs) {
      const dd = d.pos.distanceTo(pos);
      if (d.alive && dd < radius * 1.4) { d.blast(pos, power); this.dogKilled(d, source && source.crew ? source : null); }
      else if (!d.alive && d.body && dd < radius * 2) d.body.applyImpulse(new CANNON.Vec3((d.pos.x - pos.x) * power, power * 12, (d.pos.z - pos.z) * power));
    }
    // Trees: blasts strip and fell them, away from the explosion.
    for (const t of this.env.trees) {
      if (!t.alive) continue;
      const dx = t.pos.x - pos.x, dz = t.pos.z - pos.z, d = Math.hypot(dx, dz);
      if (d < radius * 2.2) this.damageTree(t, 160 * (power / 10) * (1 - d / (radius * 2.2)) + (d < radius ? 60 : 0), dx / (d || 1), dz / (d || 1));
    }
    // Nests: sandbags take the blast first, then the player and the crews.
    for (const st of this.stations) {
      if (st === spareNest) continue; // its men are dealt with by the caller (a grenade in the pit)
      const d = pos.distanceTo(st.aimPos);
      if (d < radius * 1.6) {
        for (const b of this.env.nestBags) {
          if (b.st !== st.idx || !b.alive) continue;
          const bd = b.pos.distanceTo(pos);
          if (bd < radius * 1.3) this.damageBag(b, Math.round(22 * (1 - bd / (radius * 1.3)) * (power / 10) + Math.random() * 3), pos);
        }
      }
      // A nest in a house or a dugout: a blast off to the side or behind it lands on the other side
      // of a wall, and a roof takes some of one in front.
      const sh = st.site.shelter, ly = Math.abs(st.localYaw(pos));
      // A closed ring of bags also takes a blast behind the gun.
      const walled = sh ? (ly > st.site.arc + 0.2 ? 0.3 : sh === 'house' ? 1 : 0.6) : st.site.nest === 'ring' && ly > 1.9 ? 0.6 : 1;
      if (!incendiary && d < radius * 2.6 && d >= radius * 0.5 && Math.random() < 0.45 * walled * (1 - d / (radius * 2.6)) * (1 - st.cover * 0.7)) {
        this.hitStation(st, 6 + Math.round(Math.random() * 8), false, pos); // fragments
        if (st.isPlayer) this.notify('Hit by shrapnel', 'bad');
      }
      if (d >= radius * 1.3) continue;
      const dmg = Math.round(42 * walled * (1 - d / (radius * 1.3)) * (1 + (1 - st.cover) * 0.6));
      if (dmg <= 0) continue;
      if (st.isPlayer) { this.damage(dmg, false, pos); if (st.crew.alive) st.hurt(dmg * 0.8, 'blast'); }
      else st.hurt(dmg * 1.15, 'blast');
    }
    // The blast reaching the player: fragments whine past, dirt rains down, ears ring.
    if (pd < radius * 3.2) {
      const k = 1 - pd / (radius * 3.2);
      for (let i = 0; i < 1 + k * 4; i++) this.audio.zing();
      this.hud.dirt(k);
      this.fovPunch = Math.max(this.fovPunch, k);
      if (pd < radius * 1.6) this.audio.tinnitus(Math.min(1, 0.4 + k));
    }
    // Soot and fragment marks on the walls and bags still standing round it.
    this.marks.blast(pos, radius);
    this.searchlights.blast(pos, radius);
    this.houseFires.blast(pos, radius, incendiary);
  }

  /** A fragment strikes a man outside the kill radius: a wound where it lands, or worse. */
  shrapnelHit(e, from) {
    const r = Math.random();
    const part = r < 0.18 ? 'thighL' : r < 0.36 ? 'thighR' : r < 0.5 ? 'uArmL' : r < 0.64 ? 'uArmR' : r < 0.9 ? 'torso' : 'head';
    const dir = _v.set(e.pos.x - from.x, 0.2, e.pos.z - from.z).normalize().clone();
    this.particles.blood(e.pos.clone().setY(e.pos.y + 1), dir);
    e.hp -= part === 'head' ? 200 : part === 'torso' ? 45 + Math.random() * 30 : 25 + Math.random() * 20;
    if (e.hp <= 0) {
      this.killEnemy(e, { part, point: e.pos.clone().setY(e.pos.y + 1), dir, impulse: 40, cause: part === 'head' ? 'head' : 'shot' });
      this.score += 100;
      return true;
    }
    this.woundEnemy(e, part.startsWith('thigh') ? (part === 'thighL' ? 'shinL' : 'shinR') : part, dir);
    // Hit but still on his feet: a grunt as the round goes in, or he cries out, or gasps
    // (recorded; a gasp at most every two seconds).
    const r2 = Math.random();
    if (this.audio.hasFx('enemy_hit') && r2 < 0.45) this.enemyVoice(e, 'hitGrunt');
    else if (this.audio.hasFx('enemy_pain') && r2 < 0.8) this.enemyVoice(e, 'pain');
    else if (this.audio.hasFx('soldier_hit')) this.enemyVoice(e, 'gasp');
    return false;
  }

  /** Blast trauma: tear limbs off a body and send them flying, trailing blood. */
  gib(rd, center, k) {
    if (!rd || !rd.sever || this.opts.gore === false) return;
    const limbs = ['uArmL', 'uArmR', 'fArmL', 'fArmR', 'thighL', 'thighR', 'shinL', 'shinR'];
    const n = Math.random() < k ? 1 + (Math.random() < k * 0.6 ? 1 : 0) : 0;
    const pick = [];
    for (let i = 0; i < n; i++) pick.push(limbs[(Math.random() * limbs.length) | 0]);
    const parts = rd.sever(pick);
    for (const b of parts) {
      if (rd.frozen) break;
      const d = _v.set(b.position.x - center.x, 0, b.position.z - center.z).normalize();
      b.wakeUp();
      b.applyImpulse(new CANNON.Vec3(d.x * 14 * b.mass * 0.25, 6 * b.mass * 0.4, d.z * 14 * b.mass * 0.25));
      this.particles.blood(_v2.set(b.position.x, b.position.y, b.position.z), d);
      this.gibs.push({ body: b, t: 1.3 });
    }
  }

  // ------------------------------------------------------------ destructible cover
  /** Trees soak up fire and blasts; when one gives way it topples away from the damage. */
  damageTree(t, dmg, dx, dz) {
    if (!t.alive) return;
    t.hp -= dmg;
    t.shake = Math.min(1, (t.shake || 0) + 0.35 + dmg / 60);
    // Leaves and twigs come down where the rounds go through the crown.
    if (t.leaf != null && Math.random() < 0.6) {
      const top = t.pos.y + t.h * (0.6 + Math.random() * 0.3);
      for (let i = 0; i < 2 + (dmg > 20 ? 6 : 0); i++)
        this.particles.leaves.spawn({ x: t.pos.x + (Math.random() - 0.5) * 2.5, y: top, z: t.pos.z + (Math.random() - 0.5) * 2.5 },
          { x: (Math.random() - 0.5) * 1.5 + this.wind.x * 0.5, y: 0.3 + Math.random() * 0.8, z: (Math.random() - 0.5) * 1.5 + this.wind.z * 0.5 }, 0.05 + Math.random() * 0.05, t.leaf, 3.5, 8);
    }
    if (t.hp > 0) return;
    t.alive = false;
    const l = Math.hypot(dx, dz) || 1;
    t.fall = { t: 0, dir: new THREE.Vector3(dx / l + (Math.random() - 0.5) * 0.4, 0, dz / l + (Math.random() - 0.5) * 0.4).normalize(), q0: t.group.quaternion.clone(), landed: false };
    // The recorded fall carries its own crash, timed to the landing; else crack now, crash later.
    t.fall.rec = this.audio.treeFall(t.pos.distanceTo(this.playerPos), this.panOf(t.pos));
    if (!t.fall.rec) this.audio.treeCrack(t.pos.distanceTo(this.playerPos), this.panOf(t.pos));
    for (let i = 0; i < 10; i++) this.particles.debris.spawn({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { x: (Math.random() - 0.5) * 5, y: 2 + Math.random() * 3, z: (Math.random() - 0.5) * 5 }, 0.05 + Math.random() * 0.06, 0x8a6a40, 1.2);
  }

  updateTrees(dt) {
    for (const t of this.env.trees) {
      const f = t.fall;
      if (!f || f.landed) continue;
      f.t += dt;
      // Slow lean that accelerates like a real fall.
      const ang = Math.min(1.5, 0.12 + 1.9 * f.t * f.t);
      _q.setFromAxisAngle(_v.set(f.dir.z, 0, -f.dir.x), ang);
      t.group.quaternion.copy(f.q0).premultiply(_q);
      if (ang >= 1.5) {
        f.landed = true;
        const top = _v2.copy(t.pos).addScaledVector(f.dir, t.h * 0.8);
        top.y = heightAt(top.x, top.z);
        if (!f.rec) this.audio.treeCrash(top.distanceTo(this.playerPos), this.panOf(top));
        for (let i = 0; i < 8; i++) {
          const p = _v.copy(t.pos).addScaledVector(f.dir, (i / 8) * t.h);
          p.y = heightAt(p.x, p.z) + 0.3;
          this.particles.smoke.spawn(p, { x: (Math.random() - 0.5) * 2, y: 0.8, z: (Math.random() - 0.5) * 2 }, 0.5, 0x9a8f7a, 1.8);
        }
        if (top.distanceTo(this.playerPos) < 25) this.shake = Math.min(1, this.shake + 0.3);
        // Anyone under it is crushed.
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const rx = e.pos.x - t.pos.x, rz = e.pos.z - t.pos.z;
          const along = rx * f.dir.x + rz * f.dir.z, side = Math.abs(rx * f.dir.z - rz * f.dir.x);
          if (along > 0.5 && along < t.h && side < 1.1) {
            this.killEnemy(e, { part: 'torso', point: e.pos.clone(), dir: f.dir.clone().setY(-1).normalize(), impulse: 30, cause: 'shot' });
            this.score += 150;
            if (t.pos.distanceTo(this.playerPos) < 140) this.hud.popup('CRUSHED');
          }
        }
      }
    }
  }

  /** A round hits one of a nest's sandbags (the side facing the shooter takes it). */
  bagHit(st, n, from) {
    let best = null, bs = -Infinity;
    const fx = from.x - st.pos.x, fz = from.z - st.pos.z, fl = Math.hypot(fx, fz) || 1;
    for (const b of this.env.nestBags) {
      if (b.st !== st.idx || !b.alive) continue;
      const bx = b.pos.x - st.pos.x, bz = b.pos.z - st.pos.z, bl = Math.hypot(bx, bz) || 1;
      const sc = (bx * fx + bz * fz) / (bl * fl) + Math.random() * 0.9 + b.layer * 0.25; // top layer is hit first
      if (sc > bs) { bs = sc; best = b; }
    }
    if (!best) return;
    this.particles.dirt(best.pos.clone().setY(best.pos.y + 0.2), 0.5);
    this.marks.bagShot(best, _v3.set(from.x, (from.y || 0) + 1.3, from.z));
    if (st.isPlayer) this.audio.sandbag(0, 0);
    this.damageBag(best, n, from);
  }

  damageBag(b, n, from) {
    if (!b.alive) return;
    b.hp -= n;
    if (b.hp > 0) return;
    b.alive = false;
    this.marks.dropOwner(b);
    this.env.bagMesh.setMatrixAt(b.i, _m.makeScale(0, 0, 0));
    this.env.bagMesh.instanceMatrix.needsUpdate = true;
    // The bag bursts: sand spills and the sack is flung off the parapet (a stone: grit and chips,
    // and the stone knocked off the wall).
    const d = _v.set(b.pos.x - from.x, 0, b.pos.z - from.z).normalize(), C = b.stone ? [0xa29c90, 0x8b8478, 0x7a746a] : [0xb8a47a, 0xa8946a, 0x8c7b55];
    for (let i = 0; i < 6; i++) this.particles.smoke.spawn(b.pos, { x: d.x * 1.5 + (Math.random() - 0.5), y: 0.6 + Math.random(), z: d.z * 1.5 + (Math.random() - 0.5) }, 0.25, C[0], 1.3);
    for (let i = 0; i < 8; i++) this.particles.debris.spawn(b.pos, { x: d.x * 3 + (Math.random() - 0.5) * 2, y: 2 + Math.random() * 2, z: d.z * 3 + (Math.random() - 0.5) * 2 }, 0.04 + Math.random() * 0.05, C[1], 1);
    this.particles.debris.spawn(b.pos, { x: d.x * 4, y: 3.5, z: d.z * 4 }, b.stone ? 0.36 : 0.3, C[2], 2.2, 6);
    const st = this.stations[b.st];
    const mine = this.env.nestBags.filter((x) => x.st === b.st);
    st.cover = mine.filter((x) => x.alive).length / mine.length;
    if (st.isPlayer && st.cover < 0.5 && !st.coverWarned) { st.coverWarned = true; this.notify(b.stone ? 'The stone wall is shot to pieces!' : 'The sandbags are shot to pieces!', 'bad'); }
  }

  /** Crews restack the parapets. Returns true if anything needed doing. */
  restoreBags() {
    let any = false;
    for (const b of this.env.nestBags) {
      if (b.alive && b.hp === b.max) continue;
      any = true; b.alive = true; b.hp = b.max;
      this.env.bagMesh.setMatrixAt(b.i, b.matrix);
    }
    this.env.bagMesh.instanceMatrix.needsUpdate = true;
    for (const st of this.stations) { st.cover = 1; st.coverWarned = false; }
    return any;
  }

  /** Enemy round coming in: a tracer from the muzzle at (or just past) the nest. */
  incomingTracer(from, st, hit) {
    const tr = this.etracers.find((t) => !t.active);
    if (!tr) return;
    tr.from.copy(from);
    if (hit) tr.to.copy(st.aimPos);
    else {
      // A near miss: past the head, over the parapet, or into the dirt in front.
      const dir = _v.copy(st.aimPos).sub(from).normalize();
      const side = _v2.set(dir.z, 0, -dir.x);
      tr.to.copy(st.aimPos).addScaledVector(side, (Math.random() - 0.5) * 3.5).add(_v.set(0, Math.random() * 1.8 - 0.3, 0));
      tr.to.sub(from).multiplyScalar(1.6).add(from); // carries on past the gun
    }
    tr.len = tr.from.distanceTo(tr.to); tr.t = 0; tr.active = true; tr.whizzed = false; tr.mesh.visible = true;
  }

  /** A groan from you, `delay` seconds on (after the grunt of the hit), then none for 7-12 s. */
  playerGroan(delay = 0) {
    this.groanT = this.time + 7 + Math.random() * 5;
    this.audio.playerGroan(delay);
  }

  /** `from`, where it came from, if known: the HUD shows a red arc on that side. */
  damage(n, burn = false, from = null) {
    if (this.over) return;
    this.calmT = 0;
    this.health = Math.max(0, this.health - n);
    if (!burn || Math.random() < 0.3) this.audio.hurt();
    // Hit hard: you yell it (now and then, not at every graze), or, badly hurt, groan.
    if (!burn && n >= 8 && this.health > 0 && this.time >= (this.hitCallT || 0)) { this.hitCallT = this.time + 7; this.audio.shoutHit(0.4, 0, this.health < 35); }
    else if (this.health > 0 && (n >= 12 || this.health < 45) && this.time >= (this.groanT || 0)) this.playerGroan(1.2);
    this.hud.hurt(n, burn, from ? this.screenBearing(from) : null);
    this.shake = Math.min(1, this.shake + 0.2);
    if (this.health <= 0) { this.audio.playerDie(); this.gameOver(); }
  }

  missionComplete() {
    this.won = true; this.over = true; this.firing = false; this.skyWar.silence(); this.battleOverSound();
    this.score += 1000 * this.missionWave;
    this.hud.banner('MISSION COMPLETE', 4);
    this.hud.missionComplete(this);
  }

  /** The battle is over: the distant battle along the rest of the front stops, and what's left
   *  on the field fades over a few seconds to a murmur (silent once you're back in the menus). */
  battleOverSound() { this.farBattle.silence(); this.audio.fadeTo(0.15, 5, this.health <= 0 ? 1.5 : 0); }

  gameOver() {
    this.over = true; this.skyWar.silence(); this.battleOverSound();
    // The position is lost: down the line they're pulling out. "Fall back!", "Retreat!"
    { const st = this.nearestCrew(this.playerPos, this.station);
      if (st) this.audio.shoutLine('FallBack', st.pos.distanceTo(this.playerPos), this.panOf(st.pos)); }
    this.firing = false;
    const key = this.bestKey;
    const best = Math.max(this.score, getNumber(key));
    setItem(key, best);
    this.hud.gameOver(this, best);
    this.deathCam.start();
  }

  /** Medic made it back to the rear with his man. */
  evacuate(m) {
    for (const e of [m, m.patient]) {
      if (!e) continue;
      e.alive = false;
      this.scene.remove(e.rig.root);
    }
  }

  overrunStation(st) {
    st.overrun = true;
    this.hud.banner(`${st.name} OVERRUN!`, 2.5);
    this.notify('Enemy flanking along the line', 'bad');
    this.radio.overrun(st);
    // A red star from the line: help, they're through.
    this.weather.signal(0xff4030, 'ours', 1, st.pos);
    // Whoever is left at that nest pulls out, shouting it: "Fall back!"
    this.audio.shoutLine('FallBack', st.pos.distanceTo(this.playerPos), this.panOf(st.pos));
    for (const e of this.enemies) if (e.alive && e.target === st) e.target = this.pickStation(e.pos);
  }

  /** The nest with a living crew nearest `pos`, not `but`: who shouts along the line. */
  nearestCrew(pos, but = null) {
    let best = null, bd = Infinity;
    for (const st of this.stations) {
      if (st === but || st.overrun || !st.crew?.alive) continue;
      const d = st.pos.distanceTo(pos);
      if (d < bd) { bd = d; best = st; }
    }
    return best;
  }

  /** One of ours killed at `pos`. Two or more inside 25 s and the nest nearest them shouts
   *  "We're getting killed out here!", not more than once a minute. */
  ourLoss(pos) {
    if (this.over) return;
    this.losses = (this.losses || []).filter((t) => t > this.time - 25);
    this.losses.push(this.time);
    if (this.losses.length < 2 || this.time < (this.lossCallT || 0)) return;
    const st = this.nearestCrew(pos);
    if (st) { this.lossCallT = this.time + 60; this.radio.soon(1 + Math.random(), 'line', 'Losses', st); }
  }

  /** One of ours panicking at `pos` (a shell close, flames on the nest): the recorded panicked
   *  cry, no more than one every four seconds from our side. */
  ourPanic(pos) {
    if (!this.audio.hasFx('soldier_panic') || this.time < (this.ourPanicT || 0)) return;
    const dist = pos.distanceTo(this.playerPos);
    const v = Math.pow(THREE.MathUtils.clamp(1 - dist / 110, 0, 1), 1.2);
    if (this.audio.manCry('soldier_panic', v, dist < 2 ? 0 : this.panOf(pos), 0.95 + Math.random() * 0.1, dist)) this.ourPanicT = this.time + 4 + Math.random() * 3;
  }

  /** Is the gun at nest `st` unable to fire just now? */
  gunQuiet(st) {
    if (st.isPlayer) return this.reloading > 0 || this.overheated || this.switchT > 0;
    return st.reloading > 0 || st.overheated || st.dry || !st.crew.alive;
  }

  /** Silent nests get a replacement gunner sent up from the rear (see relief.js). */
  updateRelief(dt) {
    for (const st of this.stations) {
      if (st.crew.alive) { st.reliefT = 12; continue; }
      if (this.over || this.runners.some((r) => r.alive && r.st === st)) continue;
      st.reliefT = (st.reliefT ?? 12) - dt;
      if (st.reliefT <= 0) {
        st.reliefT = 12;
        this.runners.push(new ReliefRunner(this, st, this.inBreak));
        this.notify(`Replacement on the way to ${st.name.toLowerCase()}`, 'info');
      }
    }
    for (const r of this.runners) r.update(dt);
    this.runners = this.runners.filter((r) => !r.done);
    for (const r of this.squad) r.update(dt);
    this.squad = this.squad.filter((r) => !r.done);
  }

  update(dt) {
    if (this.over) dt *= this.deathCam.timeScale;
    const realDt = this.over ? dt / this.deathCam.timeScale : dt;
    this.time += dt;

    // Wave flow
    if (!this.over) this.updateWaves(dt);

    // Arcade: the battery and the flares never run dry, and wounds heal while it is quiet.
    this.updateBattery(dt);
    if (this.cheat('infFlares')) this.weather.flareStock = Math.max(this.weather.flareStock, this.weather.cur.night > 0.5 ? 3 : 0);
    // At night a runner brings up another flare every so often (Options), up to three in hand.
    else if (!this.over) {
      const T = this.flareReloadTime;
      if (T > 0 && this.weather.cur.night > 0.5 && this.weather.flareStock < FLARES_HELD) {
        this.flareT += dt;
        if (this.flareT >= T) { this.flareT = 0; this.weather.flareStock++; this.notify('A flare brought up (FLARE)', 'good'); }
      } else this.flareT = 0;
    }
    // Badly hurt, you groan now and then between hits, and your breathing goes ragged and wet:
    // a breath every few seconds, more often the lower your health.
    if (!this.over && this.health > 0 && this.health < 30 && this.time >= (this.groanT || 0) && Math.random() < dt * 0.12) { this.playerGroan(); this.bleedT = this.time + 2.8; }
    if (!this.over && this.health > 0 && this.health < 35 && this.time >= (this.bleedT || 0)) {
      this.bleedT = this.time + 2.5 + (this.health / 35) * 2.5 + Math.random() * 1.5;
      this.audio.playerBleed();
    }
    if (this.cheat('regen') && !this.over) { this.calmT += dt; if (this.calmT > 3) this.health = Math.min(100, this.health + dt * 4); }
    if (!this.over && !this.mudWarned && this.weather.mud > 0.45 && !this.inBreak) { this.mudWarned = true; this.notify('The ground is turning to mud: they will slip and bog down', 'info'); }

    // Gun: cooling, reload, firing
    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) { this.reloading = 0; this.ammo = BELT; }
    }
    this.heat = Math.max(0, this.heat - COOL_RATE * dt * (this.firing ? 0.35 : 1) * soakCool(this.soak) * climate(this).cool);
    if (!this.firing) this.soak = Math.max(0, this.soak - SOAK_DRAIN * dt);
    if (this.overheated && this.heat < 0.4) this.overheated = false;
    // Holding the trigger down and the barrel climbing: your loader tells you, now and then.
    this.trigT = this.firing && this.reloading === 0 && this.ammo > 0 ? (this.trigT || 0) + dt : Math.max(0, (this.trigT || 0) - dt * 3);
    if (this.trigT > 3.2 && this.heat > 0.45 && this.station.crew.alive && this.time >= (this.burstCallT || 0)) {
      this.burstCallT = this.time + 45;
      this.audio.shoutLine('Bursts', 0.9, 0.35);
    }
    if (this.heat < 0.5) this.hotCalled = false;
    // The hot barrel hisses until it has cooled, quieter as it cools.
    if (this.overheated || this.audio.hiss) this.audio.barrelHiss(this.overheated && !this.over ? 0.25 + (this.heat - 0.4) * 1.25 : 0);
    // Running between nests: crouched dash along the line.
    if (this.switchT > 0) {
      this.switchT = Math.max(0, this.switchT - dt);
      const k = 1 - this.switchT / SWITCH_TIME, e = k * k * (3 - 2 * k);
      this.yawObj.position.lerpVectors(this.switchFrom, this.station.mount, e);
      this.yawObj.position.y += Math.sin(k * Math.PI) * 0.35 + Math.abs(Math.sin(k * Math.PI * 6)) * 0.06 * Math.sin(k * Math.PI);
      this.playerPos.lerpVectors(this.switchFrom, this.station.aimPos, e);
    } else this.playerPos.copy(this.station.aimPos);
    const canFire = this.firing && !this.over && this.reloading === 0 && !this.overheated && this.ammo > 0 && this.switchT === 0;
    if (canFire) {
      this.fireAcc += dt * FIRE_RATE;
      while (this.fireAcc >= 1) { this.fireAcc -= 1; this.fireShot(); if (this.ammo <= 0) { this.reload(); break; } }
    } else {
      this.fireAcc = Math.min(this.fireAcc, 1);
      this.sustained = Math.max(0, this.sustained - dt * 1.5);
      if (this.firing && this.ammo <= 0 && this.reloading === 0) this.reload();
    }
    for (const st of this.stations) st.update(dt);

    // Gun visuals
    const g = this.gun;
    g.light.intensity *= 0.5;
    if (g.light.intensity < 0.5) { g.light.intensity = 0; g.flash.visible = false; }
    // Integrate recoil springs (stiff, well damped) so each shot is a sharp kick.
    const r = this.rec;
    // Fixed small substeps keep the stiff springs stable at any frame rate.
    const steps = Math.ceil(dt / (1 / 240)), h = dt / steps;
    const spring = (x, v, k, c) => { for (let i = 0; i < steps; i++) { v += (-k * x - c * v) * h; x += v * h; } return [x, v]; };
    [r.z, r.vz] = spring(r.z, r.vz, 700, 32);
    [r.x, r.vx] = spring(r.x, r.vx, 420, 24);
    [r.y, r.vy] = spring(r.y, r.vy, 380, 22);
    [r.r, r.vr] = spring(r.r, r.vr, 300, 20);
    r.bolt = Math.max(0, r.bolt - dt * FIRE_RATE * 1.6);
    this.gunPos.lerpVectors(this.gunBase, this.gunAds, this.zoomT);
    const buzz = canFire ? 0.0025 : 0; // vibration while firing
    g.group.position.set(
      this.gunPos.x + (Math.random() - 0.5) * buzz,
      this.gunPos.y + r.x * 0.06 + (Math.random() - 0.5) * buzz,
      this.gunPos.z + r.z * 0.045);
    g.group.rotation.x = r.x * 0.06;
    g.group.rotation.y = Math.atan2(this.gunPos.x, 60) + r.y * 0.03; // barrel converges on the crosshair ~60 m out
    g.group.rotation.z = r.r * 0.03;
    g.bolt.position.z = -0.12 + Math.sin(Math.min(1, r.bolt) * Math.PI) * 0.06;
    g.heatMat.emissive.setRGB(this.heat * 0.9, this.heat * 0.18, 0);
    // Reload animation: dip and roll the gun.
    const rl = this.reloading > 0 ? Math.sin((1 - this.reloading / this.reloadTime) * Math.PI) : 0;
    const sw = this.switchT > 0 ? Math.sin((1 - this.switchT / SWITCH_TIME) * Math.PI) : 0; // gun carried low while running
    g.group.position.y -= sw * 0.35; g.group.rotation.x -= sw * 0.6;
    g.group.rotation.z += rl * 0.35; g.group.position.y -= rl * 0.08;
    // Camera takes a little of the kick.
    if (!this.cinema) this.camera.rotation.x = r.x * 0.012;

    // Belt: slides toward the feed after each shot, swings with gun movement.
    this.beltFeed = Math.max(0, this.beltFeed - dt * FIRE_RATE * 1.8);
    const yawVel = (this.yaw - this.lastYaw) / Math.max(dt, 1e-3);
    this.lastYaw = this.yaw;
    const bs = this.beltSway, bv = this.beltSwayV;
    bv.x += (-bs.x * 60 - bv.x * 3 + yawVel * 1.2 + r.vr * 0.4) * dt;
    bv.y += (-bs.y * 60 - bv.y * 3 + r.vz * 1.5) * dt;
    bs.x = THREE.MathUtils.clamp(bs.x + bv.x * dt, -0.08, 0.08);
    bs.y = THREE.MathUtils.clamp(bs.y + bv.y * dt, -0.06, 0.06);
    const beltAmmo = this.reloading > 0 ? (this.reloading < this.reloadTime * 0.35 ? BELT : 0) : this.ammo;
    if (this.reloading > 0 && this.reloading < this.reloadTime * 0.35 && !this.beltLoaded) { this.beltLoaded = true; this.beltFeed = 12; }
    if (this.reloading === 0) this.beltLoaded = false;
    g.updateBelt(this.beltFeed, bs, beltAmmo, canFire ? 0.006 : 0);

    // Feed cover pops up while the new belt is laid in, then slams shut.
    const rf = this.reloading > 0 ? 1 - this.reloading / this.reloadTime : 1;
    // After firing the barrel goes on smoking a little: wisps curl from the muzzle and jacket.
    const firingNow = canFire && this.firing;
    this.afterSmoke = Math.max(0, this.afterSmoke - dt * 0.09);
    g.tick(dt, this.reloading > 0 && rf > 0.04 && rf < 0.86 ? 1 : 0, firingNow ? 0 : Math.min(1, this.afterSmoke + this.heat * 0.3),
      (p, k, m) => this.particles.wisp(p, k, m));
    // After a long burst: a plume rolling off the barrel and drifting away downwind, thinning
    // as it cools (still trailing a little while the gun keeps firing).
    if (!firingNow) this.burstLen = 0;
    this.plumeLoad = Math.max(0, this.plumeLoad - (firingNow ? 0 : dt * 0.1 * (1 - this.heat * 0.5)));
    const wet = this.weather.cur.rain;
    g.plume(dt, this.plumeLoad * (firingNow ? 0.3 : 1) + (wet > 0.2 && this.heat > 0.35 ? this.heat * 0.4 : 0),
      (p, k, sx, sz) => this.particles.barrelSmoke(p, k, sx, sz, wet));
    // Hot barrel smokes, heavily when overheated, and keeps smoking as it cools.
    if (this.heat > 0.22) {
      this.heatSmokeAcc += dt * (this.heat - 0.2) * (this.overheated ? 70 : 32);
      while (this.heatSmokeAcc >= 1) {
        this.heatSmokeAcc--;
        g.vents[(Math.random() * g.vents.length) | 0].getWorldPosition(_v);
        this.particles.heatSmoke(_v, this.heat);
      }
    }
    this.zoomT += ((this.zoom ? 1 : 0) - this.zoomT) * Math.min(1, dt * 10);
    this.fovPunch = Math.max(0, this.fovPunch - dt * 2.5);
    const fov = THREE.MathUtils.lerp(this.baseFov, 32, this.zoomT) + this.fovPunch * 7;
    if (!this.cinema && Math.abs(fov - this.camera.fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    this.yawObj.rotation.y = this.station.facing + this.yaw;
    this.pitchObj.rotation.x = this.pitch - (this.switchT > 0 ? Math.sin((1 - this.switchT / SWITCH_TIME) * Math.PI) * 0.25 : 0);
    this.shake = Math.max(0, this.shake - dt * 2.5);
    const s = this.shake * 0.03 * (this.opts.shake ?? 1);
    if (!this.cinema) this.camera.position.set(this.camBase.x + (Math.random() - 0.5) * s, this.camBase.y + (Math.random() - 0.5) * s, this.camBase.z);

    // Battlefield: wind veers slowly, fires burn, smoke screens, horizon flashes.
    // The wind holds to the battle's heading (weather.js), wandering a little either side of it.
    const wh = (this.weather.windHeading || 0) + Math.sin(this.time * 0.021) * 0.22 + Math.sin(this.time * 0.057) * 0.08;
    this.wind.set(Math.cos(wh) * 1.25, 0, Math.sin(wh) * 1.25).multiplyScalar(this.weather.windStrength);
    this.updateTrees(dt);
    for (const gb of this.gibs) {
      gb.t -= dt;
      if (gb.t > 0 && Math.random() < 0.6) this.particles.debris.spawn(gb.body.position, { x: 0, y: 0.5, z: 0 }, 0.035, 0x6a0a0a, 0.6);
    }
    this.gibs = this.gibs.filter((gb) => gb.t > 0);
    this.updateFires(dt);
    this.flameLight.intensity = this.flameGlow * (25 + Math.random() * 15);
    this.flameGlow = Math.max(0, this.flameGlow - dt * 3);
    this.hud.burn(this.flameGlow);
    this.horizonT -= dt;
    if (this.horizonT <= 0) {
      this.horizonT = 0.8 + Math.random() * 3;
      const x = (Math.random() - 0.5) * 300, z = -215 - Math.random() * 15;
      this.horizonFlash.position.set(x, heightAt(x, z) + 2 + Math.random() * 4, z);
      this.horizonFlash.scale.setScalar(4 + Math.random() * 7);
      this.horizonFlash.visible = true; this.horizonFlashT = 0.12 + Math.random() * 0.1;
      if (Math.random() < 0.4) this.audio.explosion(230, x / 150);
    }
    if (this.horizonFlashT > 0 && (this.horizonFlashT -= dt) <= 0) this.horizonFlash.visible = false;
    if (!this.inBreak && this.wave >= 2) {
      this.screenT -= dt;
      if (this.screenT <= 0) { this.screenT = 35 + Math.random() * 30; this.smokeScreen(); }
    }

    // Tracers (glowing at night)
    this.tracerGlow.setDark(this.nightDark());
    for (const t of this.tracers) {
      if (!t.active) { if (t.streak.visible) this.tracerGlow.place(t, this.camera, 1.3); continue; }
      t.t += dt * 420;
      if (t.t >= t.len) {
        t.active = false; t.mesh.visible = false;
        this.tracerGlow.place(t, this.camera, 1.3);
        // Some skip off the ground or a wall and go spinning up into the sky.
        if (t.bounce) {
          t.bounce = false;
          _v.subVectors(t.to, t.from).normalize();
          _v2.set(_v.x * 0.6 + (Math.random() - 0.5) * 0.9, 0.35 + Math.random() * 0.8, _v.z * 0.6 + (Math.random() - 0.5) * 0.9).normalize();
          const p0 = t.to.clone();
          this.spawnTracer(p0, _v2.multiplyScalar(25 + Math.random() * 50).add(p0));
        }
        continue;
      }
      t.mesh.position.lerpVectors(t.from, t.to, Math.min(1, (t.t + 1.3) / t.len));
      t.mesh.lookAt(t.to);
      this.tracerGlow.place(t, this.camera, 1.3);
    }

    // Incoming tracers: whine and crack as they pass close by.
    this.camera.getWorldPosition(_v2);
    for (const t of this.etracers) {
      if (!t.active) continue;
      t.t += dt * 330;
      if (t.t >= t.len) { t.active = false; t.mesh.visible = false; this.tracerGlow.place(t, this.camera, 1.6); continue; }
      t.mesh.position.lerpVectors(t.from, t.to, Math.min(1, (t.t + 1.6) / t.len));
      t.mesh.lookAt(t.to);
      this.tracerGlow.place(t, this.camera, 1.6);
      if (!t.whizzed && t.mesh.position.distanceToSquared(_v2) < 9) {
        t.whizzed = true;
        if (Math.random() < 0.5) this.audio.snap(); else this.audio.whiz();
      }
    }

    // Enemies
    // The officers on the field, once a frame (each man looks for one near him to rally to).
    const offs = (this._officers ||= []); offs.length = 0;
    for (const o of this.enemies) if (o.alive && o.officer) offs.push(o);
    for (const e of this.enemies) if (e.alive) this.updateEnemy(e, dt);
    this.enemies = this.enemies.filter((e) => e.alive);
    this.updateMedics(dt);
    this.updateMortars(dt);
    for (const t of this.teams) if (!t.done) t.update(dt);
    for (const d of this.dogs) d.update(dt);
    this.dogs = this.dogs.filter((d) => !d.done);
    this.updateRelief(dt);

    // Vehicles, aircraft and bombs
    for (const v of this.vehicles) v.update(dt);
    this.vehicles = this.vehicles.filter((v) => !v.done);
    // Keep only a few burnt-out hulks around.
    while (this.vehicles.filter((v) => v.wreck).length > 6) {
      const i = this.vehicles.findIndex((v) => v.wreck);
      const old = this.vehicles.splice(i, 1)[0];
      this.wreckProps = this.wreckProps.filter((m) => !old.hitMeshes.includes(m));
      old.dispose();
    }
    for (const v of this.vehicles) v.syncBody?.();
    this.keepClearOfVehicles(dt);
    for (const p of this.planes) p.update(dt);
    this.planes = this.planes.filter((p) => !p.done);
    for (const b of this.bombs) {
      b.vel.y -= 9.8 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.lookAt(_v.copy(b.mesh.position).add(b.vel));
      if (b.mesh.position.y < Math.max(heightAt(b.mesh.position.x, b.mesh.position.z), waterLevel(b.mesh.position.x, b.mesh.position.z))) {
        b.done = true; this.scene.remove(b.mesh);
        this.explode(b.mesh.position.clone(), 7, 12);
      }
    }
    this.bombs = this.bombs.filter((b) => !b.done);

    // Grenades
    for (const gr of this.grenades) {
      gr.fuse -= dt;
      if (!gr.landed) {
        gr.vel.y -= 9.8 * dt;
        gr.mesh.position.addScaledVector(gr.vel, dt);
        gr.mesh.rotation.x += dt * 12;
        const gh = heightAt(gr.mesh.position.x, gr.mesh.position.z);
        // Parapets stop grenades a little short of the guns.
        const gp = gr.mesh.position;
        const atWall = !gr.inNest && this.stations.some((st) => Math.hypot(gp.x - st.pos.x, gp.z - st.pos.z) < 1.7);
        if (gp.y < gh + 0.05 || (atWall && gp.y < gh + 0.8)) {
          gr.landed = true; gr.mesh.position.y = Math.max(gh + 0.05, gr.mesh.position.y);
          // In the pit: a man in it may grab it and hurl it back out, if he's quick.
          const st = gr.inNest;
          if (st && st.crew.alive && !gr.tried) {
            gr.tried = true;
            if (Math.random() < (st.isPlayer ? 0.45 : 0.3)) gr.tossT = 0.35 + Math.random() * 0.3;
          }
        }
      }
      if (gr.tossT != null && (gr.tossT -= dt) <= 0) {
        // Thrown out over the sandbags toward where it came from.
        gr.tossT = null; gr.landed = false;
        const st = gr.inNest; gr.inNest = null;
        const back = _v.set(gr.from.x - st.pos.x, 0, gr.from.z - st.pos.z).normalize();
        gr.vel.set(back.x * 9, 4.5, back.z * 9);
        gr.mesh.position.set(st.aimPos.x, st.aimPos.y + 0.2, st.aimPos.z);
        gr.fuse = Math.max(gr.fuse, 0.9);
        if (st.isPlayer) this.notify('Your loader threw the grenade back out!', 'good');
      }
      if (gr.fuse <= 0) {
        this.scene.remove(gr.mesh);
        // Burst in the pit itself: nothing between it and the men. Dealt with here rather than by
        // the blast's own sums, which at point-blank would kill you outright every time.
        const st = gr.inNest?.overrun ? null : gr.inNest;
        this.explode(gr.mesh.position.clone(), 4.5, 7, null, false, false, null, st);
        if (st) {
          if (st.isPlayer) {
            if (st.crew.alive && Math.random() < 0.5) st.hurt(45 + Math.random() * 45, 'blast');
            this.damage(26 + Math.round(Math.random() * 14), false, gr.mesh.position);
            this.shake = 1;
          } else if (st.crew.alive) st.hurt(60 + Math.random() * 60, 'blast');
        }
      }
    }
    this.grenades = this.grenades.filter((g2) => g2.fuse > 0);

    this.updateShells(dt);
    // Enemy aircraft overhead: our anti-aircraft guns open up, off along the line to one side (at
    // sea, the ship's other mounts, closer).
    if (!this.over && this.time >= (this.aaT || 0) && this.planes.some((v) => v.alive)) {
      this.aaT = this.time + 2.5 + Math.random() * 4;
      const sea = !!MAP.ship, side = Math.random() < 0.5 ? -1 : 1;
      this.audio.aaFire(sea ? 40 + Math.random() * 50 : 160 + Math.random() * 160, side * (0.4 + Math.random() * 0.5));
    }

    // The wave going in: somewhere out there an officer bawls the order ("Angriff!", "Kougekida!").
    if (!this.inBreak && !this.over && !this.attackCalled && !MAP.ship) {
      const e = this.enemies.find((x) => x.alive && x.pos.z > -112);
      if (e) {
        this.attackCalled = true;
        const d = e.pos.distanceTo(this.playerPos);
        this.audio.cry(LOOK.foe, 'attack', Math.max(0.12, Math.min(0.7, 1 - d / 160)), this.enemyPan(e), e.pers?.voice ?? 1, d);
      }
    }
    // The first of the wave in sight: someone sees them coming. "Here they come!"
    if (!this.inBreak && !this.over && !this.hereCalled && !MAP.ship && this.enemies.some((e) => e.alive && !e.isMedic && e.pos.z > -130)) {
      this.hereCalled = true;
      const ok = this.stations.filter((s) => !s.overrun && s.crew.alive), st = ok[(Math.random() * ok.length) | 0];
      if (st) this.radio.soon(0.2, 'line', 'HereThey', st);
    }
    // The first of the wave coming into range: a nest gives the order to open fire.
    if (!this.inBreak && !this.over && !this.openFireCalled && !MAP.ship && this.enemies.some((e) => e.alive && e.pos.z > -90)) {
      this.openFireCalled = true;
      const ok = this.stations.filter((s) => !s.overrun && s.crew.alive), st = ok[(Math.random() * ok.length) | 0];
      if (st) this.audio.shoutFire(st.isPlayer ? 1.2 : st.pos.distanceTo(this.playerPos), st.isPlayer ? 0.35 : this.panOf(st.pos));
    }
    for (const sys of this.systems) sys.update(dt);
    this.rushCryT = (this.rushCryT || 0) - dt;

    // Physics
    this.world.step(1 / 60, dt, 4);
    for (const r of this.ragdolls) r.update(dt);
    for (const w of this.looseWeapons) w.update(dt);
    while (this.looseWeapons.length > 12) this.looseWeapons.shift().dispose();
    this.particles.update(dt);
    this.env.update(this.time, this.weather.windStrength);
    this.deathCam.update(realDt);
    this.weather.update(dt);
    this.hud.update(this);
  }

  /** A camera of its own is flying (the intro or the last look at the battle): the gun's
   *  recoil, shake and zoom leave it alone. */
  /** The map being fought on (terrain.js MAP). */
  get map() { return MAP; }
  get cinema() { return !!(this.deathCam?.active || this.intro?.active); }

  /** The battlefield without the battle, for the intro's fly-over: time, wind, weather and
   *  sky, smoke from the wrecks and fires, the war in the distance. Nobody moves or attacks. */
  idle(dt) {
    this.time += dt;
    this.updateFires(dt);
    for (const s of [this.houseFires, this.skyWar, this.farBattle, this.litter]) s.update(dt);
    this.particles.update(dt);
    this.env.update(this.time, this.weather.windStrength);
    this.weather.update(dt);
  }

  /** Men and dogs on the field keep out of vehicles and their wrecks: anyone in a moving
   *  vehicle's way steps aside, anyone inside a hull is put out at its nearest side (with his
   *  own width), and a corpse lying in a vehicle's path is woken so its hull shoves it. */
  keepClearOfVehicles(dt) {
    const vs = this.vehicles;
    if (!vs.length) return;
    const R = 0.35, DOG = 0.3; // half a man's width (and a dog's)
    const fix = (m, r) => {
      const p = m.pos, x = p.x, z = p.z;
      for (const v of vs) {
        if (v.done || !v.half) continue;
        // In its way: out of the path sideways, at a brisk step (he's seen it coming).
        const side = v.inPath(p, r, 4 + Math.abs(v.speed));
        if (side != null) { v.sideAxis(_v3); p.addScaledVector(_v3, (side < 0 ? -1 : 1) * 3.2 * dt); }
        v.pushOut(p, r, 1.4 * dt); // round a hull at a walk
      }
      if (p.x !== x || p.z !== z) { m.rig.root.position.x += p.x - x; m.rig.root.position.z += p.z - z; }
    };
    for (const e of this.enemies) {
      // Riding, or pushing a stuck car: they belong where they are. (Men jumping down land
      // beside the car, already clear of it; a running hop doesn't carry anyone over a hull.)
      if (!e.alive || e.vehicle || e.pushJeep || e.state === 'ride') continue;
      fix(e, R);
    }
    for (const d of this.dogs) if (d.alive) fix(d, DOG);
    for (const m of this.squad) if (m.alive) fix(m, R);
    for (const m of this.runners) if (m.alive) fix(m, R);
    // Corpses: a settled one in front of a moving hull comes back to physics to be shoved.
    let woken = 0;
    for (const r of this.ragdolls) {
      if (!r.frozen || woken >= 3) continue;
      const tp = r.meshes[0].position;
      for (const v of vs) if (v.inPath(tp, 0.6, 1.5) != null) { r.unfreeze(); woken++; break; }
    }
  }

  render() {
    // Far ground goes soft; through the sights the focus moves out to where you're aiming.
    const z = this.zoomT || 0;
    this.dof.focus = 60 + z * 150; this.dof.range = 150 - z * 30; this.dof.amount = 0.9 - z * 0.2;
    if (this.deathCam.active) { this.dof.focus = this.deathCam.focus || 40; this.dof.range = 90; this.dof.amount = 0.6; }
    this.heatShimmer();
    if (!this.lightPool) this.lightPool = new LightPool(this.scene);
    if (this.lightPool.virtual.length === 0 || this.lightPool.dirty) { this.lightPool.collect(); this.lightPool.dirty = false; }
    this.lightPool.active = this.lightBudget ?? 4;
    this.lightPool.before(this.camera);
    this.dof.render(this.scene, this.camera);
    this.lightPool.after();
  }
  resize(w, h) {
    this.camera.aspect = w / h;
    // The field of view is vertical: on a tall screen (a tablet held upright, a split-screen
    // window) it widens so about 70° of the field stays in view across.
    const a = w / h;
    this.baseFov = a < 1 ? Math.min(100, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(35)) / a))) : a < 1.4 ? 78 : 68; if (this.cinema) { this.camera.updateProjectionMatrix(); return; } this.camera.fov = THREE.MathUtils.lerp(this.baseFov, 32, this.zoomT || 0); this.camera.updateProjectionMatrix(); }
}

// Game's methods kept in files of their own: enemy AI, the waves, and the artillery. They run
// as methods of Game (same `this`), so moving one between files changes nothing.
for (const part of [EnemyAI, Waves, Artillery]) {
  for (const k of Object.getOwnPropertyNames(part.prototype)) {
    if (k === 'constructor') continue;
    if (k in Game.prototype) throw new Error(`Game.${k} is defined twice`);
    Object.defineProperty(Game.prototype, k, Object.getOwnPropertyDescriptor(part.prototype, k));
  }
}
