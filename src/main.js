import * as THREE from 'three';
import { Game } from './game.js';
import { Audio } from './audio.js';
import { crewStars } from './stations.js';
import { MISSIONS, loadProgress, completeMission } from './campaign.js';
import { MAPS } from './terrain.js';
import { WEATHER_KINDS, WEATHER_NAMES } from './weather.js';
import { currentBuild, latestRelease, downloadAndInstall, installDownloaded, canSelfUpdate, appVersion, installedSigner } from './updater.js';
import changelogText from '../CHANGELOG.md?raw';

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
const hud = {
  bannerT: 0, hitT: 0, hurtT: 0,
  update(g) {
    setStyle('hp', 'width', Math.min(100, g.health) + '%');
    setStyle('hp', 'background', g.health > 50 ? '#9fc16a' : g.health > 25 ? '#e0b34a' : '#e0503a');
    const cond = g.inBreak ? '' : g.weather.label();
    setText('wave', cond ? `${g.waveLabel} · ${cond}` : g.waveLabel);
    setStyle('cover', 'width', Math.round(g.station.cover * 100) + '%');
    const night = g.weather.cur.night > 0.5;
    if (cache.night !== night) { cache.night = night; $('flare-btn').classList.toggle('hidden', !night); }
    setText('flare-n', String(g.weather.flareStock));
    $('flare-btn').classList.toggle('empty', g.weather.flareStock <= 0);
    setText('kills', `KILLS ${g.kills}`);
    setText('score', g.score.toLocaleString());
    setText('ammo-n', g.reloading > 0 ? '...' : String(g.ammo));
    $('ammo').classList.toggle('low', g.ammo < 40);
    setStyle('heat', 'width', (g.heat * 100).toFixed(0) + '%');
    $('heat').parentElement.classList.toggle('over', g.overheated);
    setText('heat-label', g.reloading > 0 ? 'CHANGING BELT' : g.overheated ? 'OVERHEATED!' : 'BARREL HEAT');
    setText('arty-n', String(g.arty));
    $('zoom-btn').classList.toggle('on', !!g.zoom);
    $('arty-btn').classList.toggle('empty', g.arty <= 0);
    $('vignette').classList.toggle('low', g.health <= 30 && !g.over);
    const gap = 6 + g.sustained * 8 + g.heat * 12;
    $('crosshair').style.setProperty('--g', gap.toFixed(1) + 'px');
    g.stations.forEach((st, i) => {
      const el = stEls[i], c = st.crew, state = st.state;
      const key = 'st' + i;
      const label = state === 'overrun' ? 'OVERRUN' : !c.alive ? (state === 'player' ? 'no loader' : 'SILENT') : `${c.rank} ${c.name}`;
      if (cache[key] !== label) { cache[key] = label; el.querySelector('.crew').textContent = label; }
      const stars = c.alive ? crewStars(c) : '';
      if (cache[key + 's'] !== stars) { cache[key + 's'] = stars; el.querySelector('small').textContent = stars; }
      const cls = 'st ' + state + (st.pressure > 1.2 && c.alive && state === 'manned' ? ' alert' : '');
      if (cache[key + 'c'] !== cls) { cache[key + 'c'] = cls; el.className = cls; }
      const hp = c.alive ? Math.round(100 * c.hp / c.maxHp) : 0;
      if (cache[key + 'h'] !== hp) { cache[key + 'h'] = hp; const em = el.querySelector('em'); em.style.width = hp + '%'; em.style.background = hp > 50 ? '#9fc16a' : hp > 25 ? '#e0b34a' : '#e0503a'; }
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
  banner(text, dur) { const b = $('banner'); b.textContent = text; b.style.opacity = 1; this.bannerT = dur; },
  popup(text) { const p = $('popup'); p.textContent = text; p.classList.remove('show'); void p.offsetWidth; p.classList.add('show'); },
  hitMarker(kill) { const h = $('hitmarker'); h.classList.toggle('kill', kill); h.style.opacity = 1; this.hitT = 0.12; },
  hurt(n, burn) { this.hurtT = Math.min(1, this.hurtT + n / (burn ? 60 : 25)); vibrate(burn ? 15 : 40); },
  burn(v) { setStyle('burn', 'opacity', (Math.min(1, v * 1.4)).toFixed(2)); },
  tick(dt) {
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) $('banner').style.opacity = 0;
    if (this.hitT > 0 && (this.hitT -= dt) <= 0) $('hitmarker').style.opacity = 0;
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
    const prog = completeMission(g.missionIdx, g.score);
    const last = g.missionIdx >= MISSIONS.length - 1;
    $('won-stats').innerHTML = `<b>${g.mission.title}</b> &middot; ${g.mission.place}<br>Kills: <b>${g.kills}</b> &middot; Headshots: <b>${g.headshots}</b><br>` +
      `Other nests' kills: <b>${g.crewKills}</b><br>Score: <b>${g.score.toLocaleString()}</b><br>` +
      (last ? 'The campaign is won. Every mission is open in endless mode too.' : `Unlocked: <b>${MISSIONS[g.missionIdx + 1].title}</b>`);
    $('next-btn').classList.toggle('hidden', last);
    void prog;
    setTimeout(() => { $('won').classList.remove('hidden'); $('hud').classList.add('hidden'); releasePointer(); }, 2500);
  },
  gameOver(g, best) {
    $('final').innerHTML = (g.mode === 'campaign' ? `<b>${g.mission.title}</b>: held until <b>${g.waveLabel.toLowerCase()}</b><br>` : `You held until <b>wave ${g.wave}</b><br>`) + `Kills: <b>${g.kills}</b> &middot; Headshots: <b>${g.headshots}</b><br>` +
      `Other nests' kills: <b>${g.crewKills}</b><br>Score: <b>${g.score.toLocaleString()}</b><br>Best: <b>${best.toLocaleString()}</b>`;
    setTimeout(() => { $('over').classList.remove('hidden'); $('hud').classList.add('hidden'); releasePointer(); }, 1800);
  },
};
function vibrate(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch { /* not supported */ } }

const audio = new Audio();
const game = new Game(renderer, audio, hud);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  game.resize(w, h);
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- state
let running = false, paused = false;
const settings = { sens: +(localStorage.getItem('mg_sens') || 1), invert: localStorage.getItem('mg_inv') === '1' };
$('sens').value = settings.sens;
$('invert').checked = settings.invert;
$('sens').addEventListener('input', (e) => { settings.sens = +e.target.value; localStorage.setItem('mg_sens', settings.sens); });
$('invert').addEventListener('change', (e) => { settings.invert = e.target.checked; localStorage.setItem('mg_inv', settings.invert ? '1' : '0'); });
$('best').textContent = localStorage.getItem('mg_best') ? `Best score: ${(+localStorage.getItem('mg_best')).toLocaleString()}` : '';

function aimBy(dxPx, dyPx, scale) {
  const k = scale * settings.sens;
  game.aim(dxPx * k, dyPx * k * (settings.invert ? -1 : 1));
}

let lastMission = null; // index of the mission being played, null for endless
function start(missionIdx = lastMission) {
  audio.init();
  lastMission = missionIdx;
  if (missionIdx == null) game.setMode(null, { map: $('map-sel').value, weather: $('wx-sel').value, night: $('night-chk').checked });
  else game.setMode(missionIdx);
  game.reset();
  running = true; paused = false;
  for (const id of ['menu', 'over', 'pause', 'campaign', 'won', 'changelog']) $(id).classList.add('hidden');
  $('hud').classList.remove('hidden');
  if (!isTouch) canvas.requestPointerLock?.();
  enterFullscreen();
}
function enterFullscreen() {
  if (!isTouch) return;
  const el = document.documentElement;
  if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(() => {});
  screen.orientation?.lock?.('landscape').catch(() => {});
}
function pause(p) {
  if (!running || game.over) return;
  paused = p;
  game.firing = false;
  if (p) game.weather.mute();
  $('pause').classList.toggle('hidden', !p);
  $('hud').classList.toggle('hidden', p);
  if (!p && !isTouch) canvas.requestPointerLock?.();
}
$('start-btn').addEventListener('click', () => start(null));

// ---------------------------------------------------------------- campaign & endless options
for (const [id, m] of Object.entries(MAPS)) $('map-sel').add(new Option(m.name, id));
$('wx-sel').add(new Option('Changing', 'random'));
for (const k of WEATHER_KINDS) $('wx-sel').add(new Option(k === 'clear' ? 'Clear' : WEATHER_NAMES[k][0] + WEATHER_NAMES[k].slice(1).toLowerCase(), k));
$('map-sel').value = localStorage.getItem('mg_map') || 'fields';
$('wx-sel').value = localStorage.getItem('mg_wx') || 'random';
$('night-chk').checked = localStorage.getItem('mg_night') === '1';
$('map-sel').addEventListener('change', (e) => {
  localStorage.setItem('mg_map', e.target.value);
  if (!running) { game.setMode(null, { map: e.target.value }); game.reset(); } // the title screen shows the chosen ground
});
$('wx-sel').addEventListener('change', (e) => localStorage.setItem('mg_wx', e.target.value));
$('night-chk').addEventListener('change', (e) => localStorage.setItem('mg_night', e.target.checked ? '1' : '0'));
$('help-btn').addEventListener('click', () => $('help').classList.toggle('hidden'));

function showMissions() {
  const prog = loadProgress();
  const box = $('missions');
  box.innerHTML = '';
  MISSIONS.forEach((m, i) => {
    const b = document.createElement('button');
    const locked = i >= prog.unlocked, best = prog.best[m.id];
    b.className = 'mission' + (locked ? ' locked' : '') + (best ? ' done' : '');
    b.innerHTML = `<b>${i + 1}. ${m.title}</b><small>${m.place}</small><p>${locked ? 'Complete the previous mission to unlock.' : m.brief}</p>` +
      `<span class="meta">${m.waves.length} waves${best ? ` &middot; best ${best.toLocaleString()}` : ''}</span>`;
    if (!locked) b.addEventListener('click', () => start(i));
    box.appendChild(b);
  });
  for (const id of ['menu', 'over', 'won']) $(id).classList.add('hidden');
  $('campaign').classList.remove('hidden');
}
function releasePointer() { if (document.pointerLockElement) document.exitPointerLock?.(); }
function toMenu() {
  running = false; paused = false; releasePointer();
  for (const id of ['pause', 'over', 'won', 'campaign', 'hud', 'changelog']) $(id).classList.add('hidden');
  $('menu').classList.remove('hidden');
  game.weather.mute();
  $('best').textContent = localStorage.getItem('mg_best') ? `Best score: ${(+localStorage.getItem('mg_best')).toLocaleString()}` : '';
}
$('campaign-btn').addEventListener('click', showMissions);
$('campaign-back').addEventListener('click', toMenu);
$('next-btn').addEventListener('click', () => start(lastMission + 1));
$('won-menu-btn').addEventListener('click', showMissions);
$('over-menu-btn').addEventListener('click', () => (lastMission == null ? toMenu() : showMissions()));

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
checkUpdates(false);
$('retry-btn').addEventListener('click', () => start());
$('resume-btn').addEventListener('click', () => pause(false));
$('pause-btn').addEventListener('click', () => pause(true));
$('quit-btn').addEventListener('click', () => { game.reset(); game.weather.update(0); toMenu(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

// ---------------------------------------------------------------- touch input
// Any finger not on a button aims. The FIRE finger also aims as it drags.
const TOUCH_SCALE = 0.0042;
const touches = new Map();
function onTouchStart(e) {
  if (!running || paused) return;
  for (const t of e.changedTouches) {
    const el = document.elementFromPoint(t.clientX, t.clientY);
    const btn = el && el.closest('button');
    if (btn && btn.id !== 'fire-btn') continue;
    const isFire = btn && btn.id === 'fire-btn';
    touches.set(t.identifier, { x: t.clientX, y: t.clientY, fire: isFire });
    if (isFire) { game.firing = true; $('fire-btn').classList.add('active'); vibrate(15); }
  }
  e.preventDefault();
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
tapBtn('zoom-btn', () => game.toggleZoom());
tapBtn('flare-btn', () => game.fireFlare());
for (const el of stEls) tapBtn(el, () => game.switchStation(+el.dataset.i));

// ---------------------------------------------------------------- mouse/keyboard input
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
  if (e.code === 'KeyG') game.fireFlare();
  if (e.code === 'Space') game.firing = true;
  if (e.code === 'KeyP') pause(!paused);
  if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') game.switchStation(+e.code.slice(5) - 1);
  if (e.code === 'KeyQ') game.cycleStation(-1);
  if (e.code === 'KeyE') game.cycleStation(1);
});
window.addEventListener('keyup', (e) => { if (e.code === 'Space') game.firing = false; });

// ---------------------------------------------------------------- loop
let last = performance.now();
let menuT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (running && !paused) {
    game.update(dt);
    hud.tick(dt);
  } else if (!running) {
    // Slow pan behind the menu.
    menuT += dt;
    game.yaw = Math.sin(menuT * 0.15) * 0.6;
    game.pitch = -0.05;
    game.yawObj.rotation.y = game.station.facing + game.yaw;
    game.pitchObj.rotation.x = game.pitch;
    game.env.update(menuT);
  }
  game.render();
}
requestAnimationFrame(frame);

// Exposed for automated smoke tests.
window.__game = game;
import { heightAt } from './terrain.js';
window.__heightAt = heightAt;
