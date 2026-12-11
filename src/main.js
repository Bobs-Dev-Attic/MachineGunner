import * as THREE from 'three';
import { Game, ARCADE_LEVELS } from './game.js';
import { Audio } from './audio.js';
import { crewStars, TRAITS } from './stations.js';
import { OBJECTIVES } from './objective.js';
import { MISSIONS, CAMPAIGNS, loadProgress, completeMission, missionsOf, isOpen, nextMission } from './campaign.js';
import { getItem, setItem, getNumber } from './storage.js';
import { MAPS } from './terrain.js';
import { WEATHER_KINDS, WEATHER_NAMES } from './weather.js';
import { loadOptions, saveOptions, DEFAULTS } from './options.js';
import { currentBuild, latestRelease, downloadAndInstall, installDownloaded, canSelfUpdate, updatesOffered, appVersion, installedSigner } from './updater.js';
import changelogText from '../CHANGELOG.md?raw';
import { Minimap } from './minimap.js';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Hints } from './hints.js';
import { INSIGNIA } from './soldier.js';
import { HISTORY } from './history.js';

const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

// ---------------------------------------------------------------- renderer
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isTouch ? 1.5 : 2));

// ---------------------------------------------------------------- HUD
const cache = {};
const setText = (id, v) => { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } };
const setStyle = (id, k, v) => { const key = id + k; if (cache[key] !== v) { cache[key] = v; $(id).style[k] = v; } };
const stEls = [...document.querySelectorAll('#stations .st')];
// The end-of-battle screens come up after a pause; leaving the battle first cancels them.
let endTimer = 0;
function endScreen(fn, ms) { clearTimeout(endTimer); endTimer = setTimeout(() => { endTimer = 0; if (running) fn(); }, ms); }

// Bar colours; the colour-blind palette (Options) is blue, yellow and orange.
const PALETTES = { std: { good: '#9fc16a', mid: '#e0b34a', bad: '#e0503a' }, cb: { good: '#5aa8f0', mid: '#e8d05a', bad: '#f08a1a' } };
let PAL = PALETTES.std;
const hud = {
  bannerT: 0, hitT: 0, hurtT: 0,
  update(g) {
    setStyle('hp', 'width', Math.min(100, g.health) + '%');
    setStyle('hp', 'background', g.health > 50 ? PAL.good : g.health > 25 ? PAL.mid : PAL.bad);
    setText('hp-n', String(Math.ceil(g.health)));
    $('hp').classList.toggle('crit', g.health <= 25);
    const cond = g.inBreak ? '' : g.weather.label();
    setText('wave', cond ? `${g.waveLabel} · ${cond}` : g.waveLabel);
    setStyle('cover', 'width', Math.round(g.station.cover * 100) + '%');
    const night = g.weather.cur.night > 0.5;
    // FLARE keeps its place by day, greyed out.
    if (cache.night !== night) { cache.night = night; $('flare-btn').classList.toggle('off', !night); $('flare-btn').disabled = !night; }
    setText('flare-n', String(g.weather.flareStock));
    $('flare-btn').classList.toggle('empty', g.weather.flareStock <= 0);
    setText('kills', `KILLS ${g.kills}`);
    setText('score', g.score.toLocaleString());
    const inf = g.cheat('infAmmo');
    setText('ammo-n', g.reloading > 0 ? '...' : inf ? '∞' : String(g.ammo));
    const low = !inf && g.ammo < 40 && !(g.reloading > 0);
    $('ammo').classList.toggle('low', low);
    setText('belt-l', low ? 'LOW BELT · RELOAD' : '/ BELT');
    setStyle('heat', 'width', (g.heat * 100).toFixed(0) + '%');
    $('heat').parentElement.classList.toggle('over', g.overheated);
    setText('heat-label', g.reloading > 0 ? 'CHANGING BELT' : g.overheated ? 'OVERHEATED!' : g.soak > 0.6 ? 'BARREL HEAT · SOAKED' : g.soak > 0.3 ? 'BARREL HEAT · WARM' : 'BARREL HEAT');
    setText('arty-n', String(g.arty));
    setText('air-n', String(g.air.count));
    // Reload timers: a clock under the count and a fill rising up the button as the next strike
    // gets ready. Nothing while the battery or the squadron has all it can hold.
    const an = g.artyNext, airNext = g.air.next;
    reloadTimer('arty', an, g.artyPeriod);
    reloadTimer('air', airNext, g.air.reloadTime);
    reloadTimer('flare', g.flareNext, g.flareReloadTime);
    $('flare-btn').classList.toggle('loading', g.weather.flareStock <= 0 && g.flareNext != null);
    $('air-btn').classList.toggle('empty', g.air.count <= 0 || g.air.planes.length > 0 || !!g.air.sortie);
    $('air-btn').classList.toggle('loading', g.air.count <= 0 && airNext != null);
    $('zoom-btn').classList.toggle('on', !!g.zoom);
    $('arty-btn').classList.toggle('empty', g.arty <= 0);
    $('arty-btn').classList.toggle('loading', g.arty <= 0 && an != null);
    $('vignette').classList.toggle('low', g.health <= 30 && !g.over);
    const gap = 6 + g.sustained * 8 + g.heat * 12;
    $('crosshair').style.setProperty('--g', gap.toFixed(1) + 'px');
    g.stations.forEach((st, i) => {
      const el = stEls[i], c = st.crew, state = st.state;
      const key = 'st' + i;
      const coming = !c.alive && g.runners.some((r) => r.alive && r.st === st);
      const label = state === 'overrun' ? 'OVERRUN' : !c.alive ? (coming ? 'relief coming' : state === 'player' ? 'no loader' : 'SILENT') : st.dry && state !== 'player' ? 'OUT OF AMMO' : `${c.rank} ${c.name}`;
      if (cache[key] !== label) { cache[key] = label; el.querySelector('.crew').textContent = label; }
      const tr = c.alive && c.trait ? TRAITS[c.trait] : '';
      if (cache[key + 't'] !== tr) { cache[key + 't'] = tr; el.querySelector('.trait').textContent = tr; }
      const stars = c.alive ? crewStars(c) : '';
      if (cache[key + 's'] !== stars) { cache[key + 's'] = stars; el.querySelector('small').textContent = stars; }
      const cls = 'st ' + state + (st.pressure > 1.2 && c.alive && state === 'manned' ? ' alert' : '');
      if (cache[key + 'c'] !== cls) { cache[key + 'c'] = cls; el.className = cls; }
      const hp = c.alive ? Math.round(100 * c.hp / c.maxHp) : 0;
      // Each gun's barrel heat: the one you are on shows your own gun's heat.
      const ht = Math.round(100 * (st.isPlayer ? g.heat : st.heat)), ov = st.isPlayer ? g.overheated : st.overheated;
      if (cache[key + 'x'] !== ht + (ov ? 'o' : '')) { cache[key + 'x'] = ht + (ov ? 'o' : ''); const hb = el.querySelector('.hb'); hb.classList.toggle('over', !!ov); hb.firstChild.style.width = ht + '%'; }
      if (cache[key + 'h'] !== hp) { cache[key + 'h'] = hp; const em = el.querySelector('em'); em.style.width = hp + '%'; em.style.background = hp > 50 ? PAL.good : hp > 25 ? PAL.mid : PAL.bad; }
    });
  },
  notify(text, kind) {
    const feed = $('feed');
    const d = document.createElement('div');
    d.className = kind; d.textContent = text;
    feed.appendChild(d);
    while (feed.children.length > 4) feed.firstChild.remove();
    setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 700); }, 4500);
  },
  /** A radio call: who, what. The set's lamp lights while it's talking. */
  radio(from, text, kind) {
    const box = $('radio'), log = box.querySelector('.log');
    const d = document.createElement('div');
    d.className = kind || '';
    const b = document.createElement('b'); b.textContent = from.toUpperCase();
    d.append(b, document.createTextNode(text));
    log.appendChild(d);
    while (log.children.length > 3) log.firstChild.remove();
    box.classList.add('on', 'tx');
    clearTimeout(this.radioTx); clearTimeout(this.radioOff);
    this.radioTx = setTimeout(() => box.classList.remove('tx'), 1300);
    this.radioOff = setTimeout(() => { box.classList.remove('on'); log.replaceChildren(); }, 9000);
    setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 700); }, 8000);
  },
  banner(text, dur) { const b = $('banner'); b.textContent = text; b.style.opacity = 1; this.bannerT = dur; },
  popup(text) { const p = $('popup'); p.textContent = text; p.classList.remove('show'); void p.offsetWidth; p.classList.add('show'); },
  // A hit is a small cross; a kill a bigger one in a ring, so the two differ by shape, not only colour.
  hitMarker(kill) { const h = $('hitmarker'); h.classList.toggle('kill', kill); h.textContent = kill ? '✖' : '✕'; h.style.opacity = 1; this.hitT = kill ? 0.3 : 0.2; },
  hurt(n, burn, bearing = null) {
    this.hurtT = Math.min(1, this.hurtT + n / (burn ? 60 : 25)); vibrate(burn ? 15 : 40);
    // A red arc round the crosshair on the side the hit came from.
    if (bearing != null) { const d = $('hurtdir'); d.style.transform = `rotate(${bearing.toFixed(3)}rad)`; d.style.opacity = Math.min(1, 0.55 + n / 25); this.dirT = 1.1; }
  },
  burn(v) { setStyle('burn', 'opacity', (Math.min(1, v * 1.4)).toFixed(2)); },
  tick(dt) {
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) $('banner').style.opacity = 0;
    if (this.hitT > 0 && (this.hitT -= dt) <= 0) $('hitmarker').style.opacity = 0;
    if (this.dirT > 0 && (this.dirT -= dt) <= 0) $('hurtdir').style.opacity = 0;
    this.hurtT = Math.max(0, this.hurtT - dt * 1.2);
    if (!$('vignette').classList.contains('low')) $('vignette').style.opacity = this.hurtT;
    else $('vignette').style.opacity = '';
  },
  dirt(k) {
    const d = $('dirt');
    d.classList.add('on'); d.style.opacity = Math.min(1, Math.max(+d.style.opacity || 0, k * 1.3)).toFixed(2);
    requestAnimationFrame(() => requestAnimationFrame(() => { d.classList.remove('on'); d.style.opacity = 0; }));
  },
  missionComplete(g) {
    if (g.arcadeOn) {
      const best = Math.max(g.score, getNumber(g.bestKey));
      setItem(g.bestKey, best);
      $('won-stats').innerHTML = `<b>${g.mission.title}</b> &middot; ${g.mission.place} &middot; arcade<br>Kills: <b>${g.kills}</b> &middot; Headshots: <b>${g.headshots}</b><br>` +
        `Other nests' kills: <b>${g.crewKills}</b><br>Score: <b>${g.score.toLocaleString()}</b><br>Arcade best: <b>${best.toLocaleString()}</b>`;
      $('next-btn').classList.add('hidden');
      endScreen(() => { $('won').classList.remove('hidden'); $('hud').classList.add('hidden'); releasePointer(); }, 2500);
      return;
    }
    const prog = completeMission(g.missionIdx, g.score);
    const nx = nextMission(g.missionIdx), last = nx < 0;
    const camp = CAMPAIGNS[g.mission.camp || 'main'];
    $('won-stats').innerHTML = `<b>${g.mission.title}</b> &middot; ${g.mission.place}<br>Kills: <b>${g.kills}</b> &middot; Headshots: <b>${g.headshots}</b><br>` +
      `Other nests' kills: <b>${g.crewKills}</b><br>Score: <b>${g.score.toLocaleString()}</b><br>` +
      (last ? (camp.epilogue ? `<p class="epilogue">${camp.epilogue}</p>` : 'The campaign is won. Every mission is open in endless mode too.') : `Unlocked: <b>${MISSIONS[nx].title}</b>`);
    $('next-btn').classList.toggle('hidden', last);
    void prog;
    endScreen(() => { $('won').classList.remove('hidden'); $('hud').classList.add('hidden'); releasePointer(); }, 2500);
  },
  gameOver(g, best) {
    $('final').innerHTML = (g.lossReason ? `<b>${g.lossReason}.</b><br>` : '') + (g.mode === 'campaign' ? `<b>${g.mission.title}</b>: held until <b>${g.waveLabel.toLowerCase()}</b><br>` : `You held until <b>wave ${g.wave}</b><br>`) + `Kills: <b>${g.kills}</b> &middot; Headshots: <b>${g.headshots}</b> &middot; ` +
      `Other nests' kills: <b>${g.crewKills}</b><br>Score: <b>${g.score.toLocaleString()}</b> &middot; Best: <b>${best.toLocaleString()}</b>`;
    $('hud').classList.add('hidden');   // the camera leaves the gun: a clear view of the end
    endScreen(() => { if (g.over && !g.won) { $('over').classList.remove('hidden'); releasePointer(); } }, 4200);
  },
};
function vibrate(ms) { if (settings.haptics === false) return; try { navigator.vibrate && navigator.vibrate(ms); } catch { /* not supported */ } }

const audio = new Audio();
audio.loadSamples(); // the recordings load while the menu is up, ready for the first battle
const game = new Game(renderer, audio, hud);
// Mini map: tap it to switch between small and large.
const minimap = new Minimap($('minimap'));
const hints = new Hints($('hint'), isTouch);
$('hints-btn').addEventListener('click', () => { hints.clear(); $('hints-btn').textContent = 'HINTS WILL SHOW AGAIN'; });
// On a short screen the big map opens in the middle and holds the battle still (style.css).
const mapHeld = () => running && $('minimap').classList.contains('mm-big') && innerHeight <= 500;
function setBigMap(on) {
  $('minimap').classList.toggle('mm-big', on);
  minimap.resize();
  if (mapHeld()) { game.firing = false; $('fire-btn').classList.remove('active'); audio.sleep(); } else if (running && !paused) audio.wake();
}
$('minimap').addEventListener('pointerdown', (e) => {
  e.stopPropagation(); e.preventDefault();
  setBigMap(!$('minimap').classList.contains('mm-big'));
});

let dofWanted = true, stillDrawn = false; // (the loop below)
// Auto quality: while a battle runs slower than ~70% of its frame rate for a few seconds, the
// picture steps down: no motion blur, then no depth of field, then 80% and 65% resolution.
// It never steps back up during the session (the device won't get faster).
const PERF_RES = [1, 1, 1, 0.8, 0.65];
let perfStep = 0, perfT = 0, perfN = 0, perfSum = 0;
function perfSample(ms) {
  if (!settings.autoQuality || perfStep >= PERF_RES.length - 1) return;
  perfSum += ms; perfN++; perfT += ms;
  if (perfT < 3000) return;
  const avg = perfSum / perfN;
  perfT = perfSum = perfN = 0;
  if (avg > playMs / 0.7) { perfStep++; applyOptions(); }
}
function resize() {
  stillDrawn = false;
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  game.resize(w, h);
  minimap.resize();
}
window.addEventListener('resize', resize);
// Android can take the GPU away from an app in the background (low memory). The battle pauses;
// when the context comes back three.js re-uploads everything as it's next drawn, and the
// post-processing targets are rebuilt at the screen's size.
let glLost = false;
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); glLost = true; pause(true); });
canvas.addEventListener('webglcontextrestored', () => { glLost = false; game.dof.w = game.dof.h = 0; resize(); });
resize();

// ---------------------------------------------------------------- state
let running = false, paused = false;
const settings = loadOptions();
// Choices that name something (a map, a weather) must still exist in this version.
if (!MAPS[settings.map]) settings.map = DEFAULTS.map;
if (settings.weather !== 'random' && !WEATHER_KINDS.includes(settings.weather)) settings.weather = 'random';
if (!['random', 'day', 'dawn', 'dusk', 'night'].includes(settings.tod)) settings.tod = 'random';
function bestText() {
  const b = getNumber('mg_best'), a = getNumber('mg_best_arcade');
  return [b ? `Best score: ${b.toLocaleString()}` : '', a ? `Arcade: ${a.toLocaleString()}` : ''].filter(Boolean).join(' · ');
}
$('best').textContent = bestText();

function aimBy(dxPx, dyPx, scale) {
  if (game.intro.active) return; // the gun waits for the fly-over to land
  const k = scale * settings.sens;
  game.aim(dxPx * k, dyPx * k * (settings.invert ? -1 : 1));
}

let lastMission = null; // index of the mission being played, null for endless / arcade
let lastArcade = false;
function battleOpts(arcade) {
  return { map: settings.map, weather: settings.weather, tod: settings.tod, fog: settings.fog, arcade };
}
/** Into a battle. `intro`: it was just picked (not a restart), so it opens with its history and
 *  the fly-over, if that's on in Options. */
function start(missionIdx = lastMission, arcade = lastArcade, intro = false) {
  clearTimeout(endTimer); clearTimeout(sleepT);
  audio.init();
  lastMission = missionIdx; lastArcade = arcade;
  applyOptions();
  if (missionIdx == null) game.setMode(null, battleOpts(lastArcade));
  else game.setMode(missionIdx, { arcade: lastArcade });
  game.reset();
  minimap.reset();
  hints.reset();
  running = true; paused = false;
  for (const id of ['menu', 'over', 'pause', 'campaign', 'battles', 'won', 'changelog', 'options', 'licenses', 'arcade']) $(id).classList.add('hidden');
  $('hud').classList.remove('hidden');
  // A history entry for the phone's back button to pop: it pauses instead of closing the game.
  if (!history.state || !history.state.inGame) history.pushState({ inGame: true }, '');
  if (!isTouch) canvas.requestPointerLock?.();
  enterFullscreen();
  if (intro && settings.intro !== false) {
    $('hud').classList.add('hidden');
    $('intro').querySelector('.skip').textContent = isTouch ? 'TAP TO SKIP' : 'CLICK OR PRESS A KEY TO SKIP';
    game.intro.start(introInfo());
  }
}
/** What the intro says: the campaign, the battle, its place and date, its history, your orders. */
function introInfo() {
  if (game.mode === 'campaign') {
    const m = game.mission, camp = CAMPAIGNS[m.camp || 'main'];
    return { kicker: camp.title + (lastArcade ? ' · ARCADE' : ''), title: m.title, place: m.place, history: HISTORY[m.id], orders: m.brief };
  }
  const sum = $('battle-sum').textContent.split(' · ').slice(1).join(' · ');
  return { kicker: lastArcade ? 'ARCADE' : 'ENDLESS BATTLE', title: MAPS[settings.map] ? MAPS[settings.map].name : '', place: sum,
    orders: 'Hold the line as long as you can. They will keep on coming.' };
}
/** The fly-over has landed at the gun: over to the battle. */
function introDone() {
  game.firing = false;
  if (!paused) $('hud').classList.remove('hidden');
}
function enterFullscreen() {
  if (!isTouch) return;
  const el = document.documentElement;
  if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(() => {});
  screen.orientation?.lock?.('landscape').catch(() => {});
}
function pause(p) {
  if (!running || game.over) return;
  if (p && mapHeld()) setBigMap(false);
  paused = p;
  game.firing = false;
  if (p) { game.weather.mute(); game.skyWar.silence(); game.farBattle.silence(); audio.sleep(); } else audio.wake();
  if (p) $('pause-what').textContent = (game.mode === 'campaign' ? `${game.mission.title} · ` : '') + game.waveLabel + ` · score ${game.score.toLocaleString()}`;
  $('pause').classList.toggle('hidden', !p);
  $('hud').classList.toggle('hidden', p || game.intro.active);
  $('intro').classList.toggle('paused', p);
  if (!p && !isTouch) canvas.requestPointerLock?.();
}
$('start-btn').addEventListener('click', () => start(null, false, true));
$('arcade-btn').addEventListener('click', () => showArcade());

// ---------------------------------------------------------------- arcade setup
/** Arcade: an open battlefield of your choosing, or any historical battle, all unlocked. */
function showArcade() {
  endCine();
  $('a-map').value = settings.map; $('a-weather').value = settings.weather; $('a-tod').value = settings.tod;
  $('a-level').value = settings.arcadeLevel || 'normal'; levelNote();
  for (const el of document.querySelectorAll('#arcade [data-arcade]')) el.checked = !!settings.arcade[el.dataset.arcade];
  const box = $('arc-list');
  if (!box.childElementCount) {
    for (const [id, C] of Object.entries(CAMPAIGNS)) {
      if (id === 'main') continue;
      const h = document.createElement('h4'); h.textContent = `${C.title} · ${C.place}`; box.appendChild(h);
      for (const { m, idx } of missionsOf(id)) {
        const b = document.createElement('button');
        b.innerHTML = `<b>${m.title}</b><small>${m.place} · ${m.waves.length} waves</small>`;
        b.addEventListener('click', () => start(idx, true, true));
        box.appendChild(b);
      }
    }
  }
  for (const id of ['menu', 'over', 'won']) $(id).classList.add('hidden');
  $('arcade').classList.remove('hidden');
}
for (const [id, key] of [['a-map', 'map'], ['a-weather', 'weather'], ['a-tod', 'tod']]) $(id).addEventListener('input', (e) => setOpt(key, e.target.value));
$('arcade-go').addEventListener('click', () => start(null, true, true));
function levelNote() {
  const L = ARCADE_LEVELS[settings.arcadeLevel] || ARCADE_LEVELS.normal;
  const best = getNumber('mg_best_arcade' + (settings.arcadeLevel && settings.arcadeLevel !== 'normal' ? '_' + settings.arcadeLevel : ''));
  $('a-level-note').textContent = L.note + (best ? ` · Best: ${best.toLocaleString()}` : '');
}
$('a-level').addEventListener('input', (e) => { setOpt('arcadeLevel', e.target.value); levelNote(); });
$('arcade-back').addEventListener('click', () => toMenu());

// ---------------------------------------------------------------- options page
const wxName = (k) => (k === 'clear' ? 'Clear' : WEATHER_NAMES[k][0] + WEATHER_NAMES[k].slice(1).toLowerCase());
for (const sel of ['o-map', 'a-map']) for (const [id, m] of Object.entries(MAPS)) $(sel).add(new Option(m.name, id));
for (const sel of ['o-weather', 'a-weather']) {
  $(sel).add(new Option('Changing', 'random'));
  for (const k of WEATHER_KINDS) $(sel).add(new Option(wxName(k), k));
}
const TOD_NAMES = { random: 'changing light', day: 'day', dawn: 'dawn', dusk: 'dusk', night: 'night' };

/** Push the options into the game, renderer and sound. */
function applyOptions() {
  game.opts.dogs = settings.dogs; game.opts.squad = settings.squad; game.opts.artyReload = +(settings.artyReload ?? 60); game.opts.airReload = +(settings.airReload ?? 120); game.opts.flareReload = +(settings.flareReload ?? 40);
  game.opts.arcade = { ...settings.arcade };
  game.opts.arcadeLevel = settings.arcadeLevel || 'normal';
  audio.setVolume(settings.volume);
  audio.setMix(settings.vfx ?? 1, settings.vvo ?? 1, settings.vamb ?? 1);
  // Comfort and access (Options).
  INSIGNIA.stars = settings.stars !== false; // new soldiers only
  game.opts.shake = settings.shake ? 1 : 0; game.opts.calm = !!settings.calm; game.opts.gore = settings.gore !== false;
  game.particles.noGore = settings.gore === false;
  document.body.classList.toggle('lefty', !!settings.lefty);
  document.body.classList.toggle('cb', !!settings.cb);
  PAL = settings.cb ? PALETTES.cb : PALETTES.std; minimap.cb = !!settings.cb;
  for (const k in cache) if (k.endsWith('h') || k === 'hpbackground') delete cache[k]; // repaint the bars
  const rs = document.documentElement.style;
  rs.setProperty('--btn-scale', String(settings.btnSize || 1));
  rs.setProperty('--btn-alpha', String(settings.btnAlpha ?? 1));
  rs.setProperty('--cap', String(settings.caption || 1));
  document.body.classList.toggle('nocap', settings.caption === 0); // radio captions off
  game.weather.sky.enabled.clouds = settings.clouds;
  game.weather.sky.enabled.glare = settings.glare;
  const saver = settings.batterySaver;
  dofWanted = settings.dof && settings.quality !== 'low' && !saver && perfStep < 2;
  game.dof.motionEnabled = settings.motionBlur && settings.quality !== 'low' && !saver && perfStep < 1;
  playMs = 1000 / (saver ? 30 : 60);
  game.dof.shimmerEnabled = settings.quality !== 'low';
  // Point lights drawn at once (src/lightpool.js): 4, or 2 on Low quality and in battery saver.
  game.lightBudget = settings.quality === 'low' || saver ? 2 : 4;
  // The other nests' flash lights cost a little on every surface: High quality only.
  for (const l of game.nestLights) l.visible = settings.quality !== 'low';
  // So do the extra blast and fire lights: on Low a single blast light is left.
  for (const l of game.booms.lights) l.visible = settings.quality !== 'low';
  game.houseFires.lights[1].l.visible = settings.quality !== 'low';
  $('minimap').classList.toggle('off', !settings.minimap);
  const pr = (settings.quality === 'low' ? Math.min(window.devicePixelRatio, 1) * 0.75
    : saver ? Math.min(window.devicePixelRatio, 1)
    : Math.min(window.devicePixelRatio, isTouch ? 1.25 : 2)) * PERF_RES[perfStep];
  if (renderer.getPixelRatio() !== pr) { renderer.setPixelRatio(pr); resize(); }
  $('sens').value = settings.sens; $('invert').checked = settings.invert; $('p-volume').value = settings.volume; showLevels();
  const m = MAPS[settings.map] ? MAPS[settings.map].name : '';
  $('battle-sum').textContent = `${m} · ${settings.weather === 'random' ? 'changing weather' : wxName(settings.weather).toLowerCase()} · ${TOD_NAMES[settings.tod]}${settings.fog !== 'auto' ? ` · fog: ${settings.fog === 'off' ? 'none' : settings.fog}` : ''}`;
}
function syncOptionsForm() {
  $('o-map').value = settings.map; $('o-weather').value = settings.weather; $('o-tod').value = settings.tod; $('o-fog').value = settings.fog;
  $('o-arty').value = String(settings.artyReload ?? 60); $('o-air').value = String(settings.airReload ?? 120); $('o-flare').value = String(settings.flareReload ?? 40); $('o-dogs').checked = settings.dogs; $('o-squad').checked = settings.squad; $('o-sens').value = settings.sens; $('o-invert').checked = settings.invert; $('o-volume').value = settings.volume;
  $('o-quality').value = settings.quality; $('o-clouds').checked = settings.clouds; $('o-glare').checked = settings.glare; $('o-dof').checked = settings.dof; $('o-mblur').checked = settings.motionBlur; $('o-minimap').checked = settings.minimap; $('o-saver').checked = settings.batterySaver; $('o-autoq').checked = settings.autoQuality;
  for (const el of document.querySelectorAll('[data-arcade]')) el.checked = !!settings.arcade[el.dataset.arcade];
  $('o-vfx').value = settings.vfx; $('o-vvo').value = settings.vvo; $('o-vamb').value = settings.vamb; $('o-haptics').checked = settings.haptics;
  $('o-lefty').checked = settings.lefty; $('o-btnsize').value = String(settings.btnSize); $('o-btnalpha').value = settings.btnAlpha;
  $('o-shake').checked = settings.shake; $('o-calm').checked = settings.calm; $('o-gore').checked = settings.gore; $('o-cb').checked = settings.cb; $('o-stars').checked = settings.stars; $('o-caption').value = String(settings.caption); $('o-intro').checked = settings.intro !== false;
  showLevels();
}
/** Show the chosen battlefield and conditions behind the menu. */
function previewBattle() {
  if (running) return;
  game.setMode(null, battleOpts(false));
  game.reset();
  const tod = settings.tod === 'random' ? 'day' : settings.tod, wx = settings.weather === 'random' ? (MAPS[settings.map].weather[0] || 'clear') : settings.weather;
  game.weather.set(wx, tod, true);
}
function setOpt(key, value) {
  settings[key] = value; saveOptions(settings); applyOptions();
  if (['map', 'weather', 'tod', 'fog'].includes(key)) previewBattle();
}
// On a touch screen a finger that lands on a slider while scrolling the options would drag it
// (the volumes went to nothing that way): a slider follows a sideways drag, and a swipe up or
// down scrolls the page and leaves it where it was.
function showLevels() { for (const r of document.querySelectorAll('input[type=range]')) if (r.nextElementSibling?.classList.contains('level')) r.nextElementSibling.textContent = Math.round(r.value * 100) + '%'; }
for (const r of document.querySelectorAll('input[type=range]')) {
  let was = null, x0 = 0, y0 = 0;
  // Its level beside it, so a slider turned down is plain to see (100% = as mixed).
  const out = document.createElement('span'); out.className = 'level'; r.after(out);
  r.addEventListener('input', () => { out.textContent = Math.round(r.value * 100) + '%'; });
  const undo = () => {
    if (was != null && r.value !== was) { r.value = was; r.dispatchEvent(new Event('input', { bubbles: true })); }
    was = null;
  };
  r.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { was = r.value; x0 = e.clientX; y0 = e.clientY; } });
  r.addEventListener('pointercancel', undo); // the page took the gesture to scroll
  r.addEventListener('pointerup', (e) => {
    const dx = Math.abs(e.clientX - x0), dy = Math.abs(e.clientY - y0);
    if (dy > 10 && dy > dx) undo(); else was = null;
  });
}
const bind = (id, key, prop = 'value', conv = (v) => v) => $(id).addEventListener(prop === 'checked' ? 'change' : 'input', (e) => setOpt(key, conv(e.target[prop])));
bind('o-map', 'map'); bind('o-weather', 'weather'); bind('o-tod', 'tod'); bind('o-fog', 'fog');
bind('o-dogs', 'dogs', 'checked'); bind('o-squad', 'squad', 'checked'); bind('o-invert', 'invert', 'checked'); bind('o-clouds', 'clouds', 'checked'); bind('o-glare', 'glare', 'checked'); bind('o-dof', 'dof', 'checked'); bind('o-mblur', 'motionBlur', 'checked'); bind('o-minimap', 'minimap', 'checked'); bind('o-saver', 'batterySaver', 'checked'); bind('o-autoq', 'autoQuality', 'checked');
bind('o-vfx', 'vfx', 'value', Number); bind('o-vvo', 'vvo', 'value', Number); bind('o-vamb', 'vamb', 'value', Number); bind('o-haptics', 'haptics', 'checked');
bind('o-lefty', 'lefty', 'checked'); bind('o-btnsize', 'btnSize', 'value', Number); bind('o-btnalpha', 'btnAlpha', 'value', Number);
bind('o-shake', 'shake', 'checked'); bind('o-intro', 'intro', 'checked'); bind('o-calm', 'calm', 'checked'); bind('o-gore', 'gore', 'checked'); bind('o-cb', 'cb', 'checked'); bind('o-stars', 'stars', 'checked'); bind('o-caption', 'caption', 'value', Number);
bind('o-arty', 'artyReload', 'value', Number); bind('o-air', 'airReload', 'value', Number); bind('o-flare', 'flareReload', 'value', Number); bind('o-sens', 'sens', 'value', Number); bind('o-volume', 'volume', 'value', Number); bind('o-quality', 'quality');
for (const el of document.querySelectorAll('[data-arcade]')) {
  el.addEventListener('change', () => {
    settings.arcade[el.dataset.arcade] = el.checked; saveOptions(settings); applyOptions();
    // The same rule is on both the Options page and the Arcade screen: keep them in step.
    for (const o of document.querySelectorAll(`[data-arcade="${el.dataset.arcade}"]`)) o.checked = el.checked;
  });
}
// A sample of the new level (heard even though the menus are otherwise silent).
$('o-volume').addEventListener('change', () => {
  audio.init();
  if (!running) { audio.fadeTo(1, 0.03); clearTimeout(volPreviewT); volPreviewT = setTimeout(() => { if (!running) { audio.fadeTo(0, 0.3); sleepSoon(600); } }, 2500); }
  audio.reload();
});
let volPreviewT = 0;
// The pause screen keeps its own sensitivity and invert controls.
$('sens').addEventListener('input', (e) => { settings.sens = +e.target.value; saveOptions(settings); });
$('invert').addEventListener('change', (e) => { settings.invert = e.target.checked; saveOptions(settings); });
$('p-volume').addEventListener('input', (e) => { settings.volume = +e.target.value; saveOptions(settings); applyOptions(); });
$('options-btn').addEventListener('click', () => {
  syncOptionsForm();
  $('menu').classList.add('hidden');
  $('options').classList.remove('hidden');
});
// From the pause screen the Options page goes back to it, the battle still paused.
let optsFromPause = false;
$('p-options-btn').addEventListener('click', () => {
  syncOptionsForm(); optsFromPause = true;
  $('pause').classList.add('hidden');
  $('options').classList.remove('hidden');
});
$('options-back').addEventListener('click', () => {
  if (optsFromPause && running) { optsFromPause = false; $('options').classList.add('hidden'); $('pause').classList.remove('hidden'); return; }
  optsFromPause = false; toMenu();
});
// The open-source notices (public/licenses.txt, written by scripts/licenses.mjs).
$('licenses-btn').addEventListener('click', async () => {
  $('options').classList.add('hidden'); $('licenses').classList.remove('hidden');
  const box = $('licenses-text');
  if (!box.textContent) box.textContent = await fetch('licenses.txt').then((r) => r.text()).catch(() => 'Could not load the licences.');
});
// Shown once, at the first launch (and listed in How to play).
if (!getItem('mg_warned')) $('warning').classList.remove('hidden');
$('warning-ok').addEventListener('click', () => { setItem('mg_warned', '1'); $('warning').classList.add('hidden'); });
$('licenses-back').addEventListener('click', () => { $('licenses').classList.add('hidden'); $('options').classList.remove('hidden'); });
$('help-btn').addEventListener('click', () => $('help').classList.toggle('hidden'));
applyOptions();
previewBattle();

let shownCamp = 'main';
function showMissions(camp = shownCamp) {
  endCine();
  shownCamp = camp;
  const prog = loadProgress(), C = CAMPAIGNS[camp];
  $('campaign-title').textContent = C.title;
  $('campaign-intro').textContent = C.intro ? `${C.place}. ${C.intro}` : '';
  $('campaign-intro').classList.toggle('hidden', !C.intro);
  const box = $('missions');
  box.innerHTML = '';
  missionsOf(camp).forEach(({ m, idx }, i) => {
    const b = document.createElement('button');
    const locked = !isOpen(prog, idx), best = prog.best[m.id];
    b.className = 'mission' + (locked ? ' locked' : '') + (prog.won.has(m.id) ? ' done' : '');
    b.innerHTML = `<b>${i + 1}. ${m.title}</b><small>${m.place}</small><p>${locked ? 'Complete the previous mission to unlock.' : m.brief + (m.objective && OBJECTIVES[m.objective] ? `<br><i>${OBJECTIVES[m.objective].brief}</i>` : '')}</p>` +
      `<span class="meta">${m.waves.length} waves${best ? ` &middot; best ${best.toLocaleString()}` : ''}</span>`;
    if (!locked) b.addEventListener('click', () => start(idx, false, true));
    box.appendChild(b);
  });
  for (const id of ['menu', 'over', 'won', 'battles']) $(id).classList.add('hidden');
  $('campaign').classList.remove('hidden');
}
/** The historical campaigns, in the order they were fought, with progress through each. */
function showBattles() {
  endCine();
  const prog = loadProgress(), box = $('battle-list');
  box.innerHTML = '';
  for (const [id, C] of Object.entries(CAMPAIGNS)) {
    if (id === 'main') continue;
    const list = missionsOf(id), done = list.filter(({ m }) => prog.won.has(m.id)).length;
    const b = document.createElement('button');
    b.className = 'mission' + (done === list.length ? ' done' : '');
    b.innerHTML = `<b>${C.title}</b><small>${C.place}</small><span class="meta">${list.length} missions${done ? ` &middot; ${done} won` : ''}</span>`;
    b.addEventListener('click', () => showMissions(id));
    box.appendChild(b);
  }
  for (const s of ['menu', 'over', 'won', 'campaign']) $(s).classList.add('hidden');
  $('battles').classList.remove('hidden');
}
/** Going to a menu (the home page, arcade, campaign or battle lists): the last look at the battle
 *  (and its letterbox bars, which would cover the bottom of the menu) ends there, and whatever is
 *  left of the battle's sound fades to silence. The next battle brings it back up. */
function endCine() { clearTimeout(endTimer); if (game.deathCam.active) game.deathCam.stop(); audio.fadeTo(0, 0.8); sleepSoon(1200); }
/** The audio stops once the fade is over, if nothing has brought it back by then. */
let sleepT = 0;
function sleepSoon(ms) { clearTimeout(sleepT); sleepT = setTimeout(() => { if (!running || game.over) audio.sleep(); }, ms); }
function releasePointer() { if (document.pointerLockElement) document.exitPointerLock?.(); }
function toMenu() {
  endCine(); hints.hide();
  running = false; paused = false; releasePointer();
  for (const id of ['pause', 'over', 'won', 'campaign', 'battles', 'hud', 'changelog', 'options', 'licenses', 'arcade']) $(id).classList.add('hidden');
  $('menu').classList.remove('hidden');
  game.weather.mute(); game.skyWar.silence(); game.farBattle.silence();
  $('best').textContent = bestText();
}
$('campaign-btn').addEventListener('click', () => showMissions('main'));
$('hist-btn').addEventListener('click', showBattles);
$('battles-back').addEventListener('click', toMenu);
$('campaign-back').addEventListener('click', () => (shownCamp === 'main' ? toMenu() : showBattles()));
$('next-btn').addEventListener('click', () => start(nextMission(lastMission), false, true));
$('won-menu-btn').addEventListener('click', () => (lastArcade ? showArcade() : showMissions(MISSIONS[lastMission].camp || 'main')));
$('over-menu-btn').addEventListener('click', () => (lastArcade ? showArcade() : lastMission == null ? toMenu() : showMissions(MISSIONS[lastMission].camp || 'main')));

// ---------------------------------------------------------------- updates
const upd = { rel: null, busy: false, downloaded: false };
let myBuild = 0;
const verText = (v, b) => (v ? `v${v}` : '') + (b ? `${v ? ' · ' : ''}build ${b}` : '');

// ---------------------------------------------------------------- version + changelog
function escapeHtml(t) { return t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function renderChangelog(md) {
  let html = '', open = false;
  for (const line of md.split('\n')) {
    const h = /^## (.+)/.exec(line), li = /^- (.+)/.exec(line);
    if (h) {
      if (open) { html += '</ul>'; open = false; }
      const cur = h[1].split(' ')[0] === appVersion;
      html += `<h3${cur ? ' class="current"' : ''}>${escapeHtml(h[1])}</h3>`;
    } else if (li && html) {
      if (!open) { html += '<ul>'; open = true; }
      html += `<li>${escapeHtml(li[1])}</li>`;
    }
  }
  return html + (open ? '</ul>' : '');
}
function showVersion() { $('version').textContent = verText(appVersion, myBuild); }
$('version').addEventListener('click', () => {
  $('changelog-ver').textContent = `Installed: ${verText(appVersion, myBuild)}`;
  $('changelog-list').innerHTML = renderChangelog(changelogText);
  $('menu').classList.add('hidden');
  $('changelog').classList.remove('hidden');
});
$('changelog-back').addEventListener('click', toMenu);
showVersion();

function updMsg(text, isNew = false) { $('update-msg').textContent = text; $('update-msg').classList.toggle('new', isNew); }
async function checkUpdates(manual) {
  if (upd.busy) return;
  const mine = myBuild = await currentBuild();
  showVersion();
  updMsg(manual ? 'Checking…' : '');
  try {
    const rel = await latestRelease();
    if (rel && rel.build > mine && (rel.url || !canSelfUpdate)) {
      upd.rel = rel;
      updMsg(`New version: ${verText(rel.version, rel.build)}`, true);
      $('update-btn').textContent = canSelfUpdate ? 'DOWNLOAD & INSTALL' : 'GET IT';
      $('update-btn').classList.remove('hidden');
      // An update only installs over this copy if both are signed with the same key.
      const signer = canSelfUpdate ? await installedSigner() : '';
      if (signer && rel.signer && signer !== rel.signer) {
        upd.keyChanged = true;
        updMsg(`New version: ${verText(rel.version, rel.build)}. It is signed with a new key, so it cannot install over this copy: download it, uninstall this game, then open the APK`, true);
        $('update-btn').textContent = 'DOWNLOAD IN BROWSER';
      }
    } else updMsg(manual ? 'Up to date' : '');
  } catch (err) {
    updMsg(manual ? 'Could not reach the update server' : '');
  }
}
$('update-check').addEventListener('click', () => checkUpdates(true));
$('update-btn').addEventListener('click', async () => {
  if (!upd.rel || upd.busy) return;
  if (upd.keyChanged) { window.open(upd.rel.url || upd.rel.page, '_blank'); return; }
  upd.busy = true;
  try {
    let r;
    if (upd.downloaded) r = await installDownloaded();
    else {
      $('update-bar').classList.remove('hidden');
      updMsg(`Downloading build ${upd.rel.build}…`, true);
      r = await downloadAndInstall(upd.rel, (f) => { $('update-bar').firstElementChild.style.width = `${Math.round(f * 100)}%`; });
      if (canSelfUpdate) upd.downloaded = true;
    }
    $('update-bar').classList.add('hidden');
    if (r === 'permission') { updMsg('Allow "Install unknown apps" for Machine Gunner, then tap INSTALL', true); $('update-btn').textContent = 'INSTALL'; }
    else if (r === 'installing') {
      updMsg('Confirm the install in the dialog: the game restarts updated', true);
      $('update-btn').textContent = 'INSTALL';
    }
  } catch (err) {
    $('update-bar').classList.add('hidden');
    updMsg('Download failed: tap to try again', true);
  }
  upd.busy = false;
});
// The Google Play build has no updater: Play keeps it up to date.
if (updatesOffered) checkUpdates(false); else { $('update').remove(); currentBuild().then((b) => { myBuild = b; showVersion(); }); }
$('retry-btn').addEventListener('click', () => start());
$('resume-btn').addEventListener('click', () => pause(false));
$('pause-btn').addEventListener('click', () => pause(true));
// In a campaign or historical mission, RESTART and QUIT throw the battle away: the first tap
// asks, a second within 3 s does it.
function confirmTap(id, label, fn) {
  const b = $(id); let armed = 0;
  b.addEventListener('click', () => {
    if (game.mode === 'campaign' && !b.classList.contains('armed')) {
      b.classList.add('armed'); b.textContent = 'TAP AGAIN: ' + label.replace(/^‹ /, '');
      clearTimeout(armed); armed = setTimeout(() => { b.classList.remove('armed'); b.textContent = label; }, 3000);
      return;
    }
    clearTimeout(armed); b.classList.remove('armed'); b.textContent = label; fn();
  });
}
confirmTap('quit-btn', '‹ QUIT TO MENU', () => { game.reset(); game.weather.update(0); toMenu(); });
confirmTap('restart-btn', 'RESTART', () => start());
// The phone's back button (and the browser's): pause a battle, resume a paused one, leave the end
// screen, and step back out of the other screens the way their own BACK buttons do; on the main
// menu it leaves the app. Returns false when there is nowhere further back to go.
function goBack() {
  if (!$('warning').classList.contains('hidden')) { $('warning-ok').click(); return true; }
  if (mapHeld()) { setBigMap(false); return true; }
  // Options (and its licences page) opened from the pause screen step back to it first.
  for (const id of ['licenses', 'options']) if (running && !$(id).classList.contains('hidden')) { $(id + '-back').click(); return true; }
  if (running && !game.over) { pause(!paused); return true; }
  // The end-of-battle screen: back to the list the battle was picked from, as its MENU button does.
  if (running) { const b = !$('won').classList.contains('hidden') ? 'won-menu-btn' : !$('over').classList.contains('hidden') ? 'over-menu-btn' : null; if (b) $(b).click(); else toMenu(); return true; }
  for (const id of ['licenses', 'options', 'changelog', 'arcade', 'battles', 'campaign']) {
    if (!$(id).classList.contains('hidden')) { $(id + '-back').click(); return true; }
  }
  if (!$('help').classList.contains('hidden')) { $('help').classList.add('hidden'); return true; }
  return false;
}
if (Capacitor.isNativePlatform()) {
  // In the app the WebView never sees history changes: Android's back key comes through the App
  // plugin (registering the listener stops the default of closing the activity).
  CapApp.addListener('backButton', () => { if (!goBack()) CapApp.exitApp(); });
} else {
  // One entry from the start, so back from a menu screen comes here rather than leaving the page.
  if (!history.state || !history.state.inGame) history.pushState({ inGame: true }, '');
  window.addEventListener('popstate', () => {
    // Browser back: one history entry is kept while inside the game, so back never leaves it
    // mid-battle; from the main menu it goes back out of the page as usual.
    if (goBack()) history.pushState({ inGame: true }, '');
  });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(true); audio.sleep(); } });

// ---------------------------------------------------------------- touch input
// Any finger not on a button aims. The FIRE finger also aims as it drags.
const TOUCH_SCALE = 0.0042;
const touches = new Map();
function onTouchStart(e) {
  if (!running || paused) return;
  let used = false;
  for (const t of e.changedTouches) {
    const el = document.elementFromPoint(t.clientX, t.clientY);
    const btn = el && el.closest('button');
    if (btn && btn.id !== 'fire-btn') continue;
    const isFire = btn && btn.id === 'fire-btn';
    touches.set(t.identifier, { x: t.clientX, y: t.clientY, fire: isFire });
    used = true;
    if (isFire) { game.firing = true; $('fire-btn').classList.add('active'); vibrate(15); }
  }
  // Only when a finger aims or fires: cancelling a tap on another button (II, say) would
  // swallow its click.
  if (used) e.preventDefault();
}
function onTouchMove(e) {
  if (!running || paused) return;
  for (const t of e.changedTouches) {
    const s = touches.get(t.identifier);
    if (!s) continue;
    aimBy(t.clientX - s.x, t.clientY - s.y, TOUCH_SCALE * (s.fire ? 0.8 : 1));
    s.x = t.clientX; s.y = t.clientY;
  }
  e.preventDefault();
}
function onTouchEnd(e) {
  for (const t of e.changedTouches) {
    const s = touches.get(t.identifier);
    if (s && s.fire) { game.firing = false; $('fire-btn').classList.remove('active'); }
    touches.delete(t.identifier);
  }
}
const hudEl = $('hud');
for (const el of [hudEl, canvas]) {
  el.addEventListener('touchstart', onTouchStart, { passive: false });
  el.addEventListener('touchmove', onTouchMove, { passive: false });
  el.addEventListener('touchend', onTouchEnd);
  el.addEventListener('touchcancel', onTouchEnd);
}
const tapBtn = (id, fn) => {
  const el = typeof id === 'string' ? $(id) : id;
  el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); fn(); }, { passive: false });
  el.addEventListener('click', fn);
};
tapBtn('reload-btn', () => game.reload());
tapBtn('arty-btn', () => game.callArtillery());
tapBtn('air-btn', () => game.callAir());
tapBtn('zoom-btn', () => game.toggleZoom());
tapBtn('flare-btn', () => game.fireFlare());
for (const el of stEls) tapBtn(el, () => game.switchStation(+el.dataset.i));

// ---------------------------------------------------------------- mouse/keyboard input
// During the intro any tap, click or key (but pause) cuts it short, and does nothing else.
window.addEventListener('pointerdown', () => {
  if (!running || paused || !game.intro.active) return;
  game.intro.skip();
  if (!isTouch && document.pointerLockElement !== canvas) canvas.requestPointerLock?.();
}, true);
window.addEventListener('keydown', (e) => {
  if (!running || paused || !game.intro.active || e.code === 'KeyP' || e.code === 'Escape') return;
  game.intro.skip(); e.stopImmediatePropagation();
}, true);
canvas.addEventListener('mousedown', (e) => {
  if (!running || paused || isTouch) return;
  if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
  if (e.button === 0) game.firing = true;
  if (e.button === 2) game.toggleZoom(true);
});
window.addEventListener('mouseup', (e) => { if (isTouch) return; if (e.button === 0) game.firing = false; if (e.button === 2) game.toggleZoom(false); });
window.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('mousemove', (e) => {
  if (!running || paused || document.pointerLockElement !== canvas) return;
  aimBy(e.movementX, e.movementY, 0.0022);
});
document.addEventListener('pointerlockchange', () => {
  if (!isTouch && running && !game.over && document.pointerLockElement !== canvas) pause(true);
});
window.addEventListener('keydown', (e) => {
  if (!running) return;
  if (e.code === 'KeyR') game.reload();
  if (e.code === 'KeyF') game.callArtillery();
  if (e.code === 'KeyC') game.callAir();
  if (e.code === 'KeyG') game.fireFlare();
  if (e.code === 'Space') game.firing = true;
  if (e.code === 'KeyP' || (e.code === 'Escape' && document.pointerLockElement !== canvas)) pause(!paused);
  if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') game.switchStation(+e.code.slice(5) - 1);
  if (e.code === 'KeyQ') game.cycleStation(-1);
  if (e.code === 'KeyE') game.cycleStation(1);
});
window.addEventListener('keyup', (e) => { if (e.code === 'Space') game.firing = false; });
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && running) { $('minimap').classList.toggle('mm-big'); minimap.resize(); }
});

/** A button's reload timer: `left` seconds to go of `period` (null: none running). */
function reloadTimer(id, left, period) {
  const btn = $(id + '-btn');
  const on = left != null && period > 0;
  const t = on ? Math.ceil(left) : 0;
  setText(id + '-t', on ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : '');
  btn.classList.toggle('timing', on);
  const p = on ? (1 - left / period).toFixed(3) : '0';
  if (cache[id + '-p'] !== p) { cache[id + '-p'] = p; btn.style.setProperty('--p', p); }
}

// ---------------------------------------------------------------- loop
// Battery: battles draw at most 60 frames a second (a 90 or 120 Hz screen would otherwise draw 2x
// as many for nothing), the menus 30 and without the depth-of-field pass, and a screen where nothing
// moves (paused, or the end-of-battle screen once the last look is over) is drawn once and left.
// The screen stays on in a battle only (Android; the menus and pause let it sleep as usual).
const ScreenNative = Capacitor.isNativePlatform() ? registerPlugin('Screen') : null;
let screenOn = null;
function keepScreenOn(on) { if (on === screenOn) return; screenOn = on; ScreenNative?.keepOn({ on }).catch(() => {}); }
const MENU_MS = 1000 / 30;
let playMs = 1000 / 60;
let last = performance.now(), lastDraw = 0;
let menuT = 0;
const shown = (id) => !$(id).classList.contains('hidden');
function frame(now) {
  requestAnimationFrame(frame);
  if (glLost) return;
  const still = running && (paused || (game.over && !game.deathCam.active && (shown('over') || shown('won'))));
  if (still) { if (!stillDrawn) { game.render(); stillDrawn = true; keepScreenOn(false); } last = now; return; }
  stillDrawn = false;
  const gap = running ? playMs : MENU_MS;
  if (now - lastDraw < gap - 3) return;
  lastDraw = Math.max(lastDraw + gap, now - gap);
  game.dof.enabled = dofWanted && running;
  keepScreenOn(running && !game.over);
  const dt = Math.min(0.05, (now - last) / 1000);
  if (running && !paused && !game.over && now - last < 500) perfSample(now - last);
  last = now;
  if (running && !paused && game.intro.active) {
    game.intro.update(dt); // the fly-over: the battlefield lives, the battle waits
    game.idle(dt);
    if (!game.intro.active) introDone();
  } else if (running && !paused && mapHeld()) {
    minimap.update(game, dt); // the battle holds while the big map is open
  } else if (running && !paused) {
    game.update(dt);
    hud.tick(dt);
    hints.update(game, dt);
    if (settings.minimap) minimap.update(game, dt);
  } else if (!running) {
    // Slow pan behind the menu.
    menuT += dt;
    game.yaw = Math.sin(menuT * 0.15) * 0.6;
    game.pitch = -0.05;
    game.yawObj.rotation.y = game.station.facing + game.yaw;
    game.pitchObj.rotation.x = game.pitch;
    game.env.update(menuT);
    game.time += dt;
    game.weather.update(dt, true);
  }
  // The last look at the battle: letterbox and the cut between shots.
  const dc = game.deathCam;
  if (dc.active !== cineOn) { cineOn = dc.active; $('cine').classList.toggle('hidden', !cineOn); requestAnimationFrame(() => $('cine').classList.toggle('on', cineOn)); }
  if (cineOn) $('cine').lastChild.style.opacity = dc.fade.toFixed(3);
  game.render();
}
let cineOn = false;
requestAnimationFrame(frame);

// Exposed for automated smoke tests: dev server, or a build made with VITE_DEBUG=1. Not in releases.
if (import.meta.env.DEV || import.meta.env.VITE_DEBUG) window.__game = game;
// The page is ready: the loading cover goes (after the first frame, so the menu is behind it).
requestAnimationFrame(() => requestAnimationFrame(() => $('loading')?.remove()));
import { heightAt } from './terrain.js';
window.__heightAt = heightAt;
