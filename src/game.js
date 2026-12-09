import * as THREE from 'three';
import { getNumber, setItem } from './storage.js';
import { ARCADE_DEFAULTS } from './options.js';
import * as CANNON from 'cannon-es';
import { createTerrain, heightAt, raycastTerrain, scorch, setMap, waterLevel, MAP, MAPS, NEST } from './terrain.js';
import { createWater } from './water.js';
import { releasePack } from './dogs.js';
import { createEnvironment, WIRE_LINES, FLORA, floraFor, seasonOf } from './environment.js';
import { Radio } from './radio.js';
import { DepthOfField } from './dof.js';
import { RainFX } from './rainfx.js';
import { Tracks } from './tracks.js';
import { Blood } from './blood.js';
import { WallMarks } from './marks.js';
import { Casings } from './casings.js';
import { BoomLights } from './boomlight.js';
import { Searchlights } from './searchlights.js';
import { HouseFires } from './housefire.js';
import { EnemyArtillery } from './enemyarty.js';
import { Markers } from './markers.js';
import { Litter } from './litter.js';
import { Objective } from './objective.js';
import { DeathCam } from './deathcam.js';
import { Cover } from './cover.js';
import { Paradrops } from './paras.js';
import { Gliders } from './gliders.js';
import { Impacts } from './impacts.js';
import { SkyWar } from './skywar.js';
import { FarBattle } from './farbattle.js';
import { OurLine } from './ourline.js';
import { AirSupport } from './airsupport.js';
import { TracerGlow } from './tracerglow.js';
import { buildSoldier, animateSoldier, Ragdoll, LooseWeapon, GROUP, rollLook, LOOK } from './soldier.js';
import { rollPersonality } from './personality.js';
import { buildGun } from './gun.js';
import { Particles } from './particles.js';
import { createStations, crewLabel, SOAK_PER_SHOT, SOAK_DRAIN, soakHeat, soakCool, climate } from './stations.js';
import { Jeep, Tank, FlameTank, Plane } from './vehicles.js';
import { Weather } from './weather.js';
import { SniperTeam, MGNest } from './teams.js';
import { MISSIONS } from './campaign.js';
import { ReliefRunner } from './relief.js';
import { Rifleman, squadSize } from './squad.js';
import { LightPool } from './lightpool.js';

/** Arcade toggles (options page); they only apply in arcade mode. */
/** Arcade: strikes ready at the start (and the most the battery holds); one more every 4 s. */
const ARCADE_ARTY = 5;
const ARTY_HELD = 3;
// The reload timer stops at ARTY_HELD, but winning a wave or a supply drop is a reward on top
// of that (intended), up to ARTY_BANK, so a long endless run can't pile up strikes.
const ARTY_BANK = 6;
const FLARES_HELD = 3;        // flares in hand at most          // strikes the battery keeps ready at most (outside Arcade)
// One list of the arcade rules and their defaults: options.js.
export { ARCADE_DEFAULTS };

const FIRE_RATE = 14;        // rounds per second
const BELT = 250;
const RELOAD_TIME = 3.2;
const RELOAD_LOADER = 1.9;   // with a loader feeding the new belt
const SWITCH_TIME = 1.1;
const HEAT_PER_SHOT = 0.0105;
const COOL_RATE = 0.24;

const MAX_CORPSES = 28;
const YAW_LIMIT = 1.75, PITCH_MIN = -0.38, PITCH_MAX = 0.6;
// How much of what hits a nest gets through, by how it is built (terrain.js NEST).
const NEST_GUARD = { hasty: 1.25, deep: 0.8, pit: 0.85, wall: 0.95 };
const JUMP_TIME = 0.55;
// Arcade difficulty: how the waves are scaled on each level.
export const ARCADE_LEVELS = {
  easy: { name: 'RECRUIT', men: 0.5, alive: 0.6, hp: 0.8, aim: 0.65, speed: 0.92, gap: 1.5, armour: -1, extra: -1, air: 1.6, breakT: 1.4,
    note: 'Half the men, slower and worse shots, less armour, longer breathers' },
  normal: { name: 'REGULAR', men: 1, alive: 1, hp: 1, aim: 1, speed: 1, gap: 1, armour: 0, extra: 0, air: 1, breakT: 1,
    note: 'Arcade as it comes: up to 160 men a wave' },
  hard: { name: 'VETERAN', men: 1.25, alive: 1.15, hp: 1.2, aim: 1.25, speed: 1.05, gap: 0.8, armour: 1, extra: 0, air: 0.8, breakT: 0.85,
    note: 'More men, tougher and better shots, an extra tank and scout car, shorter breathers' },
  insane: { name: 'HELL', men: 1.5, alive: 1.25, hp: 1.4, aim: 1.5, speed: 1.1, gap: 0.6, armour: 2, extra: 1, air: 0.6, breakT: 0.7,
    note: 'Everything they have: up to 240 men a wave, two more tanks, more mortars, snipers and planes' },
};
// How readily each way of crossing the ground makes for cover (personality.js: gait).
const COVER_GAIT = { hopper: 0.9, creep: 0.75, bound: 0.6, weave: 0.45, straight: 0.12 };
const MAX_FIRES = 26;

const _shA = new THREE.Vector3(), _shB = new THREE.Vector3(), _shC = new THREE.Vector3(), _shX = new THREE.Vector3(), _shY = new THREE.Vector3(), _shZ = new THREE.Vector3();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _dir = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const _w = new THREE.Vector3(), _w2 = new THREE.Vector3(), _w3 = new THREE.Vector3(); // scratch that must not alias _v/_v2
const raycaster = new THREE.Raycaster();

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

  /** How hard wave `w` hits. Everything ramps a little every wave; our line has guns, a rifle
   *  squad, replacements and artillery to answer it. */
  difficulty(w) {
    const k = Math.max(0, w - 1);
    const tiers = ['Probing attack', 'Probing attack', 'Assault', 'Assault', 'Heavy assault', 'Heavy assault', 'Heavy assault', 'All-out assault', 'All-out assault', 'All-out assault'];
    const D = {
      tier: tiers[Math.min(k, tiers.length - 1)] + (w > 10 ? ` +${w - 10}` : ''),
      // How many come on foot: 30 in the first wave, up to 90; Arcade throws in everything it can.
      men: this.arcadeOn ? Math.min(160, Math.round(50 + k * 14)) : Math.min(90, Math.round(30 + k * 8)),
      menCap: this.arcadeOn ? 160 : 90,
      maxAlive: this.arcadeOn ? Math.min(Math.round(50 + w * 4), 80) : Math.min(Math.round(36 + w * 3), 64), // out there at once
      groupMin: 10, groupMax: 15,                              // they come on in groups of 10-15
      groupGap: Math.max(this.arcadeOn ? 3 : 4.5, (14 - w * 0.9) * (this.arcadeOn ? 0.6 : 1)), // seconds between groups
      gap: Math.max(0.22, 1.5 - w * 0.13),                     // seconds between men joining
      hp: Math.min(1.7, 1 + k * 0.04),                         // better kit, more determined men
      speed: Math.min(1.3, 1 + k * 0.02),
      aim: Math.min(2.6, 1.1 + k * 0.14),                      // their riflemen shoot straighter
      grenadier: Math.min(0.45, 0.12 + w * 0.028),
      flamer: Math.min(0.3, 0.06 + (w - 2) * 0.04),
      rush: w >= 2 ? Math.min(0.65, 0.18 + (w - 2) * 0.07) : 0, // chance a spawn is a whole group together
      group: Math.min(12, 4 + Math.floor(w * 0.8)),             // the most men in one group
      smoke: Math.min(0.85, 0.4 + w * 0.04),
      smg: 0.32,                                               // share of submachine gunners
      jeeps: Math.min(1 + Math.floor((w - 2) / 2), 4),
      tanks: w >= 4 ? Math.min(1 + Math.floor((w - 4) / 3), 3) : 0,
      mortars: w >= 3 ? Math.min(1 + Math.floor((w - 3) / 2), 4) : 0,
      snipers: w >= 2 ? Math.min(1 + Math.floor((w - 2) / 3), 3) : 0,
      mgnests: w >= 4 ? Math.min(1 + Math.floor((w - 4) / 3), 3) : 0,
      dogPacks: w >= 3 ? Math.min(1 + Math.floor((w - 3) / 2), 4) : 0,
      planeGap: Math.max(16, 42 - w * 2.2),
      breakT: Math.max(6, 10 - w * 0.3),
    };
    if (this.arcadeOn) {
      // The arcade difficulty level scales the whole wave.
      const L = this.arcadeLevel;
      D.men = Math.round(D.men * L.men); D.menCap = Math.round(D.menCap * L.men);
      D.maxAlive = Math.min(100, Math.round(D.maxAlive * L.alive));
      D.hp *= L.hp; D.aim *= L.aim; D.speed *= L.speed;
      D.groupGap *= L.gap; D.planeGap *= L.air; D.breakT *= L.breakT;
      if (w >= 4) D.tanks = Math.max(0, D.tanks + L.armour);
      if (w >= 2) D.jeeps = Math.max(0, D.jeeps + L.armour);
      if (w >= 3) { D.mortars = Math.max(0, D.mortars + L.extra); D.snipers = Math.max(0, D.snipers + L.extra); }
    }
    // At sea there is nobody to come across the field: every wave is an air raid, more aircraft
    // each time and more of them kamikazes. On a Pacific island some of the aircraft are too.
    if (MAP.ship) {
      const L = this.arcadeOn ? this.arcadeLevel : null;
      Object.assign(D, { men: 0, menCap: 0, jeeps: 0, tanks: 0, mortars: 0, snipers: 0, mgnests: 0, dogPacks: 0, planeGap: Infinity,
        raid: Math.round((3 + w * 2) * (L ? L.men : 1)), raidGap: Math.max(3.5, 10 - w * 0.6) * (L ? L.air : 1), kamikaze: Math.min(0.85, 0.25 + w * 0.07) });
    } else if (MAP.id === 'island') {
      D.kamikaze = w >= 3 ? 0.2 : 0; D.dogPacks = 0; D.tanks = Math.min(D.tanks, 1);
    }
    return D;
  }

  /** Where the best score is kept: Arcade keeps one for each difficulty level. */
  get bestKey() {
    const lvl = this.opts.arcadeLevel || 'normal';
    return this.arcadeOn ? 'mg_best_arcade' + (lvl !== 'normal' ? '_' + lvl : '') : 'mg_best';
  }

  get arcadeLevel() { return ARCADE_LEVELS[this.opts.arcadeLevel] || ARCADE_LEVELS.normal; }

  /** Time of day for an endless wave: mostly day, with dawn and dusk attacks and night raids later on. */
  randomTod(w) {
    // A night once fallen usually holds for a second wave.
    if (this.weather.tod === 'night' && !this.nightHeld && Math.random() < 0.75) { this.nightHeld = true; return 'night'; }
    this.nightHeld = false;
    if (w >= 3 && (w % 4 === 3 || Math.random() < 0.2)) return 'night';
    const r = Math.random();
    return w >= 2 && r < 0.3 ? (r < 0.15 ? 'dawn' : 'dusk') : 'day';
  }

  reset() {
    if (this.lightPool) this.lightPool.dirty = true; // the map's lights may have changed
    this.deathCam.stop(); this.audio.fadeTo(1, 0.4);
    this.cover.t = 0; this.rushCryT = 0; this.incomingCallT = 0; this.hitCallT = 0; this.spotCallT = {}; this.paras.reset(); this.gliders.reset(); this.impacts.reset(); this.skyWar.reset(); this.farBattle.reset(); this.air.reset();
    this.radio.reset();
    this.tracks.clear(); this.blood.clear(); this.marks.clear(); this.casings.clear(); this.booms.clear(); this.searchlights.place(); this.houseFires.reset(); this.enemyArty.reset();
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
    this.enemies = []; this.ragdolls = []; this.grenades = []; this.shells = []; this.fireMissions = [];
    this.markers.clear();
    this.yaw = 0; this.pitch = -0.06;
    this.health = 100;
    this.ammo = BELT; this.reloading = 0;
    this.heat = 0; this.soak = 0; this.overheated = false;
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

  callArtillery() {
    if (this.over) return;
    // Nothing to fire yet: you ask Command where it is, and hear it's still reloading.
    if (this.arty <= 0) { if (this.artyNext != null) this.radio.voCue('artillery_wait', { sign: 'able1' }); return; }
    this.arty--;
    // The barrage comes down where the gunner is aiming: he calls the fall of shot onto his sights.
    const c = this.aimPoint(new THREE.Vector3());
    c.z = Math.min(c.z, -22); // never on our own trench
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
      const t = lead + flight + i * gap + Math.random() * 0.2; last = Math.max(last, t);
      this.shells.push({ pos: p, t, friendly: true, mission: true, fall: i === 0 });
    }
    this.markers.expire(mark, 0);
    this.hud.banner('ARTILLERY ON THE WAY', 1.5);
  }

  // ------------------------------------------------------------ waves
  startWave() {
    this.wave++;
    if (this.mode === 'campaign') this.missionWave++;
    this.inBreak = false; this.openFireCalled = false; this.attackCalled = false;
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

  /** A destroyer's salvo: a few heavy shells on a tank or a knot of men well out in the field. */
  navalSalvo() {
    const far = this.enemies.filter((e) => e.alive && !e.isMedic && e.pos.z < -40);
    const tanks = this.vehicles.filter((v) => v.alive && v.kind === 'tank' && v.pos.z < -35);
    if (!far.length && !tanks.length) return false;
    const tgt = tanks.length ? tanks[(Math.random() * tanks.length) | 0].pos : far[(Math.random() * far.length) | 0].pos;
    for (let i = 0; i < 4; i++) {
      const p = new THREE.Vector3(tgt.x + (Math.random() - 0.5) * 10, 0, Math.min(-30, tgt.z + (Math.random() - 0.5) * 10));
      this.shells.push({ pos: p, t: 1.6 + i * 0.22 + Math.random() * 0.15, r: 6.5, p: 12, friendly: true });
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
      this.shells.push({ pos: p, t: 1.4 + i * 0.13 + Math.random() * 0.1, r: 4.5, p: 8, friendly: true });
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
      this.shells.push({ pos: new THREE.Vector3(x, 0, z), t: 0.6 + i * 0.5 + Math.random() * 0.4, r: 4.5, p: 9, whistle: true });
    }
    this.spawnTimer = 9; // the infantry waits for the guns to lift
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
    const rig = buildSoldier({ grenadier, officer, weapon, scale: pers.size, build: pers.build, lean: pers.lean, medic: !!force.medic, sapper: sapper && O.kind !== 'pass', look: rollLook({ officer, archetype: pers.archetype }) });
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
      this.shells.push({ pos: p, t: 5.5 + Math.random(), r: 4.5, p: 8, whistle: true });
    }
  }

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

  /** Stretcher parties come for men who are down and can't get back on their own. */
  updateMedics(dt) {
    this.medicT -= dt;
    if (this.medicT > 0 || this.inBreak || this.over) return;
    this.medicT = 3 + Math.random() * 4;
    if (this.enemies.filter((e) => e.alive && e.isMedic).length >= 2) return;
    const p = this.enemies.find((e) => e.alive && !e.isMedic && !e.vehicle && !e.medic &&
      (e.crippled || e.state === 'down') && e.pos.z < -10 && e.pos.z > -105);
    if (!p) return;
    this.spawnEnemy({ medic: true, patient: p, x: p.pos.x + (Math.random() - 0.5) * 16, z: -112 - Math.random() * 5 });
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

  addFire(pos, life, scale = 1, kind = 'fire', follow = null) {
    if (this.fires.length >= MAX_FIRES) {
      const i = this.fires.findIndex((f) => f.life !== Infinity);
      if (i < 0) return; this.fires.splice(i, 1);
    }
    this.fires.push({ pos, life, scale, kind, follow, acc: 0, pacc: 0, plume: kind === 'fire' && scale > 0.8 });
  }

  updateFires(dt) {
    for (const f of this.fires) {
      f.life -= dt;
      if (f.follow) f.pos.copy(f.follow.position);
      const fade = Math.min(1, f.life / 3);
      if (f.kind === 'screen') {
        f.acc += dt * 5 * fade;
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
    const spread = 0.003 + this.sustained * 0.011 + this.heat * 0.012;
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
      const dmg = ud.part === 'head' ? 200 : ud.part === 'torso' ? 55 : 34;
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

  explode(pos, radius, power, source, incendiary = false, _armour = false, spare = null) {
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
    if (!burn && n >= 8 && this.health > 0 && this.time >= (this.hitCallT || 0)) { this.hitCallT = this.time + 7; this.audio.shoutHit(0.4, 0); }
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
    this.firing = false;
    const key = this.bestKey;
    const best = Math.max(this.score, getNumber(key));
    setItem(key, best);
    this.hud.gameOver(this, best);
    this.deathCam.start();
  }

  // ------------------------------------------------------------ enemy AI
  updateEnemy(e, dt) {
    if (e.state === 'torch') { this.updateTorch(e, dt); return; }
    if (e.state === 'para') { if (e.para) this.paras.updateMan(e, dt); else e.state = 'advance'; return; }
    if (e.state === 'ride') { this.updateRider(e, dt); return; }
    if (e.state === 'dragged') { this.updateDragged(e, dt); return; }
    if (e.team && e.team.withdrawn && e.state !== 'medicLeave') { e.state = 'medicLeave'; }
    // Objective: the nearest nest still holding out.
    if (e.target.overrun) e.target = this.pickStation(e.pos);
    const T = e.target.aimPos;
    const toP = _v.set(T.x - e.pos.x, 0, T.z - e.pos.z);
    const dist = toP.length();
    toP.normalize();
    const pe = e.pers;
    // Reaching a nest with nobody left alive in it: it falls.
    if (dist < 2.6 && !e.isMedic && !e.target.isPlayer && !e.target.crew.alive && !e.target.overrun) this.overrunStation(e.target);
    e.suppress = Math.max(0, e.suppress - dt * (0.5 + pe.courage * 0.6));
    // Fear fades, much faster with an officer close by to rally the men.
    const rally = this._officers.some((o) => o !== e && o.pos.distanceToSquared(e.pos) < 625);
    e.fear = Math.max(0, e.fear - dt * (0.08 + (rally ? 0.3 : 0)));
    e.stateT -= dt;
    e.voiceT -= dt;
    if (e.jumpT > 0) {
      e.jumpT -= dt;
      if (e.jumpT <= 0) this.enemySound(e, 'land');
    }
    // Bleeding wounds drip and slowly drain the soldier.
    if (e.bleed > 0) {
      e.hp -= e.bleed * dt;
      if (Math.random() < dt * e.bleed * 1.2) {
        _v2.setFromMatrixPosition(e.rig.parts.torso.matrixWorld);
        this.particles.debris.spawn(_v2, { x: (Math.random() - 0.5), y: 0, z: (Math.random() - 0.5) }, 0.04, 0x6a0a0a, 0.8);
      }
      if (e.voiceT <= 0 && Math.random() < dt * 0.25) { e.voiceT = 2; this.enemyVoice(e, 'dyingGroan'); }
      if (e.hp <= 0) { this.killEnemy(e, { part: 'torso', point: e.pos, dir: _v2.set(0, -1, 0), impulse: 4, cause: 'bleed' }); this.score += 75; return; }
    }

    // The gun facing him goes quiet (a new belt going in, an overheated barrel, the gunner
    // changing guns): up and run while it can't fire.
    if (!e.team && !e.isMedic && dist < 140 && this.gunQuiet(e.target)) {
      if (e.rushT === undefined) e.rushT = 0.25 + Math.random() * 0.8 * (1.4 - pe.aggression);
      else if (e.rushT > 0 && (e.rushT -= dt) <= 0) {
        e.rushing = true; e.cov = null; e.suppress = 0;
        if (e.state === 'prone' && e.proneFire <= 0 && !e.crippled) { e.state = 'getup'; e.stateT = 0.3; }
        else if (e.state === 'crouch' || e.state === 'kneel') { e.state = 'advance'; e.stateT = 3; }
        if (this.rushCryT <= 0 && dist < 90) { this.rushCryT = 1.5 + Math.random() * 2; this.enemyVoice(e, 'battleCry'); }
        if (!this.rushHint && e.target.isPlayer) { this.rushHint = true; this.notify('They rush when your gun goes quiet: reload behind the crew\'s fire', 'info'); }
      }
    } else if (e.rushT !== undefined) { e.rushT = undefined; e.rushing = false; }

    const upright = !e.isMedic && (e.state === 'advance' || e.state === 'aim' || e.state === 'kneel' || e.state === 'push' || e.state === 'remount');
    // Fear breaks the timid: they turn and run.
    if (upright && e.fear > 0.35 + pe.courage * 1.5 && !e.crippled) {
      e.state = 'flee'; e.stateT = 3 + Math.random() * 4;
      this.enemyVoice(e, 'panic');
    }
    // Heavy fire: duck, or throw themselves flat and crawl. Brave men shrug off more.
    if (upright && e.suppress > 1.2 + pe.courage * 2.4) {
      // Cover close by: run for it and throw himself down behind it.
      const near = e.state === 'advance' && !e.cov && !e.inCover && Math.random() < 0.45 + pe.agility * 0.45 ? this.cover.pick(e, T, 9, -2) : null;
      if (near) { e.cov = near; e.covT = 0; e.covDive = true; e.suppress *= 0.5; }
      else if (Math.random() < 0.35 + pe.agility * 0.4 && pe.aggression < 0.9) { e.state = 'fall'; e.stateT = 0.45; }
      else { e.state = 'crouch'; e.stateT = (1.6 - pe.courage) * (0.8 + Math.random()); }
    }

    let pose = 'run', moveSpeed = 0, rate = 12, faceDir = null;
    // Nobody left firing from it: rush in and take the nest.
    const storming = !e.target.isPlayer && !e.target.crew.alive && dist < 40;
    const ranged = !e.inj.disarmed && e.weapon !== 'flamer' && e.weapon !== 'none';
    const limp = e.inj.legL || e.inj.legR ? 0.55 : 1;
    let heading = null; // null = toward the nest
    switch (e.state) {
      case 'advance': {
        // Mortar men go back to their tube once they've recovered.
        if (e.team && !e.team.withdrawn) { e.state = 'mortarRun'; break; }
        // Engineers back up and on for the objective.
        if (e.sapper && !e.sapDone && this.objective.active) { e.state = 'sap'; break; }
        pose = e.jumpT > 0 ? 'jump' : 'run';
        moveSpeed = e.speed * limp * (e.jumpT > 0 ? 1.1 : 1) * (e.rushing ? 1.25 : 1);
        if (!e.cov) e.inCover = null;   // up and away from it
        // How this man crosses the ground (personality.js: gait).
        const gait = pe.gait;
        if (gait === 'creep' && e.jumpT <= 0 && dist > 12 && !storming) { pose = 'creep'; moveSpeed *= 0.66; }
        else if (gait === 'bound' && ranged && !storming && !e.rushing && !e.cov && dist > 20 && dist < 110 && limp === 1) {
          // Rush, drop, fire, rush again.
          moveSpeed *= 1.12;
          e.boundT = (e.boundT ?? 1.5 + Math.random() * 3) - dt;
          if (e.boundT <= 0 && e.jumpT <= 0) {
            e.boundT = 2.2 + Math.random() * 2.8;
            if (Math.random() < 0.6) { e.state = 'kneel'; e.stateT = 1.1 + Math.random() * 1.4; e.fireT = 0.45 + Math.random() * 0.4; }
            else { e.state = 'fall'; e.stateT = 0.45; }
            break;
          }
        }
        // Cover: dash from one piece of cover to the next (cover.js), more or less often by how
        // he crosses the ground; rounds cracking past send anyone looking for it. Not while the
        // gun is quiet: then they run straight for it.
        if (!storming && !e.rushing && limp === 1 && dist > 14) {
          if (!e.cov) {
            e.covCD = (e.covCD ?? Math.random() * 2) - dt;
            if (e.covCD <= 0 && e.jumpT <= 0) {
              e.covCD = 1.2 + Math.random() * 1.5;
              const want = (COVER_GAIT[gait] ?? 0.3) + Math.min(0.5, e.suppress * 0.25) + (1 - pe.courage) * 0.15;
              if (Math.random() < want) { e.cov = this.cover.pick(e, T, 22, 2.5); e.covT = 0; }
            }
          }
          if (e.cov) {
            const sp = this.cover.spot(e.cov, T, _w3);
            heading = _v2.set(sp.x - e.pos.x, 0, sp.z - e.pos.z);
            const dh = heading.length(); heading.normalize();
            moveSpeed *= 1.15; if (pose === 'creep') pose = 'run';
            e.covT += dt;
            if (dh < 1.0 || e.covT > 9) {
              const c = e.cov; e.cov = null; e.covUsed.add(c.key);
              if (e.covT <= 9) {
                e.inCover = c;
                // Throw himself down behind it, or drop to a knee and fire round it.
                if (e.covDive || ((c.kind === 'hole' || c.kind === 'log') && Math.random() < 0.6) || !ranged) { e.state = 'fall'; e.stateT = 0.4; }
                else { e.state = Math.random() < 0.6 ? 'kneel' : 'crouch'; e.stateT = (1.4 + Math.random() * 2.4) * (1.3 - pe.aggression * 0.5); e.fireT = 0.4 + Math.random() * 0.5; }
              }
              e.covDive = false;
              break;
            }
          }
        }
        if (limp === 1) {
          // Vault the wire, hop shell holes now and then (agile men more often).
          for (const wz of WIRE_LINES) {
            if (!e.jumped.includes(wz) && e.pos.z > wz - 2.2 && e.pos.z < wz) { e.jumped.push(wz); this.startJump(e); }
          }
          if (e.jumpT <= 0 && pe.gait !== 'straight' && pe.gait !== 'creep' && Math.random() < dt * 0.14 * pe.agility) this.startJump(e);
        }
        if (e.jumpT <= 0 && Math.random() < dt * (0.03 - pe.agility * 0.025 + (limp < 1 ? 0.05 : 0))) { e.state = 'fall'; e.stateT = 0.5; break; } // tripped
        // Berserkers bellow as they make their final charge.
        if (!e.cried && pe.aggression > 0.8 && dist < 40) { e.cried = true; this.enemyVoice(e, 'battleCry'); }
        if (e.grenadier && dist < 24 && !e.thrown && !e.inj.armR) { e.state = 'throw'; e.throwT = 0; break; }
        if (e.weapon === 'flamer' && !e.inj.disarmed && e.fuel > 0) {
          if (dist < e.flameRange) { e.state = 'flame'; e.flameT = 2.2; e.flameOn = true; }
          break;
        }
        if (!storming && dist < (ranged ? 5.5 : 3)) { e.state = 'aim'; e.stateT = 1.0; break; }
        if (e.stateT <= 0 && ranged && !storming && !e.rushing && !e.cov) {
          const r = Math.random();
          // Aggressive men rarely stop; cautious ones stop, kneel and go prone more.
          const stopChance = (e.grenadier ? 0.25 : 0.85 - pe.aggression * 0.6);
          if (dist < 95 && r < stopChance) {
            const r2 = Math.random();
            const proneChance = pe.aggression > 0.85 ? 0 : 0.1 + (1 - pe.courage) * 0.2;
            if (r2 < proneChance) { e.state = 'fall'; e.stateT = 0.45; break; }
            e.state = r2 < proneChance + 0.35 + pe.agility * 0.1 ? 'aim' : 'kneel';
            e.stateT = (1.4 + Math.random() * 1.8) * (1.4 - pe.aggression * 0.6); e.fireT = 0.6 + Math.random() * 0.5;
          } else if (dist < 45 && r < stopChance + 0.15 && pe.aggression < 0.6) { e.state = 'fall'; e.stateT = 0.45; } // crawl the last stretch
          else e.stateT = (2 + Math.random() * 3) * (0.6 + pe.aggression);
        }
        break;
      }
      case 'push': case 'remount': {
        // Jeep crew getting their stuck jeep out: shoulders to the tailgate, then back aboard.
        const v = e.pushJeep;
        if (!v || !v.alive || v.wreck || v.stopped || (e.state === 'push' && !v.stuck)) { e.state = 'advance'; e.stateT = 1; e.pushJeep = null; break; }
        if (e.state === 'remount') v.seatWorld(e.pushSeat, _w);
        else v.pushSpot(e.pushSide, _w);
        heading = _v2.set(_w.x - e.pos.x, 0, _w.z - e.pos.z);
        const d = heading.length();
        if (e.state === 'remount') {
          if (d < 0.9) { v.remount(e); return; }
          heading.normalize(); moveSpeed = e.speed * limp;
          break;
        }
        if (d > 0.3 && !(e.pushAt && d < 0.7)) {
          e.pushAt = false;
          heading.normalize(); moveSpeed = Math.min(e.speed * limp, d * 3 + 0.6);
          break;
        }
        // In place: lean in and heave together with the others.
        e.pushAt = true;
        heading.set(Math.sin(v.heading), 0, Math.cos(v.heading));
        faceDir = _v.copy(heading);
        e.pos.x += (_w.x - e.pos.x) * Math.min(1, dt * 4); e.pos.z += (_w.z - e.pos.z) * Math.min(1, dt * 4);
        pose = 'push'; rate = 7;
        e.phase = v.heaveT * 2.4 + e.pushSide * 0.25;
        const peak = Math.sin(e.phase);
        if (peak > 0.95 && !e.heaved) {
          e.heaved = true;
          if (Math.random() < 0.6) this.enemyVoice(e, 'heave');
          if (this.weather.mud > 0.1 || waterLevel(e.pos.x, e.pos.z) > e.pos.y) {
            this.particles.mud(_w2.set(e.pos.x, e.pos.y + 0.08, e.pos.z), _w.set(-heading.x * 2.5, 1.4, -heading.z * 2.5), 4);
          }
        } else if (peak < 0.5) e.heaved = false;
        break;
      }
      case 'aim': case 'kneel': {
        pose = e.state;
        e.fireT -= dt;
        if (e.fireT <= 0) { this.enemyShoot(e, dist); e.fireT = e.weapon === 'smg' ? 1.4 + Math.random() : dist < 6 ? 0.9 : 1.3 + Math.random(); }
        if ((e.stateT <= 0 && dist >= (ranged ? 5.5 : 3)) || storming) { e.state = 'advance'; e.stateT = 2.5 + Math.random() * 3; }
        break;
      }
      case 'crouch': {
        pose = 'crouch';
        if (e.stateT <= 0) { e.state = 'advance'; e.stateT = 1.5 + Math.random() * 2; }
        break;
      }
      case 'stagger': {
        // Knocked back a step by a hit to the body.
        pose = 'stagger'; rate = 16;
        moveSpeed = -1.2;
        if (e.stateT <= 0) { e.state = Math.random() < pe.aggression ? 'advance' : 'crouch'; e.stateT = 0.8 + Math.random(); }
        break;
      }
      case 'spin': {
        // Arm hit spins him round; he goes down on his back.
        pose = 'spin'; rate = 14;
        e.rig.root.rotation.y += e.spinDir * dt * 9 * Math.min(1, e.stateT * 2 + 0.3);
        if (e.stateT <= 0) { e.state = 'down'; e.stateT = (1.2 + Math.random() * 2) * (1.6 - pe.courage); this.enemySound(e, 'bodyDrop'); }
        break;
      }
      case 'down': {
        // Writhing on his back, then tries to get up. He might not manage it.
        pose = 'writhe'; rate = 8;
        e.phase += dt * 2.2;
        if (e.voiceT <= 0 && Math.random() < dt * 0.8) { e.voiceT = 1.5; this.enemyVoice(e, Math.random() < 0.5 ? 'pain' : 'dyingGroan', dist); }
        if (e.stateT <= 0) {
          const ok = Math.random() < 0.45 + pe.courage * 0.3 + pe.agility * 0.2 - e.getupFails * 0.2;
          if (ok) { e.state = 'getup'; e.stateT = 1.1 - pe.agility * 0.5; }
          else if (++e.getupFails >= 2) { e.crippled = true; e.wounded = true; e.state = 'fall'; e.stateT = 0.4; } // gives up, crawls
          else { e.stateT = 1 + Math.random() * 1.5; this.enemyVoice(e, 'pain'); }
        }
        break;
      }
      case 'fall': {
        // Dive forward onto the ground, sliding to a stop.
        pose = 'prone'; rate = 9;
        moveSpeed = e.speed * limp * Math.max(0, e.stateT / 0.5) * 0.9;
        if (e.stateT <= 0) {
          e.state = 'prone';
          this.enemySound(e, 'bodyDrop');
          e.stateT = e.crippled ? Infinity : e.stumble ? 0.7 + Math.random() * (1.4 - pe.courage) : (2 + Math.random() * 3.5) * (1.5 - pe.aggression);
          if (e.stumble) { e.stumble = false; e.fireT = 99; }
          e.fireT = 1 + Math.random() * 2;
        }
        break;
      }
      case 'prone': {
        rate = 8;
        if (e.proneFire > 0) {
          pose = 'proneAim'; e.proneFire -= dt;
          if (e.proneFire < 0.6 && !e.proneShot) { e.proneShot = true; this.enemyShoot(e, dist); }
        } else {
          pose = 'crawl';
          moveSpeed = (dist > 4 ? (e.crippled ? 0.35 : 0.5 + pe.agility * 0.4) : 0) * (e.rushing ? 1.6 : 1);
          // The crawl cycle keeps pace with the ground he covers (about 0.8 m a cycle); lying
          // still he stops crawling, and only shifts a little.
          e.phase += moveSpeed > 0 ? dt * (2 + moveSpeed * 5) : dt * 0.3;
          // One scrape per elbow pull (every half crawl cycle).
          const step = Math.floor(e.phase / Math.PI);
          if (moveSpeed > 0 && step !== e.crawlStep) { e.crawlStep = step; this.enemySound(e, 'crawl'); }
          e.fireT -= dt;
          if (ranged && e.fireT <= 0 && dist < 90) { e.proneFire = 1.4; e.proneShot = false; e.fireT = 2.5 + Math.random() * 2; }
        }
        if (e.stateT <= 0 && e.proneFire <= 0) { e.state = 'getup'; e.stateT = 0.9 - pe.agility * 0.4; }
        break;
      }
      case 'getup': {
        pose = 'crouch'; rate = 7;
        if (e.stateT <= 0) { e.state = 'advance'; e.stateT = 2 + Math.random() * 2; }
        break;
      }
      case 'flee': {
        // Running for it. Shot in the back counts the same.
        pose = 'run';
        moveSpeed = e.speed * limp * 1.1;
        heading = _v2.set(e.zig * 0.4, 0, -1).normalize();
        if (e.voiceT <= 0 && Math.random() < dt * 0.5) { e.voiceT = 2; this.enemyVoice(e, 'panic'); }
        if (e.pos.z < -118) { this.routEnemy(e); return; }
        if (e.stateT <= 0 && e.fear < 0.3 + pe.courage && !e.empty && !e.retreat) { e.state = 'crouch'; e.stateT = 1.2; } // regroups
        break;
      }
      case 'throw': {
        pose = 'throw';
        e.throwT += dt * 1.6;
        if (e.throwT >= 0.7 && !e.thrown) { e.thrown = true; this.throwGrenade(e); }
        if (e.throwT >= 1) { e.state = 'advance'; e.stateT = 3; e.lane += (Math.random() - 0.5) * 30; }
        break;
      }
      case 'medicRun': {
        // Sprint to the wounded man.
        const pt = e.patient;
        if (!pt || !pt.alive || (pt.medic && pt.medic !== e)) { e.state = 'medicLeave'; break; }
        heading = _v2.set(pt.pos.x - e.pos.x, 0, pt.pos.z - e.pos.z);
        const d = heading.length(); heading.normalize();
        moveSpeed = d > 0.9 ? e.speed * limp : 0;
        if (d < 1.0) {
          e.state = 'medicTreat'; e.stateT = 1.6 + Math.random() * 1.4;
          pt.state = 'dragged'; pt.bleed = 0; pt.medic = e;
          this.enemySound(e, 'bodyDrop');
        }
        break;
      }
      case 'medicTreat': {
        // Kneels over him: dressing the wound before moving him.
        pose = 'treat'; rate = 8; e.phase += dt * 5;
        const pt = e.patient;
        if (!pt || !pt.alive) { e.state = 'medicLeave'; break; }
        faceDir = _v2.set(pt.pos.x - e.pos.x, 0, pt.pos.z - e.pos.z);
        if (e.stateT <= 0) { e.state = 'medicDrag'; e.dragDir = Math.atan2(faceDir.x, faceDir.z); }
        break;
      }
      case 'medicDrag': {
        // Walks backwards toward his own lines, hauling the wounded man by the collar.
        pose = 'drag'; rate = 9;
        const pt = e.patient;
        if (!pt || !pt.alive) { e.state = 'medicLeave'; break; }
        moveSpeed = 1.25 * limp;
        heading = _v2.set(-Math.sin(e.dragDir) * 0.15, 0, -1).normalize();
        faceDir = _v.set(Math.sin(e.dragDir), 0, Math.cos(e.dragDir));
        e.dragDir += (0 - e.dragDir) * dt * 0.6; // straighten out to face the front
        e.phase += dt * 4.5;
        e.stepT -= dt;
        if (e.stepT <= 0) { e.stepT = 0.7; this.enemySound(e, 'crawl'); }
        if (e.pos.z < -116) { this.evacuate(e); return; }
        break;
      }
      case 'mortarRun': {
        heading = _v2.set(e.post.x - e.pos.x, 0, e.post.z - e.pos.z);
        const d = heading.length(); heading.normalize();
        moveSpeed = d > 0.4 ? e.speed * limp * 1.05 : 0;
        if (d < 0.5) { e.state = 'mortarCrew'; this.enemySound(e, 'bodyDrop'); }
        break;
      }
      case 'mortarCrew': {
        if (e.team.pose) {
          // Sniper hide or gun pit: the team decides what each man is doing.
          pose = e.team.pose(e, dt); rate = 8;
          const f = e.team.facing(e);
          faceDir = _v.set(f.x - e.pos.x, 0, f.z - e.pos.z);
          break;
        }
        // Gunner kneels at the sight, the loader drops the rounds down the tube.
        e.loadT -= dt;
        pose = e.loadT > 0 ? 'crouch' : e.teamRole === 'gunner' ? 'kneel' : 'treat'; rate = 8;
        e.phase += dt * 2;
        faceDir = _v.set(e.team.target.pos.x - e.pos.x, 0, e.team.target.pos.z - e.pos.z);
        break;
      }
      case 'sap': {
        // An engineer making for the objective with his charge (or a man slipping through a pass).
        const wp = this.objective.active ? this.objective.waypoint(e) : null;
        if (!wp) { e.sapper = false; e.state = 'advance'; break; }
        heading = _v2.set(wp.x - e.pos.x, 0, wp.z - e.pos.z);
        const d = heading.length(); heading.normalize();
        pose = 'run'; moveSpeed = e.speed * limp * (e.rushing ? 1.2 : 1.05);
        if (wp === e.sapPoint?.pos && d < (e.sapPoint.kind === 'gate' ? 3 : 1.3)) {
          if (e.sapPoint.kind === 'gate') { this.objective.escape(e); return; }
          // Somebody's charge is already burning on it: on to the next part.
          if (this.objective.taken(e.sapPoint)) { e.sapPoint = null; break; }
          e.state = 'plant'; e.stateT = 4 + Math.random() * 1.5;
        }
        break;
      }
      case 'plant': {
        // Kneeling at it, setting the charge and lighting the fuse.
        pose = 'treat'; rate = 8; e.phase += dt * 5;
        if (e.sapPoint) faceDir = _v.set(e.sapPoint.pos.x - e.pos.x, 0, e.sapPoint.pos.z - e.pos.z);
        if (e.stateT <= 0) {
          this.objective.plant(e); e.sapDone = true;
          if (e.rig.satchel) e.rig.satchel.visible = false;
          e.state = 'flee'; e.stateT = 5 + Math.random() * 4;
        }
        break;
      }
      case 'medicLeave': {
        pose = 'run'; moveSpeed = e.speed * limp;
        heading = _v2.set(0, 0, -1);
        if (e.pos.z < -116) { e.alive = false; this.scene.remove(e.rig.root); return; }
        break;
      }
      case 'flame': {
        pose = 'flame';
        // Walk in closer between bursts.
        moveSpeed = !e.flameOn && dist > 8 ? e.speed * limp * 0.5 : 0;
        if (!e.flameOn) pose = moveSpeed ? 'run' : 'flame';
        e.flameT -= dt;
        if (e.flameT <= 0) { e.flameOn = !e.flameOn; e.flameT = e.flameOn ? 2.2 + Math.random() : 1.2 + Math.random(); }
        if (e.flameOn && dist < e.flameRange + 3) this.sprayFlame(e, dist, dt);
        // Tanks dry: nothing left to burn with, so he heads back for more.
        if (e.fuel <= 0) { e.flameOn = false; e.empty = true; e.state = 'flee'; e.stateT = Infinity; break; }
        if (dist > e.flameRange + 4 || e.inj.disarmed) e.state = 'advance';
        break;
      }
    }
    if (e.rig.pilot) e.rig.pilot.scale.setScalar(0.7 + Math.random() * 0.6);

    // Movement: head toward the nest along a personal lane, zig-zagging (agile men more).
    e.zigT -= dt;
    if (e.zigT <= 0) {
      const zk = pe.gait === 'weave' ? 2.1 : pe.gait === 'straight' ? 0.2 : 1;
      e.zig = (Math.random() - 0.5) * (0.6 + pe.agility * 1.4) * zk;
      e.zigT = pe.gait === 'weave' ? 0.35 + Math.random() * 0.6 : 0.8 + Math.random() * 2;
    }
    let tgt;
    if (heading) tgt = heading;
    else {
      const laneX = e.target.pos.x + e.lane * THREE.MathUtils.clamp((e.target.pos.z - e.pos.z - 6) / 120, 0, 1);
      tgt = _v2.set(laneX - e.pos.x, 0, e.target.pos.z - 3 - e.pos.z);
      // Flanking along our line after a nest falls: go straight at the next one.
      if (Math.abs(e.pos.z - e.target.pos.z) < 8 || storming) tgt.set(T.x - e.pos.x, 0, T.z - e.pos.z);
      // Paratroopers come from behind our line: at the nest's flank and rear, not round its front.
      if (e.landed && e.pos.z > e.target.pos.z - 1) tgt.set(T.x + e.paraSide * 5 - e.pos.x, 0, T.z + 3 - e.pos.z);
      // Across a canal with a bridge most rush the bridge rather than swim: make for its far
      // end, then straight over.
      const B = MAP.bridge;
      if (B && e.useBridge && e.pos.z < B.z + B.len) {
        if (e.pos.z < B.z - B.len - 1) tgt.set(B.x + e.bridgeLane - e.pos.x, 0, B.z - B.len - 0.5 - e.pos.z);
        else tgt.set((B.x + e.bridgeLane - e.pos.x) * 0.6, 0, 1);
      }
      tgt.normalize();
      if ((pose === 'run' || pose === 'creep') && !(e.useBridge && MAP.bridge && Math.abs(e.pos.z - MAP.bridge.z) < MAP.bridge.len + 1)) { tgt.x += e.zig * 0.5; tgt.normalize(); }
    }
    // Slow down on uphill slopes.
    const ahead = heightAt(e.pos.x + tgt.x, e.pos.z + tgt.z) - heightAt(e.pos.x, e.pos.z);
    let slope = THREE.MathUtils.clamp(1 - ahead * 0.8, 0.55 - this.weather.mud * 0.2, 1.15);
    // Wading a stream, or slogging through mud after rain.
    const depth = waterLevel(e.pos.x, e.pos.z) - e.pos.y, mud = this.weather.mud;
    if (depth > 0) {
      slope *= Math.max(0.35, 1 - depth * 0.9);
      if (moveSpeed > 0.5 && (e.wadeT = (e.wadeT || 0) - dt) <= 0) {
        e.wadeT = 0.35 + Math.random() * 0.2;
        this.particles.splash(_w.set(e.pos.x, e.pos.y + depth, e.pos.z), 0.5);
        const pd = e.pos.distanceTo(this.playerPos);
        if (pd < 70) this.audio.wade(pd, this.panOf(e.pos));
      }
      // Nobody lies down in the water.
      if (depth > 0.3 && (e.state === 'prone' || e.state === 'fall') && !e.crippled) { e.state = 'getup'; e.stateT = 0.5; }
    } else if (mud > 0.05) {
      slope *= 1 - mud * 0.38;
      // Boots slide out from under running men; the clumsy ones go down in the mud.
      if (e.state === 'advance' && e.jumpT <= 0 && moveSpeed > 1 && Math.random() < dt * mud * mud * 0.11 * (1.4 - pe.agility)) {
        e.state = 'fall'; e.stateT = 0.4; e.stumble = true;
        this.particles.mud(_w.set(e.pos.x, e.pos.y + 0.1, e.pos.z), _w2.set(tgt.x * 2, 1.5, tgt.z * 2), 8);
        if (Math.random() < 0.4) this.enemyVoice(e, 'pain');
      }
      if (moveSpeed > 1 && Math.random() < dt * mud * 3) this.particles.mud(_w.set(e.pos.x, e.pos.y + 0.05, e.pos.z), _w2.set(-tgt.x, 1, -tgt.z), 1);
    }
    if (moveSpeed < 0) {
      // Backward stagger: away from the player, keep facing him.
      e.vel.set(-toP.x * -moveSpeed, 0, -toP.z * -moveSpeed);
    } else e.vel.set(tgt.x * moveSpeed * slope, 0, tgt.z * moveSpeed * slope);
    if (dist < (storming ? 1 : 3) && moveSpeed > 0 && !heading) e.vel.set(0, 0, 0);
    e.pos.addScaledVector(e.vel, dt);
    e.pos.y = heightAt(e.pos.x, e.pos.z);
    const ph0 = e.phase;
    if (pose === 'run' || pose === 'jump' || pose === 'creep') e.phase += dt * moveSpeed * 2.4 / pe.size * (pe.cadence || 1) * (pose === 'creep' ? 1.5 : 1) * (limp < 1 ? 1.4 : 1);
    // A footfall each half stride, heard close in.
    if (pose !== 'jump' && !this.over && Math.floor(e.phase / Math.PI) !== Math.floor(ph0 / Math.PI)) {
      const fd = e.pos.distanceTo(this.playerPos);
      if (fd < 20) this.audio.footstep(fd, this.panOf(e.pos), pose === 'creep');
    }
    const jumpY = e.jumpT > 0 ? Math.sin(Math.PI * (1 - e.jumpT / JUMP_TIME)) * (0.5 + pe.agility * 0.35) : 0;
    if (e.jumpT > 0) e.vel.y = Math.cos(Math.PI * (1 - e.jumpT / JUMP_TIME)) * 3.7;

    // Face movement while moving, the player otherwise (spinning drives its own rotation).
    if (e.state !== 'spin') {
      const face = faceDir ? Math.atan2(faceDir.x, faceDir.z) : moveSpeed > 0.2 ? Math.atan2(e.vel.x, e.vel.z) : Math.atan2(toP.x, toP.z);
      let dy = face - e.rig.root.rotation.y;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      e.rig.root.rotation.y += dy * Math.min(1, dt * (e.state === 'down' ? 1 : 8));
    }
    e.rig.root.position.set(e.pos.x, e.pos.y + jumpY, e.pos.z);
    animateSoldier(e.rig, pose, e.phase, Math.min(1, dt * rate), e.throwT, e.inj);
    e.prone = pose === 'prone' || pose === 'crawl' || pose === 'proneAim' || pose === 'writhe';
  }

  /** Soldier riding in a jeep: carried along in his seat. */
  updateRider(e, dt) {
    const v = e.vehicle;
    if (!v || !v.alive) { e.state = 'advance'; e.vehicle = null; return; }
    v.seatWorld(e.seat, e.pos);
    e.vel.copy(v.vel);
    e.rig.root.position.copy(e.pos);
    e.rig.root.rotation.y = v.heading + (e.seat.role === 'gunner' ? v.mg.rotation.y : 0);
    e.suppress = Math.max(0, e.suppress - dt);
    e.voiceT -= dt;
    if (e.bleed > 0) {
      e.hp -= e.bleed * dt;
      if (e.hp <= 0) { this.killEnemy(e, { part: 'torso', point: e.pos, dir: _v2.set(0, -1, 0), impulse: 4, cause: 'bleed' }); return; }
    }
    animateSoldier(e.rig, e.seat.pose, this.time * 3, Math.min(1, dt * 10), 0, e.inj);
    e.prone = false;
  }

  /** Wounded man being treated or dragged off by a medic. */
  updateDragged(e, dt) {
    const m = e.medic;
    e.voiceT -= dt;
    if (!m || !m.alive) { e.state = 'down'; e.stateT = 2; e.medic = null; e.crippled = true; return; }
    if (m.state === 'medicDrag') {
      // On his back, head toward the medic, heels furrowing the dirt.
      const a = m.rig.root.rotation.y;
      e.pos.set(m.pos.x + Math.sin(a) * 1.25, 0, m.pos.z + Math.cos(a) * 1.25);
      e.pos.y = heightAt(e.pos.x, e.pos.z);
      e.rig.root.rotation.y = a;
      e.vel.copy(m.vel);
      if (Math.random() < dt * 3) this.particles.debris.spawn(e.pos, { x: (Math.random() - 0.5), y: 0.8, z: (Math.random() - 0.5) }, 0.04, 0x4a3d2a, 0.6);
    } else { e.vel.set(0, 0, 0); e.pos.y = heightAt(e.pos.x, e.pos.z); }
    e.phase += dt * 1.5;
    if (e.voiceT <= 0 && Math.random() < dt * 0.4) { e.voiceT = 2.5; this.enemyVoice(e, Math.random() < 0.6 ? 'dyingGroan' : 'pain'); }
    e.rig.root.position.copy(e.pos);
    animateSoldier(e.rig, 'writhe', e.phase, Math.min(1, dt * 6), 0, e.inj);
    e.prone = true;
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
    for (const e of this.enemies) if (e.alive && e.target === st) e.target = this.pickStation(e.pos);
  }

  /** Non-lethal hit: what the wound does depends on where it lands and who he is. */
  woundEnemy(e, part, dir) {
    const pe = e.pers;
    e.fear += 0.35 + (1 - pe.courage) * 0.4;
    e.bleed += 0.6;
    if (e.voiceT <= 0.6) { e.voiceT = 0.7; this.enemyVoice(e, 'pain'); }
    if (part === 'head' || part === 'satchel') return;
    if (e.state === 'ride' || e.state === 'dragged') return; // wedged in his seat / already on his back
    if (e.isMedic && e.patient && e.patient.medic === e) {
      // A wounded medic drops his man.
      if (e.patient.state === 'dragged') { e.patient.state = 'down'; e.patient.stateT = 3; e.patient.crippled = true; }
      e.patient.medic = null; e.patient = null; e.state = 'medicLeave';
    }
    if (/^(thigh|shin)/.test(part)) {
      const side = part.endsWith('L') ? 'legL' : 'legR';
      e.inj[side] = (e.inj[side] || 0) + 1;
      const legs = (e.inj.legL ? 1 : 0) + (e.inj.legR ? 1 : 0);
      // Both legs, a second hit or a soft soldier: he can't walk any more and crawls.
      if (legs >= 2 || e.inj[side] >= 2 || Math.random() < 0.3 + (1 - pe.courage) * 0.25) {
        e.crippled = true; e.wounded = true;
      }
      if (e.prone) return;
      e.state = 'fall'; e.stateT = e.crippled ? 0.45 : 0.3; e.jumpT = 0;
      e.stumble = !e.crippled; // not crippled: back up quickly, then limps on
      return;
    }
    if (/Arm/.test(part)) {
      const side = part.endsWith('L') ? 'armL' : 'armR';
      e.inj[side] = (e.inj[side] || 0) + 1;
      // Lose the weapon if both arms are hit, or often when the trigger arm is.
      if (!e.inj.disarmed && !e.rig.rifleDropped && ((e.inj.armL && e.inj.armR) || (side === 'armR' && Math.random() < 0.5))) {
        e.inj.disarmed = true;
        this.looseWeapons.push(new LooseWeapon(e.rig, this.world, this.scene, this.bodyMat, e.vel));
        if (pe.courage < 0.6 && !e.crippled) e.fear += 1; // unarmed and scared: likely to run
      }
      if (e.prone) return;
      // Spun round by the impact, toward the side that was hit.
      const right = new THREE.Vector3(Math.cos(e.rig.root.rotation.y), 0, -Math.sin(e.rig.root.rotation.y));
      e.spinDir = (side === 'armL' ? 1 : -1) * (Math.sign(dir.dot(right)) || 1);
      e.state = 'spin'; e.stateT = 0.35 + Math.random() * 0.25; e.jumpT = 0;
      return;
    }
    // Torso: knocked back a step, unless he's already down.
    if (!e.prone && e.state !== 'spin') { e.state = 'stagger'; e.stateT = 0.35 + (1 - pe.size) * 0.5; e.jumpT = 0; }
  }

  /** A fleeing soldier escaped off the field. */
  routEnemy(e) {
    e.alive = false;
    this.scene.remove(e.rig.root);
    this.score += 50;
    this.hud.popup('ENEMY ROUTED');
  }

  startJump(e) {
    e.jumpT = JUMP_TIME;
    this.enemySound(e, 'jump');
  }

  enemyPan(e) { return this.panOf(e.pos); }

  /** Positional enemy movement sound: quiet with distance, panned relative to where the gun points. */
  enemySound(e, kind) {
    const dist = e.pos.distanceTo(this.playerPos);
    const v = Math.pow(THREE.MathUtils.clamp(1 - dist / 45, 0, 1), 1.5);
    if (v < 0.03 || this.over) return;
    const pan = this.enemyPan(e);
    if (kind === 'crawl') this.audio.crawl(v, pan, e.wounded);
    else this.audio[kind](v, pan);
  }

  /** Voices carry further than footsteps. Pitch comes from the soldier's personality. */
  enemyVoice(e, kind) {
    const dist = e.pos.distanceTo(this.playerPos);
    const v = Math.pow(THREE.MathUtils.clamp(1 - dist / 110, 0, 1), 1.2);
    if (v < 0.03) return;
    // Pain and death: always a recorded yell once they've loaded (if another man is already
    // yelling, this one goes unheard rather than falling back to the synthesized cry).
    // The cries cut for it come first (pain, death, a head shot); now and then one of the
    // yells instead, for variety. A man doesn't cry over himself.
    const cry = { pain: 'enemy_pain', deathScream: 'enemy_death', headshot: 'enemy_headshot', hitGrunt: 'enemy_hit' }[kind];
    if (cry && this.audio.hasFx(cry) && (kind === 'headshot' || kind === 'hitGrunt' || !this.audio.samples.yell || Math.random() < 0.75)) {
      if ((kind === 'pain' || kind === 'hitGrunt') && this.time < (e.cryEnd || 0)) return;
      if (this.audio.manCry(cry, v, this.enemyPan(e), e.pers.voice, dist)) { e.cryEnd = this.time + 1.4; return; }
      if (kind === 'headshot' || kind === 'hitGrunt') return;
    }
    if (kind === 'headshot') { if (Math.random() < 0.5) this.audio.gasp(v, this.enemyPan(e), e.pers.voice, dist); return; }
    if ((kind === 'pain' || kind === 'deathScream') && this.audio.samples.yell) { this.audio.yell(v, this.enemyPan(e), e.pers.voice, dist); return; }
    // The attackers' recorded cry in their own language, where there is one; else synthesized.
    if (kind === 'battleCry' && this.audio.hasCry(LOOK.foe, 'charge')) { this.audio.cry(LOOK.foe, 'charge', v, this.enemyPan(e), e.pers.voice, dist); return; }
    // The recorded ones by the cue sheet: a burning man screams once; a wounded man down
    // groans every five to ten seconds.
    if (kind === 'burnScream' && this.audio.hasFx('soldier_burning')) { if (e.burnCried) return; e.burnCried = true; }
    if (kind === 'dyingGroan' && this.audio.hasFx('soldier_wounded')) { if (this.time < (e.groanAt || 0)) return; e.groanAt = this.time + 5 + Math.random() * 5; }
    this.audio[kind](v, this.enemyPan(e), e.pers.voice, dist);
  }

  /** One of ours panicking at `pos` (a shell close, flames on the nest): the recorded panicked
   *  cry, no more than one every four seconds from our side. */
  ourPanic(pos) {
    if (!this.audio.hasFx('soldier_panic') || this.time < (this.ourPanicT || 0)) return;
    const dist = pos.distanceTo(this.playerPos);
    const v = Math.pow(THREE.MathUtils.clamp(1 - dist / 110, 0, 1), 1.2);
    if (this.audio.manCry('soldier_panic', v, dist < 2 ? 0 : this.panOf(pos), 0.95 + Math.random() * 0.1, dist)) this.ourPanicT = this.time + 4 + Math.random() * 3;
  }

  sprayFlame(e, dist, dt) {
    // About ten seconds of fire in his tanks.
    e.fuel = Math.max(0, e.fuel - dt / 10);
    const st = e.target, T = st.aimPos;
    e.rig.muzzle.getWorldPosition(_v2);
    // Aim at the parapet on the side facing him (short of the gunner's face).
    const ax = e.pos.x - T.x, az = e.pos.z - T.z, al = Math.hypot(ax, az) || 1;
    const target = _v.set(T.x + ax / al * 2.3 + (Math.random() - 0.5) * 2, T.y - 0.45 + Math.random() * 0.4, T.z + az / al * 2.3);
    e.flameAcc += dt * 55;
    while (e.flameAcc >= 1) { e.flameAcc--; this.particles.flameJet(_v2, target); }
    e.flameSnd -= dt;
    if (e.flameSnd <= 0) { e.flameSnd = 0.14; this.audio.flame(e.pos.distanceTo(this.playerPos), this.panOf(e.pos)); }
    if (st.isPlayer) { this.flameGlow = Math.max(this.flameGlow, 1 - dist / 25); if (dist < 14) this.ourPanic(this.playerPos); }
    else if (dist < 12 && Math.random() < dt * 0.5) this.ourPanic(st.pos);
    if (dist < e.flameRange + 1) {
      e.burnAcc += dt * 20 * THREE.MathUtils.clamp(1.3 - dist / 18, 0.3, 1);
      if (e.burnAcc >= 4) { e.burnAcc -= 4; this.hitStation(st, 4, true, e.pos); }
      // Flames catch on the parapet.
      if (Math.random() < dt * 0.8) {
        const a = Math.atan2(ax, az) + (Math.random() - 0.5) * 1.6;
        this.addFire(new THREE.Vector3(st.pos.x + Math.sin(a) * 1.8, st.ground + 0.3, st.pos.z + Math.cos(a) * 1.8), 3 + Math.random() * 3, 0.6);
      }
    }
  }

  /** Is the gun at nest `st` unable to fire just now? */
  gunQuiet(st) {
    if (st.isPlayer) return this.reloading > 0 || this.overheated || this.switchT > 0;
    return st.reloading > 0 || st.overheated || st.dry || !st.crew.alive;
  }

  /** A flamethrower man's fuel tanks burst. The fuel goes up like a bomb, the fuller the
   *  bigger; he lives through it for a few seconds, a running torch. */
  ruptureFlamer(e) {
    const full = e.fuel;
    e.fuel = 0; e.flameOn = false;
    // The tanks are on his back: the blast is just behind him.
    const back = e.rig.root.rotation.y;
    const c = new THREE.Vector3(e.pos.x - Math.sin(back) * 0.4, e.pos.y + 1.1, e.pos.z - Math.cos(back) * 0.4);
    this.explode(c, 3.2 + full * 3, 6 + full * 5, null, true, false, e);
    // A ball of burning fuel rolling up off him.
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 3;
      this.particles.flame.spawn(c, { x: Math.cos(a) * sp, y: 4 + Math.random() * 6, z: Math.sin(a) * sp }, 0.35 + Math.random() * 0.35, Math.random() < 0.5 ? 0xff8a2a : 0xffc04a, 0.8 + Math.random() * 0.6);
    }
    if (e.alive) this.setAlight(e);
  }

  /** A man catches fire: he runs blind, screaming, until he falls. */
  setAlight(e) {
    if (!e.alive || e.state === 'torch' || e.vehicle || e.state === 'ride' || e.state === 'dragged') return;
    if (e.weapon === 'flamer' && e.fuel > 0.04) { this.ruptureFlamer(e); return; }   // his own tanks go up too
    e.state = 'torch'; e.torchT = 2.8 + Math.random() * 3.5; e.voiceT = 0;
    e.torchDir = e.rig.root.rotation.y + (Math.random() - 0.5) * 2.5;
    e.medic = null; e.flameOn = false;
    if (e.seat) e.seat.e = null;
    this.addFire(new THREE.Vector3(), e.torchT + 0.4, 0.55, 'fire', e.rig.root);
    this.enemyVoice(e, 'burnScream');
  }

  updateTorch(e, dt) {
    e.torchT -= dt; e.voiceT -= dt;
    const pe = e.pers;
    // Blind, veering, flailing: he runs nowhere in particular, slowing as he burns out.
    e.torchDir += (Math.random() - 0.5) * dt * 8 + Math.sin(this.time * 2.7 + e.phase * 0.1) * dt * 2;
    const sp = e.speed * 1.15 * Math.min(1, 0.35 + e.torchT * 0.35);
    e.vel.set(Math.sin(e.torchDir) * sp, 0, Math.cos(e.torchDir) * sp);
    e.pos.addScaledVector(e.vel, dt);
    e.pos.y = heightAt(e.pos.x, e.pos.z);
    e.phase += dt * sp * 2.4 / pe.size;
    let dy = e.torchDir - e.rig.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    e.rig.root.rotation.y += dy * Math.min(1, dt * 10);
    e.rig.root.position.copy(e.pos);
    // Beating at the flames now and then.
    const flail = (e.torchT % 1.4) < 0.4;
    animateSoldier(e.rig, flail ? 'spin' : 'run', e.phase, Math.min(1, dt * 12), 0, e.inj);
    e.prone = false;
    // Flames all over him, dripping fuel behind.
    e.torchAcc += dt * 45;
    while (e.torchAcc >= 1) {
      e.torchAcc--;
      _v2.set(e.pos.x + (Math.random() - 0.5) * 0.45, e.pos.y + 0.2 + Math.random() * 1.6, e.pos.z + (Math.random() - 0.5) * 0.45);
      this.particles.flame.spawn(_v2, { x: -e.vel.x * 0.3 + (Math.random() - 0.5), y: 2 + Math.random() * 2.5, z: -e.vel.z * 0.3 + (Math.random() - 0.5) },
        0.12 + Math.random() * 0.14, Math.random() < 0.4 ? 0xffc050 : 0xff7a2a, 0.35 + Math.random() * 0.35);
    }
    if (Math.random() < dt * 6) this.particles.smoke.spawn(_v2.set(e.pos.x, e.pos.y + 1.9, e.pos.z), { x: -e.vel.x * 0.2, y: 1.5, z: -e.vel.z * 0.2 }, 0.3, 0x2a2624, 1.6);
    if (Math.random() < dt * 0.7) this.addFire(new THREE.Vector3(e.pos.x, e.pos.y, e.pos.z), 2.5 + Math.random() * 2.5, 0.3);
    if (e.voiceT <= 0) { e.voiceT = 0.8 + Math.random() * 0.7; this.enemyVoice(e, 'burnScream'); }
    // Anyone he blunders into may catch.
    for (const o of this.enemies) {
      if (o === e || !o.alive || o.state === 'torch' || o.team) continue;
      if (Math.abs(o.pos.x - e.pos.x) < 1.3 && Math.abs(o.pos.z - e.pos.z) < 1.3 && Math.random() < dt * 1.2) this.setAlight(o);
    }
    if (e.torchT <= 0) {
      // Down at last, still burning.
      this.killEnemy(e, { part: 'torso', point: _v2.set(e.pos.x, e.pos.y + 1, e.pos.z).clone(), dir: _v.set(Math.sin(e.torchDir), -0.3, Math.cos(e.torchDir)), impulse: 22 * pe.size, cause: 'burn', burning: true });
      this.enemySound(e, 'bodyDrop');
      this.score += 50;
    }
  }

  enemyShoot(e, dist, burst = 0) {
    if (e.inj.disarmed) {
      // No weapon: fists and boots, only at the sandbags.
      if (dist < 4 && Math.random() < 0.6) this.hitStation(e.target, 5 + Math.round(Math.random() * 5), false, e.pos);
      return;
    }
    if (e.weapon === 'smg' && burst === 0) {
      // Short bursts; only dangerous up close.
      const n = 3 + ((Math.random() * 3) | 0);
      for (let i = 1; i < n; i++) setTimeout(() => { if (e.alive && !this.over) this.enemyShoot(e, dist, i); }, i * 90);
    }
    e.rig.muzzle.getWorldPosition(_v2);
    this.particles.fire.spawn(_v2, { x: 0, y: 0, z: 0 }, 0.12, 0xffd27a, 0.06);
    this.particles.smoke.spawn(_v2, { x: 0, y: 0.4, z: 0 }, 0.15, 0x9a9a92, 0.8);
    if (e.weapon === 'smg') this.audio.smg(e.pos.distanceTo(this.playerPos), this.panOf(e.pos));
    else this.audio.rifle(e.pos.distanceTo(this.playerPos), this.panOf(e.pos));
    // A man running across open ground behind our line is a tempting target.
    if (burst === 0) e.runTarget = this.pickRunner(e);
    if (e.runTarget && e.runTarget.alive) { this.shootRunner(e, e.runTarget); return; }
    const st = e.target;
    let p = 0.1 * (this.diff ? this.diff.aim : 1) * THREE.MathUtils.clamp(1.2 - dist / 120, 0.15, 1.2);
    if (dist < 8) p = 0.65;
    if (e.weapon === 'smg') p *= THREE.MathUtils.clamp(1.4 - dist / 45, 0.08, 1) * 0.5;
    if (e.state === 'kneel' || e.prone) p *= 1.15;
    if (e.suppress > 1) p *= 0.4;
    p *= e.pers.accuracy * (e.inj.armL ? 0.6 : 1) * (e.inj.armR ? 0.45 : 1) * (e.fear > 0.6 ? 0.6 : 1);
    p *= 0.45 + 0.55 * this.weather.visibility; // darkness, fog and rain spoil everyone's aim
    if (e.dazzleUntil > this.time) p *= 0.5;      // held in a searchlight's glare
    p *= 0.75 + (1 - st.cover) * 0.7;              // a broken parapet exposes the crew
    const willHit = Math.random() < p;
    if (Math.random() < (e.weapon === 'smg' ? 0.3 : 0.22)) this.incomingTracer(_v2, st, willHit);
    const delay = dist / 700;
    const shotFrom = e.pos.clone();
    setTimeout(() => {
      if (this.over) return;
      if (willHit) this.hitStation(st, 6 + Math.round(Math.random() * 6), false, shotFrom);
      else if (Math.random() < 0.5) this.bagHit(st, 1 + (Math.random() < 0.3 ? 1 : 0), e.pos);
      else {
        if (st.isPlayer && Math.random() < 0.35) this.audio.whiz();
        // Bullet kicks dirt off the parapet.
        const a = Math.atan2(e.pos.x - st.pos.x, e.pos.z - st.pos.z) + (Math.random() - 0.5) * 2;
        _v3.set(st.pos.x + Math.sin(a) * 1.6, st.ground + 0.7 + Math.random() * 0.3, st.pos.z + Math.cos(a) * 1.6);
        this.particles.dirt(_v3.clone());
        if (st.isPlayer) { if (Math.random() < 0.15) this.audio.ricochet(3, this.panOf(_v3)); else this.audio.impact(1.6, this.panOf(_v3)); }
      }
    }, delay * 1000);
  }

  /** Maybe pick a replacement on his way up as this rifleman's target. */
  pickRunner(e) {
    if (e.suppress > 1.2) return null; // pinned down by covering fire
    let best = null, bd = e.weapon === 'smg' ? 45 : 130;
    for (const r of this.runners) {
      if (!r.alive) continue;
      const d = r.pos.distanceTo(e.pos);
      if (d < bd) { bd = d; best = r; }
    }
    if (best) {
      // Their own nest's crew is still shooting back: they usually keep their heads on that.
      const chance = e.target.crew.alive && !e.target.overrun ? 0.3 : 0.75;
      if (Math.random() < chance * (0.5 + e.pers.aggression * 0.5)) return best;
    }
    // Our riflemen along the line: the ones whose muzzle flashes give them away draw fire.
    let rb = null, rs = 0;
    const reach = e.weapon === 'smg' ? 40 : 110;
    for (const r of this.squad) {
      if (!r.alive || r.state === 'move' && r.pos.z > 10) continue;
      const d = r.pos.distanceTo(e.pos);
      if (d > reach) continue;
      const s = (1 - d / reach) * r.exposure * (r.flashT > 0 ? 2 : 1) * (Math.random() + 0.3);
      if (s > rs) { rs = s; rb = r; }
    }
    return rb && Math.random() < 0.3 + rs * 0.4 ? rb : null;
  }

  shootRunner(e, r) {
    const d = r.pos.distanceTo(e.pos);
    let p = 0.14 * (this.diff ? this.diff.aim : 1) * THREE.MathUtils.clamp(1.2 - d / 120, 0.15, 1.1);
    if (e.weapon === 'smg') p *= THREE.MathUtils.clamp(1.4 - d / 45, 0.08, 1) * 0.5;
    if (e.state === 'kneel' || e.prone) p *= 1.15;
    if (e.suppress > 1) p *= 0.4;
    p *= e.pers.accuracy * (e.inj.armL ? 0.6 : 1) * (e.inj.armR ? 0.45 : 1) * (e.fear > 0.6 ? 0.6 : 1);
    p *= 0.45 + 0.55 * this.weather.visibility;
    p *= r.exposure !== undefined ? r.exposure : r.duckT > 0 ? 0.3 : 0.75; // flat on the ground, or a moving target
    const willHit = Math.random() < p;
    const aim = { aimPos: new THREE.Vector3(r.pos.x, r.pos.y + (r.posture === 'prone' && r.state === 'fire' ? 0.35 : 1.1), r.pos.z) };
    if (Math.random() < (e.weapon === 'smg' ? 0.3 : 0.22)) this.incomingTracer(_v2, aim, willHit);
    const from = e.pos.clone();
    setTimeout(() => {
      if (this.over || !r.alive) return;
      if (willHit) r.shot(from); else r.nearMiss();
    }, d / 700 * 1000);
  }

  throwGrenade(e) {
    e.rig.R.el.getWorldPosition(_v2);
    const st = e.target;
    const ax = e.pos.x - st.pos.x, az = e.pos.z - st.pos.z, al = Math.hypot(ax, az) || 1, k = 1.5 + Math.random() * 4;
    const tgt = new THREE.Vector3(st.pos.x + ax / al * k + (Math.random() - 0.5) * 5, 0, st.pos.z + az / al * k);
    tgt.y = heightAt(tgt.x, tgt.z);
    const T = 1.1 + Math.random() * 0.3;
    const vel = new THREE.Vector3((tgt.x - _v2.x) / T, (tgt.y - _v2.y + 0.5 * 9.8 * T * T) / T, (tgt.z - _v2.z) / T);
    const mesh = new THREE.Mesh(this.grenadeGeo, this.grenadeMat);
    mesh.position.copy(_v2);
    this.scene.add(mesh);
    this.grenades.push({ mesh, vel, fuse: T + 0.6 + Math.random() * 0.4, landed: false });
  }

  /** The attackers decide for themselves when the attack has failed. Once the whole wave is
   *  committed, the attack's morale sinks with its losses, with its officers down, its tanks
   *  burning and the shells and fighters coming down on it. When it breaks they fall back: each
   *  man weighs it up by his own courage (berserkers never go), and those who go keep going.
   *  A man on his own, badly hurt and pinned down may also decide to get out of it. */
  updateMorale(dt, fighters, committed) {
    this.shock = Math.max(0, this.shock - dt * 0.012);
    if ((this.moraleT -= dt) > 0) return;
    this.moraleT = 1;
    // A banzai attack (`banzai` mission) never falls back: they come on until the last man.
    if (this.mode === 'campaign' && this.mission.banzai) return;
    const lost = this.waveLost / Math.max(1, this.waveMen);
    this.morale = 1 - lost * 0.95 - (this.officerLost ? 0.15 : 0) - Math.min(0.3, this.armourLost * 0.12) - this.shock;
    const OK = ['advance', 'aim', 'crouch', 'kneel', 'prone', 'flame', 'flee'];
    const canGo = (e) => e.alive && !e.retreat && !e.crippled && !e.isMedic && !e.team && !e.seat && OK.includes(e.state)
      && e.pers.archetype !== 'berserker';
    const goBack = (e) => {
      e.retreat = true; e.state = 'flee'; e.stateT = Infinity; e.prone = false; e.flameOn = false;
      e.cov = null; e.inCover = null; e.rushing = false;
      if (Math.random() < 0.5) this.enemyVoice(e, 'panic');
    };
    if (committed && !this.fallBack && fighters.length >= 3 && this.waveMen >= 8 && this.morale < 0.3) {
      this.fallBack = true;
      let n = 0;
      for (const e of fighters) {
        if (!canGo(e)) continue;
        // The timid go first; the brave may stay to cover them; officers are the last to give up.
        const p = 0.35 + (1 - e.pers.courage) * 0.6 + (0.3 - this.morale) - (e.officer ? 0.4 : 0);
        if (Math.random() < p) { goBack(e); n++; }
      }
      if (n) {
        // Their officer (or whoever is nearest) calls it: "Rückzug!"
        {
          const caller = fighters.find((e) => e.alive && e.officer) || fighters.filter((e) => e.retreat).sort((a, b) => a.pos.distanceTo(this.playerPos) - b.pos.distanceTo(this.playerPos))[0];
          if (caller) { const d = caller.pos.distanceTo(this.playerPos); this.audio.cry(LOOK.foe, 'retreat', Math.max(0.12, Math.min(0.8, 1 - d / 160)), this.enemyPan(caller), caller.pers?.voice ?? 1, d); }
        }
        // Called in by the nest most of them were going for.
        const tally = new Map();
        for (const e of fighters) if (e.retreat && e.target) tally.set(e.target, (tally.get(e.target) || 0) + 1);
        const from = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || this.station;
        if (!this.radio.voCue('enemy_retreating', { sign: this.radio.callsign(from) }))
        this.radio.say('fallback', 'OP', n > 6 ? "They're falling back! The attack is breaking up" : "Some of them are pulling back", 'good', 20, 3);
        this.hud.popup('THEY\'RE FALLING BACK');
        this.score += 25 * n;
      }
    }
    // One man on his own, bleeding and pinned down, makes his own decision.
    for (const e of fighters) {
      if (!canGo(e) || e.suppress < 0.8 || e.hp > (e.hp0 || 100) * 0.5) continue;
      let mates = 0;
      for (const o of fighters) if (o !== e && Math.abs(o.pos.x - e.pos.x) < 15 && Math.abs(o.pos.z - e.pos.z) < 15) mates++;
      if (mates === 0 && Math.random() < (1 - e.pers.courage) * 0.25) goBack(e);
    }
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
      if (st.overrun) { st.overrun = false; this.notify(`${st.name} retaken`, 'good'); }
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

  // ------------------------------------------------------------ main update
  update(dt) {
    if (this.over) dt *= this.deathCam.timeScale;
    const realDt = this.over ? dt / this.deathCam.timeScale : dt;
    this.time += dt;
    this.radio.update(dt);
    this.tracks.update(dt);
    this.blood.update(dt);
    this.marks.update(dt);
    this.casings.update(dt);

    // Wave flow
    if (!this.over) {
      if (this.inBreak) {
        this.breakTimer -= dt;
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

    // Arcade: the battery and the flares never run dry, and wounds heal while it is quiet.
    if (this.cheat('infArty') && this.arty < ARCADE_ARTY && (this.artyCool += dt) > 4) { this.arty++; this.artyCool = 0; }
    // The battery reloads: a fresh strike every so many seconds (Options), up to three held.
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
    if (!this.deathCam.active) this.camera.rotation.x = r.x * 0.012;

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
    if (!this.deathCam.active && Math.abs(fov - this.camera.fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    this.yawObj.rotation.y = this.station.facing + this.yaw;
    this.pitchObj.rotation.x = this.pitch - (this.switchT > 0 ? Math.sin((1 - this.switchT / SWITCH_TIME) * Math.PI) * 0.25 : 0);
    this.shake = Math.max(0, this.shake - dt * 2.5);
    const s = this.shake * 0.03 * (this.opts.shake ?? 1);
    if (!this.deathCam.active) this.camera.position.set(this.camBase.x + (Math.random() - 0.5) * s, this.camBase.y + (Math.random() - 0.5) * s, this.camBase.z);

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
        const atWall = this.stations.some((st) => Math.hypot(gp.x - st.pos.x, gp.z - st.pos.z) < 1.7);
        if (gp.y < gh + 0.05 || (atWall && gp.y < gh + 0.8)) {
          gr.landed = true; gr.mesh.position.y = Math.max(gh + 0.05, gr.mesh.position.y);
        }
      }
      if (gr.fuse <= 0) { this.scene.remove(gr.mesh); this.explode(gr.mesh.position.clone(), 4.5, 7); }
    }
    this.grenades = this.grenades.filter((g2) => g2.fuse > 0);

    // Artillery: support shells and ambient enemy barrage in no-man's land.
    // A battery ready to fire waits for the net to clear (up to six seconds) so its "on the way"
    // is heard as the guns go off (a less urgent call it simply cuts off).
    const onAir = this.radio.voCur && this.radio.time < this.radio.voCur.end && this.radio.voCur.priority >= 6;
    for (const m of this.fireMissions) {
      m.t -= dt;
      if (m.t <= 0 && !this.over && (!onAir || m.t < -6)) { m.fired = true; this.fireMission(m.c, m.mark); }
    }
    this.fireMissions = this.fireMissions.filter((m) => !m.fired);
    this.markers.update(dt);
    // Enemy aircraft overhead: our anti-aircraft guns open up, off along the line to one side (at
    // sea, the ship's other mounts, closer).
    if (!this.over && this.time >= (this.aaT || 0) && this.planes.some((v) => v.alive)) {
      this.aaT = this.time + 2.5 + Math.random() * 4;
      const sea = !!MAP.ship, side = Math.random() < 0.5 ? -1 : 1;
      this.audio.aaFire(sea ? 40 + Math.random() * 50 : 160 + Math.random() * 160, side * (0.4 + Math.random() * 0.5));
    }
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

    this.booms.update(dt);
    this.searchlights.update(dt);
    this.houseFires.update(dt);
    this.enemyArty.update(dt);
    this.cover.update(dt);
    this.paras.update(dt);
    this.gliders.update(dt);
    this.impacts.update(dt);
    this.skyWar.update(dt);
    this.farBattle.update(dt);
    // The wave going in: somewhere out there an officer bawls the order ("Angriff!", "Kougekida!").
    if (!this.inBreak && !this.over && !this.attackCalled && !MAP.ship) {
      const e = this.enemies.find((x) => x.alive && x.pos.z > -112);
      if (e) {
        this.attackCalled = true;
        const d = e.pos.distanceTo(this.playerPos);
        this.audio.cry(LOOK.foe, 'attack', Math.max(0.12, Math.min(0.7, 1 - d / 160)), this.enemyPan(e), e.pers?.voice ?? 1, d);
      }
    }
    // The first of the wave coming into range: a nest gives the order to open fire.
    if (!this.inBreak && !this.over && !this.openFireCalled && !MAP.ship && this.enemies.some((e) => e.alive && e.pos.z > -90)) {
      this.openFireCalled = true;
      const ok = this.stations.filter((s) => !s.overrun && s.crew.alive), st = ok[(Math.random() * ok.length) | 0];
      if (st) this.audio.shoutFire(st.isPlayer ? 1.2 : st.pos.distanceTo(this.playerPos), st.isPlayer ? 0.35 : this.panOf(st.pos));
    }
    this.ourLine.update(dt);
    this.litter.update(dt);
    this.objective.update(dt);
    this.air.update(dt);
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
    this.baseFov = a < 1 ? Math.min(100, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(35)) / a))) : a < 1.4 ? 78 : 68; if (this.deathCam && this.deathCam.active) { this.camera.updateProjectionMatrix(); return; } this.camera.fov = THREE.MathUtils.lerp(this.baseFov, 32, this.zoomT || 0); this.camera.updateProjectionMatrix(); }
}
