import { heightAt, waterLevel, craters, streams, MAP } from './terrain.js';
import { WIRE_LINES } from './environment.js';

// Mini map in the corner of the HUD: the field from above with the enemy side at the top.
// The ground, water, craters, wire and trees are drawn once per map; every frame (at ~20 fps)
// the nests, your arc of view and the attackers go on top. Attackers close to a nest pulse,
// fresh arrivals ping, vehicles and dogs get their own marks. Snipers only show when they give
// themselves away (a shot or a scope glint). Friendly replacements running up from the rear
// are blue; our artillery shows as blue target zones until the shells land, enemy rounds about
// to hit our line as orange crosses, and every impact as a flash.

const X0 = -80, X1 = 80, Z0 = -140, Z1 = 20; // world rectangle shown
const GROUND = {
  fields: [86, 104, 62], desert: [164, 140, 96], forest: [196, 204, 208], town: [112, 108, 96], hill: [92, 96, 64], bluffs: [96, 110, 66], canal: [88, 106, 60], ruins: [108, 102, 92], cassino: [98, 96, 72],
};

export class Minimap {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.bg = document.createElement('canvas');
    this.bgKey = null;
    this.acc = 0; this.t = 0;
    this.seen = new WeakSet();
    this.pings = [];
    this.shells = new Set(); this.impacts = [];
    this.resize();
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(32, Math.round((r.width || 128) * dpr)), h = Math.max(32, Math.round((r.height || 128) * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; this.bgKey = null; }
  }

  // World (x, z) to canvas pixels.
  px(x) { return (x - X0) / (X1 - X0) * this.canvas.width; }
  pz(z) { return (z - Z0) / (Z1 - Z0) * this.canvas.height; }

  /** Pre-render the static ground for the current map. */
  buildBackground(g) {
    const W = this.canvas.width, H = this.canvas.height;
    this.bg.width = W; this.bg.height = H;
    const c = this.bg.getContext('2d');
    const img = c.createImageData(W, H);
    const base = GROUND[MAP.id] || GROUND.fields;
    const ice = !!(MAP.water && MAP.water.ice);
    for (let j = 0; j < H; j++) {
      const z = Z0 + (j + 0.5) / H * (Z1 - Z0);
      for (let i = 0; i < W; i++) {
        const x = X0 + (i + 0.5) / W * (X1 - X0);
        const h = heightAt(x, z);
        // Hill shading: lighter on high ground and on slopes facing the top-left.
        const sl = heightAt(x - 1, z - 1) - h;
        let k = 0.72 + h * 0.035 + sl * 0.22;
        let r = base[0] * k, gg = base[1] * k, b = base[2] * k;
        if (waterLevel(x, z) > h) { r = ice ? 170 : 52; gg = ice ? 196 : 92; b = ice ? 210 : 112; }
        const o = (j * W + i) * 4;
        img.data[o] = r; img.data[o + 1] = gg; img.data[o + 2] = b; img.data[o + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
    const s = W / (X1 - X0);
    // Shell holes.
    c.strokeStyle = 'rgba(30,24,18,.55)'; c.lineWidth = Math.max(1, s * 0.5);
    for (const cr of craters) {
      if (cr.pond) continue;
      c.beginPath(); c.arc(this.px(cr.x), this.pz(cr.z), cr.r * s * 0.6, 0, Math.PI * 2); c.stroke();
    }
    // Wire.
    c.strokeStyle = 'rgba(40,36,30,.7)'; c.setLineDash([s * 1.5, s * 1.2]); c.lineWidth = Math.max(1, s * 0.4);
    for (const wz of MAP.noWire ? [] : WIRE_LINES) { c.beginPath(); c.moveTo(0, this.pz(wz)); c.lineTo(W, this.pz(wz)); c.stroke(); }
    c.setLineDash([]);
    // Trees.
    c.fillStyle = MAP.id === 'forest' ? 'rgba(40,64,44,.75)' : 'rgba(34,54,28,.7)';
    for (const t of g.env.trees) {
      if (!t.alive) continue;
      c.beginPath(); c.arc(this.px(t.pos.x), this.pz(t.pos.z), Math.max(1.2, s * 1.1), 0, Math.PI * 2); c.fill();
    }
    // Frame.
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; c.strokeRect(1, 1, W - 2, H - 2);
  }

  /** Called every frame; redraws ~20 times a second. */
  update(g, dt) {
    this.t += dt;
    this.acc += dt;
    if (this.acc < 0.05) return;
    const step = this.acc; this.acc = 0;
    const key = MAP.id + ':' + craters.length + ':' + streams.length;
    if (this.bgKey !== key || this.bgEnv !== g.env) { this.resize(); this.buildBackground(g); this.bgKey = key; this.bgEnv = g.env; }
    const c = this.ctx, W = this.canvas.width, s = W / (X1 - X0), t = this.t;
    c.drawImage(this.bg, 0, 0);
    // Darken the map at night, a little.
    const night = g.weather.cur.night || 0;
    if (night > 0.05) { c.fillStyle = `rgba(4,8,20,${(night * 0.35).toFixed(2)})`; c.fillRect(0, 0, W, this.canvas.height); }

    // Your field of view.
    const st = g.station, a = st.facing + g.yaw;
    const fov = Math.atan(Math.tan(g.camera.fov * Math.PI / 360) * g.camera.aspect); // half the horizontal view
    const ox = this.px(st.pos.x), oz = this.pz(st.pos.z), R = W * 0.9;
    const grad = c.createRadialGradient(ox, oz, 0, ox, oz, R);
    grad.addColorStop(0, 'rgba(255,236,170,.45)'); grad.addColorStop(1, 'rgba(255,236,170,.04)');
    c.fillStyle = grad;
    c.beginPath(); c.moveTo(ox, oz);
    // Map angle: forward is (-sin a, -cos a) in world; canvas x = world x, canvas y = world z.
    for (let i = 0; i <= 12; i++) {
      const b = a - fov + (2 * fov * i) / 12;
      c.lineTo(ox - Math.sin(b) * R, oz - Math.cos(b) * R);
    }
    c.closePath(); c.fill();

    // Nests.
    for (const n of g.stations) {
      const x = this.px(n.pos.x), y = this.pz(n.pos.z), r = Math.max(3, s * 2.2);
      // `cb`: the colour-blind palette (Options) swaps the greens for blues.
      c.fillStyle = n.overrun ? '#7a2a22' : n === g.station ? '#ffd36a' : n.crew.alive ? (this.cb ? '#a8d0ff' : '#cfe6a8') : '#8a8a80';
      c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 1.5;
      c.beginPath(); c.rect(x - r, y - r, r * 2, r * 2); c.fill(); c.stroke();
      // Overrun is crossed out, so it doesn't rest on the colour alone.
      if (n.overrun) { c.strokeStyle = '#ffb0a0'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x + r, y - r); c.lineTo(x - r, y + r); c.stroke(); }
    }

    // Attackers.
    const near = (p) => {
      let d = Infinity;
      for (const n of g.stations) if (!n.overrun) d = Math.min(d, Math.hypot(p.x - n.pos.x, p.z - n.pos.z));
      return d;
    };
    const blink = 0.5 + 0.5 * Math.sin(t * 9);
    const dot = (p, r, col, threat) => {
      const x = this.px(p.x), y = this.pz(p.z);
      if (threat) {
        c.strokeStyle = `rgba(255,70,50,${(0.35 + blink * 0.6).toFixed(2)})`; c.lineWidth = 1.5;
        c.beginPath(); c.arc(x, y, r + 2.5 + blink * 2, 0, Math.PI * 2); c.stroke();
      }
      c.fillStyle = col;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    };
    const ping = (obj, p) => { if (!this.seen.has(obj)) { this.seen.add(obj); this.pings.push({ x: p.x, z: p.z, t: 0, ref: obj }); } };
    const r0 = Math.max(W / 85, s * 0.95);
    for (const e of g.enemies) {
      if (!e.alive || e.vehicle) continue;
      if (e.team && e.team.kind === 'sniper' && !(e.team.revealT > 0)) continue; // still hidden
      if (e.isMedic) { dot(e.pos, r0 * 0.85, 'rgba(240,240,240,.8)', false); continue; }
      const d = near(e.pos);
      const down = e.state === 'down' || e.state === 'writhe' || e.crippled;
      const col = down ? 'rgba(170,80,70,.7)' : e.team ? '#ff9a3a' : e.officer ? '#ffe04a' : '#ff4a3a';
      dot(e.pos, e.team ? r0 * 1.25 : r0, col, !down && d < 30);
      if (!down) ping(e, e.pos);
    }
    for (const d of g.dogs) {
      if (!d.alive) continue;
      dot(d.pos, r0 * 0.8, '#ffb070', near(d.pos) < 30);
      ping(d, d.pos);
    }
    for (const v of g.vehicles) {
      if (!v.alive || v.wreck) {
        if (v.wreck) { c.fillStyle = 'rgba(30,26,22,.8)'; const x = this.px(v.pos.x), y = this.pz(v.pos.z); c.fillRect(x - 2, y - 2, 4, 4); }
        continue;
      }
      const x = this.px(v.pos.x), y = this.pz(v.pos.z);
      const tank = v.kind === 'tank';
      const L = (tank ? 5.4 : 3.4) * s * 0.6 + 2, Wd = (tank ? 3.2 : 1.6) * s * 0.6 + 1.5;
      c.save(); c.translate(x, y); c.rotate(-v.heading);
      c.fillStyle = v.burning || v.engineDead ? '#8a6a5a' : tank ? '#ff3a2a' : '#ff6a3a';
      c.strokeStyle = 'rgba(0,0,0,.8)'; c.lineWidth = 1.2;
      c.fillRect(-Wd / 2, -L / 2, Wd, L); c.strokeRect(-Wd / 2, -L / 2, Wd, L);
      if (tank) { c.fillStyle = '#2a0a06'; c.fillRect(-0.6, 0, 1.2, L * 0.75); } // gun
      c.restore();
      if (!v.burning && !v.engineDead && (tank || near(v.pos) < 45)) {
        c.strokeStyle = `rgba(255,60,40,${(0.3 + blink * 0.6).toFixed(2)})`; c.lineWidth = 1.5;
        c.beginPath(); c.arc(x, y, L * 0.7 + 2 + blink * 2, 0, Math.PI * 2); c.stroke();
      }
      ping(v, v.pos);
    }
    for (const pl of g.gliders ? [...g.planes, ...g.gliders.airborne] : g.planes) {
      if (!pl.alive) continue;
      const x = this.px(pl.pos.x), y = this.pz(pl.pos.z);
      if (y < -8 || y > this.canvas.height + 8) continue;
      const k = Math.max(4, s * 3), ang = Math.atan2(pl.vel.x, pl.vel.z);
      c.save(); c.translate(x, y); c.rotate(-ang);
      c.fillStyle = `rgba(255,80,60,${(0.6 + blink * 0.4).toFixed(2)})`;
      c.beginPath(); c.moveTo(0, k); c.lineTo(-k * 0.8, -k * 0.6); c.lineTo(0, -k * 0.2); c.lineTo(k * 0.8, -k * 0.6); c.closePath(); c.fill();
      c.restore();
    }
    // Covering fire: a blue streak from each nest to whoever it is pinning down.
    for (const n of g.stations) {
      const tg = n.target;
      if (!tg || !tg.cover || !tg.e || !tg.e.alive || !n.crew.alive || n.isPlayer || n.burst <= 0) continue;
      c.strokeStyle = `rgba(140,200,255,${(0.3 + Math.random() * 0.35).toFixed(2)})`; c.lineWidth = 1.2; c.setLineDash([5, 4]);
      c.lineDashOffset = -t * 40;
      c.beginPath(); c.moveTo(this.px(n.pos.x), this.pz(n.pos.z)); c.lineTo(this.px(tg.e.pos.x), this.pz(tg.e.pos.z)); c.stroke();
      c.setLineDash([]); c.lineDashOffset = 0;
    }
    // Our riflemen along the line: small blue squares, brighter as each one fires.
    for (const r of g.squad || []) {
      if (!r.alive) continue;
      const x = this.px(r.pos.x), y = this.pz(r.pos.z), w = r0 * 1.6;
      c.fillStyle = r.flashT > 0.9 ? '#cfe8ff' : r.state === 'down' || r.state === 'crawl' ? '#3a78b0' : '#5ab0ff';
      c.fillRect(x - w / 2, y - w / 2, w, w);
    }
    // Friendly reinforcements: blue, with a ring, on their way up to a silent nest.
    for (const r of g.runners) {
      if (!r.alive) continue;
      const x = this.px(r.pos.x), y = this.pz(r.pos.z);
      c.strokeStyle = `rgba(120,190,255,${(0.35 + blink * 0.5).toFixed(2)})`; c.lineWidth = 1.5;
      c.beginPath(); c.arc(x, y, r0 + 2.5 + blink * 1.5, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#5ab0ff';
      c.beginPath(); c.arc(x, y, r0 * 1.1, 0, Math.PI * 2); c.fill();
      // A faint line to the nest he is heading for.
      c.strokeStyle = 'rgba(120,190,255,.35)'; c.setLineDash([3, 3]); c.lineWidth = 1;
      c.beginPath(); c.moveTo(x, y); c.lineTo(this.px(r.st.pos.x), this.pz(r.st.pos.z)); c.stroke(); c.setLineDash([]);
      if (!this.seen.has(r)) { this.seen.add(r); this.pings.push({ x: r.pos.x, z: r.pos.z, t: 0, blue: true }); }
    }
    // The objective: each part still standing a green square, a wrecked one a red cross; the
    // way out of a pass a green arrow; a charge burning on it a blinking red dot.
    if (g.objective && g.objective.kind) {
      const M = g.objective.marks();
      for (const q of M.points) {
        // Behind the line it sits off the bottom of the map: pinned to the edge.
        const H = this.canvas.height, W = this.canvas.width;
        const x = Math.max(4, Math.min(W - 4, this.px(q.pos.x))), y = Math.min(H - 4, this.pz(q.pos.z));
        if (q.kind === 'gate') {
          c.fillStyle = this.cb ? 'rgba(130,190,255,.9)' : 'rgba(120,220,120,.85)'; c.beginPath(); c.moveTo(x, y + 5); c.lineTo(x - 4, y - 2); c.lineTo(x + 4, y - 2); c.closePath(); c.fill();
        } else if (q.alive) {
          c.fillStyle = this.cb ? 'rgba(130,190,255,.9)' : 'rgba(120,220,120,.85)'; c.fillRect(x - 3, y - 3, 6, 6);
          c.strokeStyle = 'rgba(20,40,20,.8)'; c.lineWidth = 1; c.strokeRect(x - 3, y - 3, 6, 6);
        } else {
          c.strokeStyle = 'rgba(230,80,60,.9)'; c.lineWidth = 2;
          c.beginPath(); c.moveTo(x - 3, y - 3); c.lineTo(x + 3, y + 3); c.moveTo(x + 3, y - 3); c.lineTo(x - 3, y + 3); c.stroke();
        }
      }
      for (const ch of M.charges) {
        c.fillStyle = `rgba(255,60,40,${(0.4 + blink * 0.6).toFixed(2)})`;
        c.beginPath(); c.arc(Math.max(4, Math.min(this.canvas.width - 4, this.px(ch.pos.x))), Math.min(this.canvas.height - 4, this.pz(ch.pos.z)), 3 + blink * 2, 0, Math.PI * 2); c.fill();
      }
    }
    // Called strikes, from the request until they go in, fading as they get near: red for the
    // guns, yellow for the fighters.
    for (const m of g.markers ? g.markers.list : []) {
      const al = ((0.5 + blink * 0.4) * (m.fade ?? 1)).toFixed(2);
      if (al <= 0.01) continue;
      c.strokeStyle = m.kind === 'arty' ? `rgba(255,90,70,${al})` : `rgba(255,205,70,${al})`;
      c.lineWidth = 1.5; c.setLineDash([3, 2]);
      c.beginPath();
      if (m.kind === 'arty') c.arc(this.px(m.pos.x), this.pz(m.pos.z), Math.max(3, m.r * s), 0, Math.PI * 2);
      else {
        const dx = m.end.x - m.start.x, dz = m.end.z - m.start.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L * 7, nz = dx / L * 7;
        c.moveTo(this.px(m.start.x + nx), this.pz(m.start.z + nz)); c.lineTo(this.px(m.end.x + nx), this.pz(m.end.z + nz));
        c.lineTo(this.px(m.end.x - nx), this.pz(m.end.z - nz)); c.lineTo(this.px(m.start.x - nx), this.pz(m.start.z - nz)); c.closePath();
      }
      c.stroke(); c.setLineDash([]);
    }
    // Artillery: our strike zones while the shells are in the air, enemy rounds about to land on
    // our line, and a flash where each one comes down.
    const live = new Set();
    for (const sh of g.shells) {
      live.add(sh);
      if (!this.shells.has(sh)) { this.shells.add(sh); sh._mmT0 = sh.t; }
      const x = this.px(sh.pos.x), y = this.pz(sh.pos.z), k = 1 - sh.t / (sh._mmT0 || 1);
      if (sh.friendly) {
        const R = (sh.r || 7) * s;
        c.fillStyle = `rgba(90,170,255,${(0.1 + k * 0.18).toFixed(2)})`;
        c.beginPath(); c.arc(x, y, R, 0, Math.PI * 2); c.fill();
        c.strokeStyle = `rgba(150,205,255,${(0.45 + blink * 0.4).toFixed(2)})`; c.lineWidth = 1.2; c.setLineDash([4, 3]);
        c.beginPath(); c.arc(x, y, R, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
        // Crosshair shrinking onto the aim point as it falls.
        const q = R * (1 - k * 0.7);
        c.beginPath(); c.moveTo(x - q, y); c.lineTo(x + q, y); c.moveTo(x, y - q); c.lineTo(x, y + q); c.stroke();
      } else if (sh.t < 2.5) {
        const q = Math.max(3, (sh.r || 5) * s * 0.6);
        c.strokeStyle = `rgba(255,150,40,${(0.4 + blink * 0.5).toFixed(2)})`; c.lineWidth = 1.5;
        c.beginPath(); c.moveTo(x - q, y - q); c.lineTo(x + q, y + q); c.moveTo(x + q, y - q); c.lineTo(x - q, y + q); c.stroke();
      }
    }
    for (const sh of this.shells) {
      if (live.has(sh)) continue;
      this.shells.delete(sh);
      if (sh.t <= 0) this.impacts.push({ x: sh.pos.x, z: sh.pos.z, r: sh.r || 7, t: 0, friendly: !!sh.friendly });
    }
    for (const im of this.impacts) {
      im.t += step;
      const k = im.t / 0.9, x = this.px(im.x), y = this.pz(im.z), R = im.r * s * (0.4 + k * 0.9);
      c.fillStyle = im.friendly ? `rgba(255,240,200,${(0.75 * (1 - k)).toFixed(2)})` : `rgba(255,150,60,${(0.7 * (1 - k)).toFixed(2)})`;
      c.beginPath(); c.arc(x, y, R, 0, Math.PI * 2); c.fill();
    }
    this.impacts = this.impacts.filter((im) => im.t < 0.9);

    // Pings: an expanding ring where something new has appeared.
    for (const p of this.pings) {
      p.t += step;
      const k = p.t / 1.2;
      c.strokeStyle = p.blue ? `rgba(120,190,255,${(0.8 * (1 - k)).toFixed(2)})` : `rgba(255,90,60,${(0.8 * (1 - k)).toFixed(2)})`; c.lineWidth = 1.5;
      c.beginPath(); c.arc(this.px(p.x), this.pz(p.z), 3 + k * 14, 0, Math.PI * 2); c.stroke();
    }
    this.pings = this.pings.filter((p) => p.t < 1.2);
  }

  /** Forget what has been seen (new battle). */
  reset() { this.seen = new WeakSet(); this.pings = []; this.shells = new Set(); this.impacts = []; this.bgKey = null; }
}

