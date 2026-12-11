import * as THREE from 'three';
import { MAP, heightAt } from './terrain.js';
import { Sky } from './sky.js';

// Weather and time of day for each wave: sky, fog, light, precipitation, lightning and
// illumination flares at night. Everything eases from one wave's conditions to the next.

const PRESETS = {
  //          sky colour,   fog near/far, hemi, sun,  rain, snow, wind, visibility, cloud cover, ground mist
  clear: { sky: 0x9aa6a8, near: 70, far: 280, hemi: 1.4, sun: 1.6, rain: 0, snow: 0, wind: 1, vis: 1, cover: 0.38, mist: 0 },
  rain: { sky: 0x737c80, near: 38, far: 185, hemi: 1.05, sun: 0.55, rain: 1, snow: 0, wind: 1.7, vis: 0.8, cover: 1, mist: 0.2 },
  fog: { sky: 0xa3a9a8, near: 6, far: 80, hemi: 1.25, sun: 0.5, rain: 0, snow: 0, wind: 0.35, vis: 0.5, cover: 0.7, mist: 0.9 },
  snow: { sky: 0xb4bbc0, near: 28, far: 165, hemi: 1.45, sun: 0.8, rain: 0, snow: 1, wind: 0.8, vis: 0.75, cover: 0.95, mist: 0.15 },
  wind: { sky: 0x8f9ba1, near: 55, far: 240, hemi: 1.3, sun: 1.1, rain: 0, snow: 0, wind: 4.2, vis: 0.88, dust: 0.45, dustC: 0x8a7d62, cover: 0.6, mist: 0 },
  blizzard: { sky: 0xc2c8cc, near: 10, far: 95, hemi: 1.5, sun: 0.6, rain: 0, snow: 1.6, wind: 4.8, vis: 0.5, cover: 1, mist: 0 },
  sandstorm: { sky: 0xb89c6c, near: 9, far: 100, hemi: 1.45, sun: 0.75, rain: 0, snow: 0, wind: 5.5, vis: 0.5, dust: 1.4, dustC: 0xc9a86e, cover: 0.3, mist: 0 },
  storm: { sky: 0x5e676c, near: 30, far: 160, hemi: 0.95, sun: 0.45, rain: 1.5, snow: 0, wind: 4, vis: 0.7, cover: 1, mist: 0.1 },
};
export const TIMES = ['day', 'dawn', 'dusk', 'night'];
// Where the sun (or moon) stands. The gunner faces -z: a low dawn or dusk sun is in his eyes.
const SUN_DIRS = {
  day: new THREE.Vector3(-0.5, 0.75, -0.42).normalize(),
  dawn: new THREE.Vector3(-0.62, 0.1, -0.78).normalize(),
  dusk: new THREE.Vector3(0.52, 0.13, -0.84).normalize(),
};
const MOON_DIR = new THREE.Vector3(0.32, 0.48, -0.82).normalize();
const GOLD = { dawn: { sky: new THREE.Color(0xd2a594), sun: new THREE.Color(0xffc49c) }, dusk: { sky: new THREE.Color(0xd99862), sun: new THREE.Color(0xffa055) } };
// Extra fog the options can lay over any weather.
const FOG_OPTS = { light: { near: 22, far: 135, vis: 0.85, mist: 0.45 }, thick: { near: 4, far: 62, vis: 0.5, mist: 1 } };
export const WEATHER_NAMES = { clear: '', rain: 'RAIN', fog: 'FOG', snow: 'SNOW', wind: 'GALE', blizzard: 'BLIZZARD', sandstorm: 'SANDSTORM', storm: 'STORM' };
export const WEATHER_KINDS = Object.keys(PRESETS);

const NIGHT_FOG = new THREE.Color(0x121720);
const DAY_HEMI = new THREE.Color(0xd8dccf), NIGHT_HEMI = new THREE.Color(0x6a7cae);
const DAY_GROUND = new THREE.Color(0x4a4433), NIGHT_GROUND = new THREE.Color(0x15140f);
const DAY_SUN = new THREE.Color(0xffe2b8), MOON = new THREE.Color(0x8a9ccc);
const SNOW_GLOW = new THREE.Color(0x5c6066), FLASH = new THREE.Color(0xc8d0e0), BOOM_SKY = new THREE.Color(0x7a3a1a);
const NIGHT_CLOUD = new THREE.Color(0x1b2029), RAIN_CLOUD = new THREE.Color(0x6a6f72), DAY_CLOUD = new THREE.Color(0xf2f2ee);
const FLARE_SKY = new THREE.Color(0x4c4e4a);
const WHITE = new THREE.Color(0xffffff);
const SHELL_CLOUD = new THREE.Color(0xc8c6bc), SHELL_ZENITH = new THREE.Color(0x23262c);   // the haze under burning flares

/** A soft round glow: the halo of light round a burning flare in the night air. */
function haloTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const x = cv.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.08, 'rgba(255,255,255,0.8)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.22)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.06)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const RAIN_N = 1600, SNOW_N = 2600, DRIFT_N = 1300, DUST_N = 1400, BOX = 34, TOP = 22;
const WHITE_FOG = new THREE.Color(0xdfe4e8);
const _c = new THREE.Color(), _c2 = new THREE.Color(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const lerp = THREE.MathUtils.lerp;

/** A soft round snowflake: a white disc fading at its edge. */
function flakeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Weather {
  constructor(game) {
    this.game = game;
    const scene = game.scene;
    this.kind = 'clear'; this.night = false; this.tod = 'day';
    this.fogOpt = 'auto';
    const base = { dust: 0, dustC: 0x8a7d62 };
    const mk = () => ({ ...base, ...PRESETS.clear, night: 0, gold: 0, skyC: new THREE.Color(PRESETS.clear.sky), dustCol: new THREE.Color(0x8a7d62),
      sunDir: SUN_DIRS.day.clone(), goldSky: GOLD.dusk.sky.clone(), goldSun: GOLD.dusk.sun.clone() });
    this.cur = mk(); this.tgt = mk();
    // Ground wetness 0..1: rain soaks the field into mud, which dries slowly afterwards.
    this.wet = 0;
    this.sky = new Sky(scene);
    this.skyState = {
      horizon: new THREE.Color(), zenith: new THREE.Color(), sunDir: new THREE.Vector3(), sunCol: new THREE.Color(), sunVis: 1, glow: 1,
      moonDir: MOON_DIR, moonVis: 0, stars: 0, night: 0, cover: 0.4, cloudCol: new THREE.Color(), cloudVis: 1, mist: 0, mistCol: new THREE.Color(), haze: 0.1, wind: game.wind,
    };
    this.lightDir = new THREE.Vector3();
    this.gust = 1; this.gustT = 0; this.gustTgt = 1;

    // Blowing dust or sand: fast streaks skimming the ground in a gale.
    const dp = new Float32Array(DUST_N * 6);
    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3).setUsage(THREE.DynamicDrawUsage));
    this.dustMat = new THREE.LineBasicMaterial({ color: 0x8a7d62, transparent: true, opacity: 0.45, depthWrite: false });
    this.dust = new THREE.LineSegments(this.dustGeo, this.dustMat);
    this.dust.frustumCulled = false; this.dust.visible = false;
    scene.add(this.dust);
    this.motes = [];
    for (let i = 0; i < DUST_N; i++) this.motes.push({ x: (Math.random() - 0.5) * BOX * 2, y: Math.random() * 9, z: (Math.random() - 0.5) * BOX * 2, v: 0.6 + Math.random() * 0.8, ph: Math.random() * 6 });

    // Rain: short streaks that fall fast and slant with the wind.
    const rp = new Float32Array(RAIN_N * 6);
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3).setUsage(THREE.DynamicDrawUsage));
    this.rainMat = new THREE.LineBasicMaterial({ color: 0xb8c4d0, transparent: true, opacity: 0.4, depthWrite: false });
    this.rain = new THREE.LineSegments(this.rainGeo, this.rainMat);
    this.rain.frustumCulled = false;
    scene.add(this.rain);
    this.drops = [];
    for (let i = 0; i < RAIN_N; i++) this.drops.push({ x: (Math.random() - 0.5) * BOX * 2, y: Math.random() * TOP, z: (Math.random() - 0.5) * BOX * 2, v: 18 + Math.random() * 6 });

    // Snow: slow, swirling flakes.
    const sp = new Float32Array(SNOW_N * 3);
    this.snowGeo = new THREE.BufferGeometry();
    this.snowGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3).setUsage(THREE.DynamicDrawUsage));
    this.snowMat = new THREE.PointsMaterial({ color: 0xf2f4f6, size: 0.14, map: flakeTexture(), alphaTest: 0.02, transparent: true, opacity: 0.95, depthWrite: false });
    // A blizzard: snow driven flat on the gale, drawn as short streaks along the wind.
    const drp = new Float32Array(DRIFT_N * 6);
    this.driftGeo = new THREE.BufferGeometry();
    this.driftGeo.setAttribute('position', new THREE.BufferAttribute(drp, 3).setUsage(THREE.DynamicDrawUsage));
    this.driftMat = new THREE.LineBasicMaterial({ color: 0xf4f6f8, transparent: true, opacity: 0.55, depthWrite: false });
    this.drift = new THREE.LineSegments(this.driftGeo, this.driftMat);
    this.drift.frustumCulled = false; this.drift.visible = false;
    scene.add(this.drift);
    this.drifts = [];
    for (let i = 0; i < DRIFT_N; i++) this.drifts.push({ x: (Math.random() - 0.5) * BOX * 2, y: Math.random() * 9, z: (Math.random() - 0.5) * BOX * 2, v: 0.6 + Math.random() * 0.9, s: 0.7 + Math.random() * 0.7 });
    this.white = 0; this.whiteT = 25 + Math.random() * 20; this.whiteOn = 0;
    this.snow = new THREE.Points(this.snowGeo, this.snowMat);
    this.snow.frustumCulled = false;
    scene.add(this.snow);
    this.flakes = [];
    for (let i = 0; i < SNOW_N; i++) this.flakes.push({ x: (Math.random() - 0.5) * BOX * 2, y: Math.random() * TOP, z: (Math.random() - 0.5) * BOX * 2, v: 0.9 + Math.random() * 0.8, ph: Math.random() * 6 });

    // Illumination flares: a fixed pool of lights (a constant light count avoids shader rebuilds).
    this.flares = [];
    const flareGeo = new THREE.IcosahedronGeometry(0.35, 1);
    const halo = haloTexture();
    // A parachute: a shallow cloth dome with its shroud lines gathered to the flare below.
    const chuteGeo = new THREE.SphereGeometry(1.1, 10, 4, 0, Math.PI * 2, 0, Math.PI * 0.42);
    const chuteMat = new THREE.MeshLambertMaterial({ color: 0xb8b2a0, side: THREE.DoubleSide });
    const lineGeo = new THREE.BufferGeometry();
    const lp = [];
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; lp.push(0, -1.6, 0, Math.cos(a) * 1.0, 0.44, Math.sin(a) * 1.0); }
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    const lineMat = new THREE.LineBasicMaterial({ color: 0x5a5850 });
    for (let i = 0; i < 4; i++) {
      const light = new THREE.PointLight(0xfff0d0, 0, 230, 1);
      const mesh = new THREE.Mesh(flareGeo, new THREE.MeshBasicMaterial({ color: 0xfff6dc, fog: false }));
      mesh.visible = false;
      // The glow in the air round it, seen from far off and through fog and smoke.
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: 0xfff0d0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      glow.visible = false; glow.renderOrder = 5;
      const chute = new THREE.Group();
      chute.add(new THREE.Mesh(chuteGeo, chuteMat), new THREE.LineSegments(lineGeo, lineMat));
      chute.visible = false;
      scene.add(light, mesh, glow, chute);
      this.flares.push({ light, mesh, glow, chute, active: false, t: 0, bright: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3() });
    }
    // Signal stars: seen, not lit by, so no light of their own (a stand-in the flare code can set);
    // a pool of their own, so a signal never takes the place of a flare lighting the field.
    for (let i = 0; i < 3; i++) {
      const light = { intensity: 0, distance: 0, color: new THREE.Color(), position: new THREE.Vector3() };
      const mesh = new THREE.Mesh(flareGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
      mesh.visible = false;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      glow.visible = false; glow.renderOrder = 5;
      const chute = new THREE.Group(); chute.visible = false;
      scene.add(mesh, glow);
      this.flares.push({ light, mesh, glow, chute, unlit: true, active: false, t: 0, bright: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3() });
    }
    this.flareStock = 0; this.autoFlareT = 20; this.shellT = 12;
    this.lightningT = 10; this.flashT = 0; this.flash = 0;
    this.rainSnd = null; this.windSnd = null;
  }

  /** Conditions for the coming wave. `instant` skips the transition (new game). */
  set(kind, tod, instant = false) {
    if (typeof tod !== 'string') tod = tod ? 'night' : 'day';
    this.kind = kind; this.tod = tod;
    const night = tod === 'night';
    this.night = night;
    // A map can tint the presets (warm desert sky...).
    const p = { dust: 0, dustC: 0x8a7d62, ...PRESETS[kind] || PRESETS.clear, ...(MAP.presets && MAP.presets[kind]) };
    // Fog from the options page lies over whatever the weather is.
    const fo = FOG_OPTS[this.fogOpt];
    if (fo) { p.near = Math.min(p.near, fo.near); p.far = Math.min(p.far, fo.far); p.vis = Math.min(p.vis, fo.vis); p.mist = Math.max(p.mist, fo.mist); }
    else if (this.fogOpt === 'off') { p.near = Math.max(p.near, 60); p.far = Math.max(p.far, 260); p.vis = Math.max(p.vis, 0.85); p.mist = 0; }
    const gold = tod === 'dawn' || tod === 'dusk';
    if (tod === 'dawn' && this.fogOpt !== 'off') p.mist = Math.max(p.mist, 0.5); // morning mist in the hollows
    const t = this.tgt;
    Object.assign(t, p, { night: night ? 1 : 0, gold: gold ? 1 : 0 });
    // No two skies alike: how much cloud a fair day has varies, overcast stays overcast.
    t.cover = p.cover >= 0.9 ? p.cover : Math.max(0.05, Math.min(1, p.cover + (Math.random() - 0.5) * 0.5));
    this.sky.plan(kind, instant);
    // The wind keeps to one quarter through a battle: a fresh heading at the start, and a shift of
    // up to 20 degrees either way when the weather turns.
    this.windHeading = instant || this.windHeading === undefined ? Math.random() * Math.PI * 2 : this.windHeading + (Math.random() - 0.5) * 0.7;
    t.skyC.set(p.sky); t.dustCol.set(p.dustC);
    t.sunDir.copy(SUN_DIRS[gold ? tod : 'day']);
    if (gold) { t.goldSky.copy(GOLD[tod].sky); t.goldSun.copy(GOLD[tod].sun); }
    if (gold) { t.hemi *= 0.8; t.vis *= 0.92; t.far *= 0.9; }
    if (night) { t.far *= 0.75; t.near *= 0.6; }
    if (instant) {
      const c = this.cur;
      Object.assign(c, { ...t, skyC: c.skyC.copy(t.skyC), dustCol: c.dustCol.copy(t.dustCol), sunDir: c.sunDir.copy(t.sunDir), goldSky: c.goldSky.copy(t.goldSky), goldSun: c.goldSun.copy(t.goldSun) });
      this.wet = Math.min(1, p.rain * 0.7);
    }
    this.flareStock = night ? 3 : 0;
    this.autoFlareT = 4; this.shellT = 10 + Math.random() * 10;
    for (const f of this.flares) if (!night && f.active) f.burnT = Math.min(f.burnT, f.t + 1);
  }

  /** Wind strength multiplier for smoke, rain, trees and dust. */
  get windStrength() { return this.cur.wind * this.gust; }

  /** How muddy the ground is (0 dry .. 1 a quagmire). Frozen or sandy ground never gets there. */
  get mud() { return MAP.id === 'desert' || MAP.id === 'forest' ? this.wet * 0.25 : this.wet; }

  label() {
    const parts = [];
    if (this.tod !== 'day') parts.push(this.tod.toUpperCase());
    if (WEATHER_NAMES[this.kind]) parts.push(WEATHER_NAMES[this.kind]);
    return parts.join(' · ');
  }

  /** How much of the field can be seen: crews' spotting range and enemy aim depend on it. */
  get visibility() {
    // Each burning flare lights its part of the field; together they can turn night half to day.
    let lit = 0;
    for (const f of this.flares) if (f.active) lit += f.bright * (f.kind === 'shell' ? 1.4 : f.kind === 'para' ? 1 : 0.75);
    const nightK = lerp(0.32, 0.85, Math.min(1, lit));
    // A white-out: you can't see the end of the wire, and neither can anyone else.
    return this.cur.vis * lerp(1, nightK, this.cur.night) * (1 - this.white * 0.72);
  }

  /** Fire a flare from `from` over `to`. `kind` 'para': a rocket that bursts high and hangs
   *  under a parachute for a long time. 'star': a Very-pistol star that arcs over a section of
   *  the field, burning as it climbs and falls, and fizzles out before it lands. 'rocket': a
   *  signal or illumination rocket that climbs a long way, 90-130 m, arcing over on a trail of
   *  smoke and sparks, through the cloud and the smoke, and burns most of the way down; `color`
   *  (a hex) makes it a coloured signal star (green: they're attacking; red: help, or fall back). */
  launchFlare(from, to, byPlayer = false, kind = 'para', color = null) {
    // A free flare, or the dimmest (a star shell is not cut short for a Very light).
    const signal = color != null;
    const pool = this.flares.filter((x) => !!x.unlit === signal);
    const f = pool.find((x) => !x.active) || (signal ? null : pool.reduce((a, b) => ((a.kind === 'shell') - (b.kind === 'shell') || a.bright - b.bright) < 0 ? a : b));
    if (!f) return false; // every signal star already up
    if (byPlayer) { if (this.flareStock <= 0 || this.cur.night < 0.5) return false; this.flareStock--; }
    f.active = true; f.t = 0; f.kind = kind; f.bright = 0; f.sparkAcc = 0; f.ground = 0; f.caught = false; f.swing = Math.random() * 6;
    f.from.copy(from); f.pos.copy(from); f.mesh.visible = true;
    f.drift = (Math.random() - 0.5) * 0.8;
    f.tint = color == null ? null : (f.tintC ||= new THREE.Color()).set(color);
    if (kind === 'shell') {
      // A star shell from the guns far behind our line: unseen in flight, it bursts high over
      // the field and lets out a big flare on a parachute that lights everything for half a minute.
      const D = Math.hypot(to.x - from.x, to.z - from.z);
      f.t = -(1.5 + D / 260);   // time of flight
      f.pos.set(to.x, 95 + Math.random() * 25, to.z); f.mesh.visible = false;
      f.burnT = 30 + Math.random() * 8; f.peak = 210;
      f.light.distance = 420;
      f.burst = false;
      this.game.audio.cannon(Math.max(180, D), 0);
      return true;
    } else if (kind === 'para') {
      f.to.set(to.x, 50 + Math.random() * 10, to.z);
      f.burnT = 1.6 + 20 + Math.random() * 4; f.peak = 100;
      f.light.distance = 230;
    } else if (kind === 'rocket') {
      // High: apex 90-130 m up, two-thirds of the way out, burning nearly all the way down.
      const H = 90 + Math.random() * 40, G = 9.8;
      const vy = Math.sqrt(2 * G * H), Tup = vy / G;
      const dx = to.x - from.x, dz = to.z - from.z, D = Math.hypot(dx, dz) || 1;
      const vh = (D * 0.65) / Tup;
      f.vel.set(dx / D * vh, vy, dz / D * vh);
      // A coloured star is a signal to be seen, not a light to see by: only a faint tint below.
      f.burnT = 12 + Math.random() * 3; f.peak = color == null ? 120 : 14;
      f.light.distance = color == null ? 300 : 140;
    } else {
      // Ballistic: apex 32-44 m up, about two-thirds of the way out, coming down beyond the target.
      const H = 32 + Math.random() * 12, G = 9.8;
      const vy = Math.sqrt(2 * G * H), Tup = vy / G;
      const dx = to.x - from.x, dz = to.z - from.z, D = Math.hypot(dx, dz) || 1;
      const vh = (D * 0.75) / Tup;
      f.vel.set(dx / D * vh, vy, dz / D * vh);
      f.burnT = 7 + Math.random() * 3; f.peak = 70;
      f.light.distance = 160;
    }
    this.game.audio.flarePop();
    return true;
  }

  /** A signal: `n` coloured stars shot up high, by the enemy from out beyond the field (`side`
   *  'foe': green as an attack goes in, red as it's called off) or by us (`side` 'ours', from
   *  `at`: red for help). Seen by day as a coloured star on a long white trail of smoke. */
  signal(color, side = 'foe', n = 1, at = null) {
    for (let i = 0; i < n; i++) {
      const x = at ? at.x : (Math.random() - 0.5) * 140;
      const from = side === 'foe' ? new THREE.Vector3(x, heightAt(x, -140) + 1, -140 - Math.random() * 15)
        : new THREE.Vector3(x + (Math.random() - 0.5) * 4, (at ? at.y : heightAt(x, 4)) + 1, at ? at.z + 2 : 4);
      const to = new THREE.Vector3(from.x + (Math.random() - 0.5) * 50, 0, side === 'foe' ? -50 - Math.random() * 30 : -60 - Math.random() * 30);
      setTimeout(() => { if (!this.game.over) this.launchFlare(from, to, false, 'rocket', color); }, i * (500 + Math.random() * 700));
    }
  }

  /** Light from one flare, 0..1: catches, burns bright, then dims, reddens and sputters out. */
  flareCurve(f) {
    const start = f.kind === 'para' ? 1.6 : f.kind === 'shell' ? 0.25 : f.kind === 'rocket' ? 0.15 : 0.35, len = f.burnT - start;
    if (f.t < start) return 0;
    const u = (f.t - start) / len; // 0..1 through the burn
    let k = Math.min(1, (f.t - start) / 0.35);
    if (u > 0.62) k *= Math.pow(Math.max(0, 1 - (u - 0.62) / 0.38), 1.6); // burning down
    // Flicker grows as it gutters; the last moments come in spits and gasps.
    const flick = 1 - (0.12 + Math.max(0, u - 0.62) * 1.1) * Math.random();
    if (u > 0.93 && Math.random() < 0.45) k *= 0.15;
    // A Very star coming down burns itself out before it reaches the ground.
    if ((f.kind === 'star' || f.kind === 'rocket') && f.vel.y < 0) {
      const gk = Math.min(1, Math.max(0, (f.pos.y - f.ground - 2) / 14));
      k *= Math.pow(gk, 0.8);
      if (gk < 0.4 && Math.random() < 0.35) k *= 0.2;
    }
    return Math.max(0, k * flick);
  }

  /** `silent`: behind the menu, keep the sky moving but make no sound. */
  update(dt, silent = false) {
    const g = this.game, c = this.cur, t = this.tgt;
    // Ease toward the target conditions.
    const k = Math.min(1, dt * 0.35);
    for (const key of ['near', 'far', 'hemi', 'sun', 'rain', 'snow', 'wind', 'vis', 'night', 'dust', 'gold', 'cover', 'mist']) c[key] = lerp(c[key], t[key], k);
    c.skyC.lerp(t.skyC, k); c.dustCol.lerp(t.dustCol, k);
    c.sunDir.lerp(t.sunDir, k).normalize(); c.goldSky.lerp(t.goldSky, k); c.goldSun.lerp(t.goldSun, k);
    // Rain soaks the ground over a minute or so; it dries much more slowly.
    if (c.rain > 0.05) this.wet = Math.min(1, this.wet + dt * c.rain / 45);
    else this.wet = Math.max(0, this.wet - dt / (c.snow > 0.2 ? 400 : 160));
    // Gusts: the wind rises and falls every few seconds, more violently in a gale.
    this.gustT -= dt;
    if (this.gustT <= 0) { this.gustT = 2 + Math.random() * 5; this.gustTgt = 0.6 + Math.random() * (c.wind > 2 ? 1.1 : 0.6); }
    this.gust += (this.gustTgt - this.gust) * Math.min(1, dt * 0.8);

    // Lightning in heavy rain: a double flash, thunder rolls in a moment later.
    this.flash = Math.max(0, this.flash - dt * 9);
    if (c.rain > 0.6) {
      this.lightningT -= dt;
      if (this.lightningT <= 0) {
        this.lightningT = 9 + Math.random() * 16;
        // Reduce flashing (Options): one faint flash, not a bright double one.
        const calm = g.opts && g.opts.calm;
        this.flash = calm ? 0.2 : 1; this.flashT = calm ? 0 : 0.16 + Math.random() * 0.1;
        if (!silent) g.audio.thunder(1 + Math.random() * 3);
      }
      if (this.flashT > 0 && (this.flashT -= dt) <= 0) this.flash = 0.8;
    }

    // Sky, fog and light. Dawn and dusk warm the horizon (less so under heavy cloud).
    const n = c.night, gold = c.gold * (1 - c.cover * 0.55) * (1 - n);
    const horizon = this.skyState.horizon;
    horizon.copy(c.skyC).lerp(c.goldSky, gold * 0.75).lerp(NIGHT_FOG, n);
    if (this.flash) horizon.lerp(FLASH, this.flash * 0.5);
    // Burning flares light the haze: the night fog turns a pale grey round the field.
    let flareLit = 0, shellLit = 0;
    for (const f of this.flares) if (f.active && !f.unlit) {
      flareLit += f.bright * (f.kind === 'shell' ? 1.3 : f.kind === 'para' ? 1 : 0.6);
      if (f.kind === 'shell') shellLit += f.bright;
    }
    shellLit = Math.min(1, shellLit) * n;
    this.shellLit = shellLit;
    flareLit = Math.min(1.3, flareLit) * n;
    this.flareLit = flareLit;
    if (flareLit > 0.002) horizon.lerp(FLARE_SKY, Math.min(0.45, flareLit * 0.36));
    // Shellfire out in the dark glows on the sky and the haze.
    const boom = g.booms ? g.booms.sky : 0;
    if (boom > 0.002) horizon.lerp(BOOM_SKY, boom * 0.22);
    g.scene.background.copy(horizon);
    g.scene.fog.color.copy(horizon);
    // White-outs in a blizzard: every so often the snow and the gale close in together for a few
    // seconds and the whole world goes white, the far end of the field gone, then it lifts.
    const bliz = Math.max(0, Math.min(1, (c.snow - 1) / 0.5)) * Math.min(1, g.wind.length() / 4.5);
    if (bliz > 0.3 && !silent) {
      if (this.whiteOn > 0) this.whiteOn -= dt;
      else if ((this.whiteT -= dt) <= 0) {
        this.whiteOn = 8 + Math.random() * 10; this.whiteT = 30 + Math.random() * 40;
        if (!g.inBreak && !g.over) g.notify('White-out: you can hardly see past the wire', 'warn');
      }
    } else this.whiteOn = 0;
    this.white += ((this.whiteOn > 0 ? bliz : 0) - this.white) * Math.min(1, dt * (this.whiteOn > 0 ? 0.6 : 0.35));
    const wh = this.white;
    if (wh > 0.002) { horizon.lerp(WHITE_FOG, wh * 0.85 * (1 - n * 0.7)); g.scene.background.copy(horizon); g.scene.fog.color.copy(horizon); }
    g.scene.fog.near = lerp(c.near, 2, wh); g.scene.fog.far = lerp(c.far, 34, wh);
    const env = g.env;
    env.hemi.intensity = c.hemi * lerp(1, 0.17, n) + this.flash * 2.2 + boom * 0.35 + flareLit * 0.22;
    env.hemi.color.copy(DAY_HEMI).lerp(c.goldSky, gold * 0.4).lerp(NIGHT_HEMI, n);
    env.hemi.groundColor.copy(DAY_GROUND).lerp(NIGHT_GROUND, n);
    env.sun.intensity = c.sun * lerp(1, 0.22, n) * (1 - c.gold * 0.15);
    env.sun.color.copy(DAY_SUN).lerp(c.goldSun, c.gold * (1 - n)).lerp(MOON, n);
    // The key light comes from the sun by day and the moon by night.
    this.lightDir.copy(c.sunDir).lerp(MOON_DIR, n).normalize();
    env.sun.position.copy(this.lightDir).multiplyScalar(100);

    // Sky dome, clouds, mist and glare.
    const ss = this.skyState, overcast = Math.min(1, c.cover);
    ss.zenith.copy(horizon).multiplyScalar(0.72).lerp(_c2.setRGB(0.32, 0.42, 0.55).multiplyScalar(lerp(1, 0.12, n)), 0.35 * (1 - overcast)).lerp(_c.copy(horizon).multiplyScalar(0.88), overcast * 0.7);
    if (n > 0) ss.zenith.lerp(_c.setRGB(0.02, 0.03, 0.06), n * 0.8);
    ss.sunDir.copy(c.sunDir);
    ss.sunCol.copy(DAY_SUN).lerp(c.goldSun, c.gold);
    const clearSky = (1 - overcast * 0.92) * Math.max(0, (c.vis - 0.45) / 0.55);
    ss.sunVis = clearSky * (1 - n);
    ss.glow = (0.35 + clearSky * 0.65) * (1 - n) * (1 + c.gold * 0.5);
    ss.moonVis = n * (1 - overcast * 0.75) * Math.max(0.15, c.vis);
    // A star shell's glare washes out the stars.
    ss.stars = n * Math.max(0, (c.vis - 0.4) / 0.6) * (1 - shellLit * 0.85);
    ss.cover = c.cover; ss.night = n;
    ss.cloudCol.copy(DAY_CLOUD).lerp(RAIN_CLOUD, Math.min(1, c.rain * 0.8 + c.snow * 0.25)).lerp(c.goldSky, gold * 0.5).lerp(NIGHT_CLOUD, n);
    if (this.flash) ss.cloudCol.lerp(FLASH, this.flash);
    if (boom > 0.002) ss.cloudCol.lerp(BOOM_SKY, boom * 0.28);
    // Lit from below by a star shell, the clouds show pale against the sky.
    if (shellLit > 0.002) { ss.cloudCol.lerp(SHELL_CLOUD, shellLit * 0.75); ss.zenith.lerp(SHELL_ZENITH, shellLit * 0.35); }
    ss.cloudVis = Math.max(0, Math.min(1, (c.far - 70) / 110));
    ss.mist = c.mist;
    ss.mistCol.copy(horizon).lerp(_c.setRGB(0.9, 0.9, 0.88), 0.25 * (1 - n));
    ss.haze = 0.06 + (1 - c.vis) * 0.7 + c.dust * 0.15;
    this.sky.update(dt, g.camera, ss);
    if (g.water) {
      _c.copy(horizon).multiplyScalar(1.05);
      g.water.update(g.time, { sky: _c, sunDir: this.lightDir, sunCol: _c2.copy(env.sun.color).multiplyScalar(n > 0.5 ? 0.35 * ss.moonVis : ss.sunVis + 0.15), rain: c.rain, dark: n });
    }
    // Splashes and puddles: sand drinks the rain, and frozen ground holds none.
    if (g.rainfx) g.rainfx.update(dt, c.rain, MAP.id === 'desert' ? this.wet * 0.35 : MAP.id === 'forest' ? 0 : this.wet, n, horizon, this.flash, this.lightDir, _c2);
    // Snow lies on the ground: brighten the terrain (less so in the dark).
    g.terrain.material.emissive.copy(SNOW_GLOW).multiplyScalar(Math.min(1, c.snow) * lerp(1, 0.18, n) * (MAP.id === 'forest' ? 0.4 : 1));
    // Mud: soaked ground goes dark and slick.
    g.terrain.material.color.setScalar(1).lerp(_c.setRGB(0.62, 0.58, 0.55), this.mud);
    env.smokeMat.color.setHex(0x3b3a38).lerp(NIGHT_FOG, n * 0.6);
    this.rainMat.color.setHex(0xb8c4d0).multiplyScalar(lerp(1, 0.35, n) + this.flash);

    // Precipitation around the camera.
    g.camera.getWorldPosition(_v);
    const wx = g.wind.x, wz = g.wind.z;
    if (c.rain > 0.02) {
      const a = this.rainGeo.attributes.position.array;
      const count = Math.floor(RAIN_N * Math.min(1, c.rain));
      for (let i = 0; i < count; i++) {
        const d = this.drops[i];
        d.y -= d.v * dt; d.x += wx * 1.6 * dt; d.z += wz * 1.6 * dt;
        if (d.y < -3) { d.y += TOP; d.x = (Math.random() - 0.5) * BOX * 2; d.z = (Math.random() - 0.5) * BOX * 2; }
        if (d.x > BOX) d.x -= BOX * 2; else if (d.x < -BOX) d.x += BOX * 2;
        if (d.z > BOX) d.z -= BOX * 2; else if (d.z < -BOX) d.z += BOX * 2;
        const x = _v.x + d.x, y = _v.y + d.y - 4, z = _v.z + d.z, j = i * 6;
        a[j] = x; a[j + 1] = y; a[j + 2] = z;
        a[j + 3] = x - wx * 0.06; a[j + 4] = y + 0.55; a[j + 5] = z - wz * 0.06;
      }
      this.rainGeo.setDrawRange(0, count * 2);
      this.rainGeo.attributes.position.needsUpdate = true;
      this.rain.visible = true;
    } else this.rain.visible = false;
    if (c.snow > 0.02) {
      const a = this.snowGeo.attributes.position.array;
      const count = Math.floor(SNOW_N * Math.min(1, c.snow * 0.7 + this.white * 0.3));
      const time = g.time;
      for (let i = 0; i < count; i++) {
        const f = this.flakes[i];
        f.y -= f.v * dt;
        f.x += (wx * 0.9 + Math.sin(time * 0.9 + f.ph) * 0.5) * dt;
        f.z += (wz * 0.9 + Math.cos(time * 0.7 + f.ph) * 0.4) * dt;
        if (f.y < -3) f.y += TOP;
        if (f.x > BOX) f.x -= BOX * 2; else if (f.x < -BOX) f.x += BOX * 2;
        if (f.z > BOX) f.z -= BOX * 2; else if (f.z < -BOX) f.z += BOX * 2;
        a[i * 3] = _v.x + f.x; a[i * 3 + 1] = _v.y + f.y - 4; a[i * 3 + 2] = _v.z + f.z;
      }
      this.snowGeo.setDrawRange(0, count);
      this.snowGeo.attributes.position.needsUpdate = true;
      this.snowMat.color.setScalar(lerp(0.95, 0.4, n));
      this.snow.visible = true;
    } else this.snow.visible = false;
    // The gale's driven snow: streaks along the wind, thickest near the ground.
    const windy = Math.min(1, Math.max(0, (g.wind.length() - 2.2) / 2.5)) * Math.min(1, c.snow);
    if (windy > 0.05) {
      const a = this.driftGeo.attributes.position.array;
      const count = Math.floor(DRIFT_N * Math.min(1, windy * (0.7 + this.white * 0.5)));
      const sx = wx * 2.2, sz = wz * 2.2;
      for (let i = 0; i < count; i++) {
        const d = this.drifts[i];
        d.x += sx * d.s * dt; d.z += sz * d.s * dt; d.y -= d.v * dt;
        if (d.y < -3.5) { d.y = 5 + Math.random() * 4; }
        if (d.x > BOX) d.x -= BOX * 2; else if (d.x < -BOX) d.x += BOX * 2;
        if (d.z > BOX) d.z -= BOX * 2; else if (d.z < -BOX) d.z += BOX * 2;
        const x = _v.x + d.x, y = _v.y + d.y - 3, z = _v.z + d.z, j = i * 6;
        a[j] = x; a[j + 1] = y; a[j + 2] = z;
        a[j + 3] = x - sx * 0.07 * d.s; a[j + 4] = y + 0.02; a[j + 5] = z - sz * 0.07 * d.s;
      }
      this.driftGeo.setDrawRange(0, count * 2);
      this.driftGeo.attributes.position.needsUpdate = true;
      this.driftMat.opacity = 0.5 * lerp(1, 0.35, n);
      this.drift.visible = true;
    } else this.drift.visible = false;
    if (c.dust > 0.03) {
      const a = this.dustGeo.attributes.position.array;
      const count = Math.floor(DUST_N * Math.min(1, c.dust));
      const time = g.time, wl = Math.hypot(wx, wz) || 1;
      for (let i = 0; i < count; i++) {
        const m = this.motes[i];
        m.x += wx * 1.4 * m.v * dt; m.z += wz * 1.4 * m.v * dt;
        m.y += Math.sin(time * 2 + m.ph) * 0.3 * dt;
        if (m.x > BOX) m.x -= BOX * 2; else if (m.x < -BOX) m.x += BOX * 2;
        if (m.z > BOX) m.z -= BOX * 2; else if (m.z < -BOX) m.z += BOX * 2;
        const x = _v.x + m.x, z = _v.z + m.z, y = _v.y - 2.5 + m.y, j = i * 6;
        a[j] = x; a[j + 1] = y; a[j + 2] = z;
        a[j + 3] = x - wx / wl * 0.5; a[j + 4] = y; a[j + 5] = z - wz / wl * 0.5;
      }
      this.dustGeo.setDrawRange(0, count * 2);
      this.dustGeo.attributes.position.needsUpdate = true;
      this.dustMat.color.copy(c.dustCol).multiplyScalar(lerp(1, 0.3, n));
      this.dustMat.opacity = Math.min(0.6, 0.25 + c.dust * 0.25);
      this.dust.visible = true;
    } else this.dust.visible = false;

    // Flares: a parachute flare climbs on a rocket trail, pops, then sinks swaying; a Very star
    // arcs over and falls. Both burn bright, then dim, redden and fizzle out.
    let anyFlare = 0;
    for (const f of this.flares) {
      if (!f.active) { f.light.intensity = 0; f.bright = 0; f.glow.visible = false; f.chute.visible = false; continue; }
      f.t += dt;
      if (f.kind === 'shell') {
        if (f.t < 0) { f.light.intensity = 0; f.bright = 0; f.glow.visible = false; f.chute.visible = false; continue; }
        if (!f.burst) {
          // The burst: a crack high overhead, a dirty puff of smoke, the flare and its chute thrown out.
          f.burst = true; f.mesh.visible = true;
          for (let i = 0; i < 6; i++) g.particles.smoke.spawn(f.pos, { x: (Math.random() - 0.5) * 3, y: (Math.random() - 0.5) * 2, z: (Math.random() - 0.5) * 3 }, 1.4 + Math.random(), 0x5a5652, 6);
          for (let i = 0; i < 10; i++) g.particles.fire.spawn(f.pos, { x: (Math.random() - 0.5) * 8, y: (Math.random() - 0.5) * 6, z: (Math.random() - 0.5) * 8 }, 0.08, 0xffd890, 0.5);
          if (g.audio.shellBurst) g.audio.shellBurst(f.pos.distanceTo(g.playerPos));
        }
        // Hangs under its big chute, sinking slowly, carried by the wind.
        f.pos.y -= 2.6 * dt;
        f.pos.x += (g.wind.x * 1.1 + Math.sin(f.t * 0.7) * f.drift) * dt;
        f.pos.z += g.wind.z * 1.1 * dt;
      } else if (f.kind === 'para') {
        if (f.t < 1.6) {
          const u = f.t / 1.6;
          f.pos.lerpVectors(f.from, f.to, u); f.pos.y = lerp(f.from.y, f.to.y, Math.sin(u * Math.PI / 2));
          g.particles.fire.spawn(f.pos, { x: 0, y: -1, z: 0 }, 0.08, 0xffc060, 0.35);
        } else {
          f.pos.y -= 1.9 * dt;
          f.pos.x += (g.wind.x * 0.6 + Math.sin(f.t * 1.3) * f.drift) * dt;
          f.pos.z += g.wind.z * 0.6 * dt;
        }
      } else {
        // Ballistic arc; air drag slows the fall once it tips over.
        f.vel.y -= 9.8 * dt;
        if (f.vel.y < 0) { const d = Math.max(0, 1 - dt * 0.9); f.vel.x *= d; f.vel.z *= d; f.vel.y = Math.max(f.vel.y, -9); }
        f.pos.x += (f.vel.x + g.wind.x * 0.3) * dt; f.pos.y += f.vel.y * dt; f.pos.z += (f.vel.z + g.wind.z * 0.3) * dt;
        if (f.t < 0.35) g.particles.fire.spawn(f.pos, { x: 0, y: -0.5, z: 0 }, 0.07, 0xffc060, 0.25);
        // A rocket climbing: a hissing stream of sparks and a long trail of smoke across the sky.
        if (f.kind === 'rocket' && f.vel.y > 0) {
          f.trailAcc = (f.trailAcc || 0) + dt * 22;
          while (f.trailAcc >= 1) {
            f.trailAcc--;
            g.particles.fire.spawn(f.pos, { x: (Math.random() - 0.5) * 1.5, y: -2 - Math.random() * 2, z: (Math.random() - 0.5) * 1.5 }, 0.06, 0xffd890, 0.35);
            if (Math.random() < 0.55) g.particles.smoke.spawn(f.pos, { x: 0, y: 0.15, z: 0 }, 0.55 + Math.random() * 0.3, 0xdcd8d0, 6 + Math.random() * 2);
          }
        }
        f.ground = heightAt(f.pos.x, f.pos.z);
        if (f.vel.y < 0 && f.pos.y < f.ground + 2) f.burnT = Math.min(f.burnT, f.t); // burnt out just above the ground, coming down
      }
      const b = this.flareCurve(f);
      f.bright = b;
      const end = f.t >= f.burnT;
      f.light.intensity = f.peak * b;
      // White-hot while it burns well, through yellow to a dull orange as it dies.
      const u = Math.min(1, Math.max(0, (f.t / f.burnT - 0.6) / 0.4));
      if (f.tint) {
        // A signal star keeps its colour, paling a little at the white-hot heart.
        f.light.color.copy(f.tint);
        f.mesh.material.color.copy(f.tint).lerp(WHITE, 0.35);
      } else {
        f.light.color.setRGB(1, 0.94 - u * 0.36, 0.82 - u * 0.62);
        f.mesh.material.color.setRGB(1, 0.96 - u * 0.4, 0.86 - u * 0.66);
      }
      // In cloud or thick smoke the flare itself is lost and its light spreads into a soft glow
      // that moves through the murk, then it comes out the other side.
      const murk = Math.min(1, Math.max(this.sky.cloudAt(f.pos), g.smokeAt ? g.smokeAt(f.pos) : 0));
      f.murk = (f.murk || 0) + (murk - (f.murk || 0)) * Math.min(1, dt * 6);
      const m = f.murk;
      f.mesh.scale.setScalar((f.kind === 'shell' ? 1.6 : f.kind === 'para' ? 1 : f.kind === 'rocket' ? 0.85 : 0.7) * (0.35 + b * 0.75) * (0.85 + Math.random() * 0.35) * (1 - m * 0.85));
      f.mesh.visible = f.active && m < 0.93;
      f.light.intensity *= 1 - m * 0.25;
      // It catches: anyone out in the open caught in the light throws himself flat (only in the dark).
      if (!f.caught && b > 0.5 && c.night > 0.5) { f.caught = true; if (g.flareCaught) g.flareCaught(f.pos, f.kind === 'shell' ? 80 : f.kind === 'para' ? 55 : f.kind === 'rocket' ? 60 : 38); }
      // The halo in the air: wide and soft, warmer as it burns down; stronger the darker the night.
      const hk = b * (0.35 + c.night * 0.65);
      f.glow.visible = hk > 0.01;
      f.glow.material.color.copy(f.light.color);
      f.glow.material.opacity = Math.min(1, hk * 0.85) * (1 - m * 0.3);
      f.glow.scale.setScalar((f.kind === 'shell' ? 30 : f.kind === 'para' ? 16 : f.kind === 'rocket' ? 14 : 10) * (0.55 + b * 0.6) * (1 + m * 2.2));
      if (b > 0.02) {
        // Smoke trail, and sparks dropping off as it burns down.
        const big = f.kind !== 'star';
        if (Math.random() < dt * (big ? 8 : 14)) g.particles.smoke.spawn(f.pos, { x: 0, y: 0.4, z: 0 }, f.kind === 'shell' ? 0.45 : big ? 0.25 : 0.16, 0x9c9890, f.kind === 'shell' ? 4 : big ? 3 : 1.8);
        f.sparkAcc += dt * (4 + u * 26);
        while (f.sparkAcc >= 1) { f.sparkAcc--; g.particles.fire.spawn(f.pos, { x: (Math.random() - 0.5) * 2, y: -1 - Math.random() * 3, z: (Math.random() - 0.5) * 2 }, 0.05, u > 0.5 ? 0xff9a40 : 0xffe0a0, 0.4 + Math.random() * 0.5); }
        anyFlare++;
      }
      if (end) {
        // A last spit of sparks and a puff of smoke where it went out.
        for (let i = 0; i < 6; i++) g.particles.fire.spawn(f.pos, { x: (Math.random() - 0.5) * 3, y: -1 - Math.random() * 2, z: (Math.random() - 0.5) * 3 }, 0.05, 0xff8a30, 0.5);
        g.particles.smoke.spawn(f.pos, { x: 0, y: 0.3, z: 0 }, 0.3, 0x8a8680, 3);
        f.active = false; f.mesh.visible = false; f.light.intensity = 0; f.bright = 0;
      }
      f.mesh.position.copy(f.pos); f.light.position.copy(f.pos); f.glow.position.copy(f.pos);
      // A parachute flare hangs under its canopy and swings: the light, and every shadow it
      // throws on the field, rocks gently to and fro.
      const shell = f.kind === 'shell', t0 = shell ? 0 : 1.6, S = shell ? 2 : 1;
      const chuteOn = f.active && f.kind !== 'star' && f.t > t0;
      f.chute.visible = chuteOn;
      if (chuteOn) {
        const sw = Math.sin(f.t * (shell ? 1.1 : 1.7) + f.swing) * 0.22, sw2 = Math.sin(f.t * 1.1 + f.swing * 2) * 0.12;
        f.chute.position.set(f.pos.x, f.pos.y + 1.6 * S, f.pos.z);
        f.chute.rotation.set(sw2, 0, sw);
        // The flare swings below the canopy: offset the light and the flare themselves.
        _v.set(Math.sin(sw) * 1.6 * S, 0, -Math.sin(sw2) * 1.6 * S);
        f.mesh.position.add(_v); f.light.position.add(_v); f.glow.position.add(_v);
        f.chute.scale.setScalar(S * Math.min(1, (f.t - t0) / 0.5));
      }
    }
    // At night our line keeps the field lit: Very stars over one section after another, now and
    // then a parachute flare, so the dark never lasts long.
    if (c.night > 0.6 && !g.inBreak && !g.over) {
      this.autoFlareT -= dt;
      if (this.autoFlareT <= 0 && anyFlare < 2) {
        this.autoFlareT = 5 + Math.random() * 7 + anyFlare * 4;
        const alive = g.enemies.filter((e) => e.alive);
        // A section of the front: where the enemy is, often enough; otherwise anywhere out there.
        const tgt = alive.length && Math.random() < 0.6 ? alive[(Math.random() * alive.length) | 0].pos
          : _v.set((Math.random() - 0.5) * 110, 0, -25 - Math.random() * 85);
        const from = g.squad && g.squad.length && Math.random() < 0.5 ? g.squad[(Math.random() * g.squad.length) | 0] : null;
        const st = g.stations[(Math.random() * 3) | 0];
        const src = from && from.alive ? _v2.set(from.pos.x, from.pos.y + 1.2, from.pos.z) : st.aimPos;
        const r = Math.random();
        this.launchFlare(src, tgt, false, r < 0.25 ? 'para' : r < 0.45 ? 'rocket' : 'star');
      }
      // The enemy lights up our side too: a rocket from out beyond the field, arcing high over
      // toward our wire; now and then a green star among them.
      if ((this.foeFlareT = (this.foeFlareT ?? 15 + Math.random() * 15) - dt) <= 0) {
        this.foeFlareT = 22 + Math.random() * 28;
        const x = (Math.random() - 0.5) * 120;
        this.launchFlare(_v2.set(x, heightAt(x, -130) + 1, -130), _v.set(x * 0.6 + (Math.random() - 0.5) * 30, 0, -20 - Math.random() * 25), false, 'rocket', Math.random() < 0.25 ? 0x6cff70 : null);
      }
    }

    // Star shells: every half minute or so the guns behind us put one up over the field.
    if (c.night > 0.6 && !g.inBreak && !g.over) {
      this.shellT -= dt;
      if (this.shellT <= 0) {
        this.shellT = 28 + Math.random() * 30;
        if (!this.flares.some((f) => f.active && f.kind === 'shell')) {
          const alive = g.enemies.filter((e) => e.alive);
          const e = alive.length ? alive[(Math.random() * alive.length) | 0] : null;
          const tx = e ? e.pos.x + (Math.random() - 0.5) * 30 : (Math.random() - 0.5) * 90;
          const tz = e ? e.pos.z - 10 - Math.random() * 20 : -50 - Math.random() * 60;
          this.launchFlare(_v2.set(tx * 0.3, 0, 260), _v.set(tx, 0, tz), false, 'shell');
        }
      }
    }

    // Ambience: rain hiss, or wind across the field in snow and fog.
    const au = g.audio;
    if (au.ctx && !silent) {
      if (!this.rainSnd) { this.rainSnd = au.ambience('rain'); this.windSnd = au.ambience('wind'); this.streamSnd = au.ambience('stream'); }
      this.rainSnd.set(c.rain * 0.9);
      const sd = g.water ? g.water.streamDistance(g.playerPos) : Infinity;
      this.streamSnd.set(sd < 120 ? Math.min(1, 25 / (sd + 5)) : 0);
      this.windSnd.set(Math.min(1.4, Math.max(c.snow, (1 - c.vis) * 0.8, c.night * 0.25, (c.wind - 1) * 0.3 * this.gust)) * 0.7);
    }
  }

  /** Silence the ambience (menu / game over). */
  mute() { if (this.rainSnd) { this.rainSnd.set(0); this.windSnd.set(0); this.streamSnd.set(0); } }
}
