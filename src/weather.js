import * as THREE from 'three';
import { MAP } from './terrain.js';

// Weather and time of day for each wave: sky, fog, light, precipitation, lightning and
// illumination flares at night. Everything eases from one wave's conditions to the next.

const PRESETS = {
  //          sky colour,   fog near/far, hemi, sun,  rain, snow, wind, visibility
  clear: { sky: 0x9aa6a8, near: 70, far: 280, hemi: 1.4, sun: 1.6, rain: 0, snow: 0, wind: 1, vis: 1 },
  rain: { sky: 0x737c80, near: 38, far: 185, hemi: 1.05, sun: 0.55, rain: 1, snow: 0, wind: 1.7, vis: 0.8 },
  fog: { sky: 0xa3a9a8, near: 6, far: 80, hemi: 1.25, sun: 0.5, rain: 0, snow: 0, wind: 0.35, vis: 0.5 },
  snow: { sky: 0xb4bbc0, near: 28, far: 165, hemi: 1.45, sun: 0.8, rain: 0, snow: 1, wind: 0.8, vis: 0.75 },
  wind: { sky: 0x8f9ba1, near: 55, far: 240, hemi: 1.3, sun: 1.1, rain: 0, snow: 0, wind: 4.2, vis: 0.88, dust: 0.45, dustC: 0x8a7d62 },
  blizzard: { sky: 0xc2c8cc, near: 10, far: 95, hemi: 1.5, sun: 0.6, rain: 0, snow: 1.6, wind: 4.8, vis: 0.5 },
  sandstorm: { sky: 0xb89c6c, near: 9, far: 100, hemi: 1.45, sun: 0.75, rain: 0, snow: 0, wind: 5.5, vis: 0.5, dust: 1.4, dustC: 0xc9a86e },
  storm: { sky: 0x5e676c, near: 30, far: 160, hemi: 0.95, sun: 0.45, rain: 1.5, snow: 0, wind: 4, vis: 0.7 },
};
export const WEATHER_NAMES = { clear: '', rain: 'RAIN', fog: 'FOG', snow: 'SNOW', wind: 'GALE', blizzard: 'BLIZZARD', sandstorm: 'SANDSTORM', storm: 'STORM' };
export const WEATHER_KINDS = Object.keys(PRESETS);

const NIGHT_SKY = new THREE.Color(0x0c111c), NIGHT_FOG = new THREE.Color(0x121720);
const DAY_HEMI = new THREE.Color(0xd8dccf), NIGHT_HEMI = new THREE.Color(0x6a7cae);
const DAY_GROUND = new THREE.Color(0x4a4433), NIGHT_GROUND = new THREE.Color(0x15140f);
const DAY_SUN = new THREE.Color(0xffe2b8), MOON = new THREE.Color(0x8a9ccc);
const SNOW_GLOW = new THREE.Color(0x5c6066), FLASH = new THREE.Color(0xc8d0e0);
const RAIN_N = 1600, SNOW_N = 2600, DUST_N = 1400, BOX = 34, TOP = 22;
const _c = new THREE.Color(), _v = new THREE.Vector3();
const lerp = THREE.MathUtils.lerp;

export class Weather {
  constructor(game) {
    this.game = game;
    const scene = game.scene;
    this.kind = 'clear'; this.night = false;
    const base = { dust: 0, dustC: 0x8a7d62 };
    this.cur = { ...base, ...PRESETS.clear, night: 0, skyC: new THREE.Color(PRESETS.clear.sky), dustCol: new THREE.Color(0x8a7d62) };
    this.tgt = { ...base, ...PRESETS.clear, night: 0, skyC: new THREE.Color(PRESETS.clear.sky), dustCol: new THREE.Color(0x8a7d62) };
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
    this.snowMat = new THREE.PointsMaterial({ color: 0xf2f4f6, size: 0.09, transparent: true, opacity: 0.9, depthWrite: false });
    this.snow = new THREE.Points(this.snowGeo, this.snowMat);
    this.snow.frustumCulled = false;
    scene.add(this.snow);
    this.flakes = [];
    for (let i = 0; i < SNOW_N; i++) this.flakes.push({ x: (Math.random() - 0.5) * BOX * 2, y: Math.random() * TOP, z: (Math.random() - 0.5) * BOX * 2, v: 0.9 + Math.random() * 0.8, ph: Math.random() * 6 });

    // Illumination flares: a fixed pool of lights (a constant light count avoids shader rebuilds).
    this.flares = [];
    const flareGeo = new THREE.IcosahedronGeometry(0.35, 1);
    for (let i = 0; i < 2; i++) {
      const light = new THREE.PointLight(0xfff0d0, 0, 230, 1);
      const mesh = new THREE.Mesh(flareGeo, new THREE.MeshBasicMaterial({ color: 0xfff6dc, fog: false }));
      mesh.visible = false;
      scene.add(light, mesh);
      this.flares.push({ light, mesh, active: false, t: 0, pos: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3() });
    }
    this.flareStock = 0; this.autoFlareT = 20;
    this.lightningT = 10; this.flashT = 0; this.flash = 0;
    this.rainSnd = null; this.windSnd = null;
  }

  /** Conditions for the coming wave. `instant` skips the transition (new game). */
  set(kind, night, instant = false) {
    this.kind = kind; this.night = night;
    // A map can tint the presets (warm desert sky...).
    const p = { dust: 0, dustC: 0x8a7d62, ...PRESETS[kind] || PRESETS.clear, ...(MAP.presets && MAP.presets[kind]) };
    Object.assign(this.tgt, p, { night: night ? 1 : 0 });
    this.tgt.skyC.set(p.sky); this.tgt.dustCol.set(p.dustC);
    if (night) { this.tgt.far *= 0.75; this.tgt.near *= 0.6; }
    if (instant) { Object.assign(this.cur, { ...this.tgt, skyC: this.cur.skyC.copy(this.tgt.skyC), dustCol: this.cur.dustCol.copy(this.tgt.dustCol) }); }
    this.flareStock = night ? 3 : 0;
    this.autoFlareT = 12;
    for (const f of this.flares) if (!night && f.active) f.t = Math.max(f.t, 23);
  }

  /** Wind strength multiplier for smoke, rain, trees and dust. */
  get windStrength() { return this.cur.wind * this.gust; }

  label() {
    const parts = [];
    if (this.night) parts.push('NIGHT');
    if (WEATHER_NAMES[this.kind]) parts.push(WEATHER_NAMES[this.kind]);
    return parts.join(' · ');
  }

  /** How much of the field can be seen: crews' spotting range and enemy aim depend on it. */
  get visibility() {
    const lit = this.flares.some((f) => f.active && f.t > 1.6 && f.t < 22);
    const nightK = lit ? 0.85 : 0.32;
    return this.cur.vis * lerp(1, nightK, this.cur.night);
  }

  /** Fire a parachute flare from `from` to burst high over `to`. */
  launchFlare(from, to, byPlayer = false) {
    const f = this.flares.find((x) => !x.active) || this.flares.reduce((a, b) => (a.t > b.t ? a : b));
    if (byPlayer) { if (this.flareStock <= 0 || this.cur.night < 0.5) return false; this.flareStock--; }
    f.active = true; f.t = 0;
    f.from.copy(from); f.to.set(to.x, 50 + Math.random() * 10, to.z);
    f.pos.copy(from); f.mesh.visible = true;
    f.drift = (Math.random() - 0.5) * 0.8;
    this.game.audio.flarePop();
    return true;
  }

  update(dt) {
    const g = this.game, c = this.cur, t = this.tgt;
    // Ease toward the target conditions.
    const k = Math.min(1, dt * 0.35);
    for (const key of ['near', 'far', 'hemi', 'sun', 'rain', 'snow', 'wind', 'vis', 'night', 'dust']) c[key] = lerp(c[key], t[key], k);
    c.skyC.lerp(t.skyC, k); c.dustCol.lerp(t.dustCol, k);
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
        this.flash = 1; this.flashT = 0.16 + Math.random() * 0.1;
        g.audio.thunder(1 + Math.random() * 3);
      }
      if (this.flashT > 0 && (this.flashT -= dt) <= 0) this.flash = 0.8;
    }

    // Sky, fog and light.
    const n = c.night;
    _c.copy(c.skyC).lerp(NIGHT_SKY, n);
    if (this.flash) _c.lerp(FLASH, this.flash * 0.6);
    g.scene.background.copy(_c);
    g.scene.fog.color.copy(c.skyC).lerp(NIGHT_FOG, n);
    if (this.flash) g.scene.fog.color.lerp(_c, this.flash * 0.5);
    g.scene.fog.near = c.near; g.scene.fog.far = c.far;
    const env = g.env;
    env.hemi.intensity = c.hemi * lerp(1, 0.17, n) + this.flash * 2.2;
    env.hemi.color.copy(DAY_HEMI).lerp(NIGHT_HEMI, n);
    env.hemi.groundColor.copy(DAY_GROUND).lerp(NIGHT_GROUND, n);
    env.sun.intensity = c.sun * lerp(1, 0.22, n);
    env.sun.color.copy(DAY_SUN).lerp(MOON, n);
    // Snow lies on the ground: brighten the terrain (less so in the dark).
    g.terrain.material.emissive.copy(SNOW_GLOW).multiplyScalar(Math.min(1, c.snow) * lerp(1, 0.18, n) * (MAP.id === 'forest' ? 0.4 : 1));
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
      const count = Math.floor(SNOW_N * Math.min(1, c.snow * 0.7));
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

    // Flares: climb on a rocket trail, pop, then sink under a parachute, swaying and flickering.
    let anyFlare = false;
    for (const f of this.flares) {
      if (!f.active) { f.light.intensity = 0; continue; }
      f.t += dt;
      if (f.t < 1.6) {
        const u = f.t / 1.6;
        f.pos.lerpVectors(f.from, f.to, u); f.pos.y = lerp(f.from.y, f.to.y, Math.sin(u * Math.PI / 2));
        g.particles.fire.spawn(f.pos, { x: 0, y: -1, z: 0 }, 0.08, 0xffc060, 0.35);
        f.light.intensity = 0;
      } else {
        f.pos.y -= 1.9 * dt;
        f.pos.x += (g.wind.x * 0.6 + Math.sin(f.t * 1.3) * f.drift) * dt;
        f.pos.z += g.wind.z * 0.6 * dt;
        const fade = Math.min(1, (f.t - 1.6) * 2) * Math.min(1, Math.max(0, 24 - f.t) / 2);
        f.light.intensity = (90 + Math.random() * 25) * fade;
        if (Math.random() < dt * 8) g.particles.smoke.spawn(f.pos, { x: 0, y: 0.4, z: 0 }, 0.25, 0x9c9890, 3);
        if (f.t > 24) { f.active = false; f.mesh.visible = false; f.light.intensity = 0; }
        anyFlare = true;
      }
      f.mesh.position.copy(f.pos); f.light.position.copy(f.pos);
      f.mesh.scale.setScalar(0.8 + Math.random() * 0.5);
    }
    // At night our own lines put up a flare now and then when none is burning.
    if (c.night > 0.6 && !g.inBreak && !g.over) {
      this.autoFlareT -= dt;
      if (this.autoFlareT <= 0 && !anyFlare) {
        this.autoFlareT = 25 + Math.random() * 20;
        const alive = g.enemies.filter((e) => e.alive);
        const tgt = alive.length ? alive[(Math.random() * alive.length) | 0].pos : _v.set((Math.random() - 0.5) * 60, 0, -60);
        const st = g.stations[(Math.random() * 3) | 0];
        this.launchFlare(st.aimPos, tgt);
      }
    }

    // Ambience: rain hiss, or wind across the field in snow and fog.
    const au = g.audio;
    if (au.ctx) {
      if (!this.rainSnd) { this.rainSnd = au.ambience('rain'); this.windSnd = au.ambience('wind'); }
      this.rainSnd.set(c.rain * 0.9);
      this.windSnd.set(Math.min(1.4, Math.max(c.snow, (1 - c.vis) * 0.8, c.night * 0.25, (c.wind - 1) * 0.3 * this.gust)) * 0.7);
    }
  }

  /** Silence the ambience (menu / game over). */
  mute() { if (this.rainSnd) { this.rainSnd.set(0); this.windSnd.set(0); } }
}
