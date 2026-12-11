// The opening of a battle: out of black between letterbox bars, the camera comes in high over
// the enemy's side of the field, sweeps low across no-man's land, swings round behind our line
// and settles in behind the gun, into the gunner's own view. While it flies, the title, the
// history of the place (src/history.js) and then your orders come up on screen. Any tap or key
// cuts it short with a quick glide down to the gun.
//
// One smooth path (a centripetal Catmull-Rom spline) with a separate path for where the camera
// looks, travelled at an eased speed: a gentle start, a steady cruise and a long, slow landing.
// The path is lifted, smoothly, wherever it would pass too close to the ground or water, and
// the camera banks a little into its turns. The last pose is exactly the gun's own view, so the
// hand-over to the battle is seamless. It moves the game's own camera, like the death camera.
import * as THREE from 'three';
import { heightAt, waterLevel, MAP } from './terrain.js';

const N = 600; // samples along the path (lift and timing tables)
const UP = new THREE.Vector3(0, 1, 0);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const _p = new THREE.Vector3(), _l = new THREE.Vector3(), _q = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _e = new THREE.Euler();

export class BattleIntro {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.el = typeof document !== 'undefined' ? document.getElementById('intro') : null;
  }

  /** Ground or water under (x, z): what the camera has to stay clear of. */
  static floor(x, z) {
    return Math.max(heightAt(x, z), waterLevel(x, z), MAP.sea ? MAP.sea.level : -Infinity);
  }

  /** Fly in. `info`: { kicker, title, place, history, orders }. Returns the length in seconds. */
  start(info) {
    const g = this.game, cam = g.camera;
    // The gun's view as the battle will begin it.
    g.yawObj.rotation.y = g.station.facing + g.yaw;
    g.pitchObj.rotation.x = g.pitch;
    cam.position.copy(g.camBase); cam.rotation.set(0, 0, 0);
    cam.updateWorldMatrix(true, false);
    this.endPos = cam.getWorldPosition(new THREE.Vector3());
    this.endQuat = cam.getWorldQuaternion(new THREE.Quaternion());
    const dir = cam.getWorldDirection(new THREE.Vector3());
    this.parent = cam.parent;
    g.scene.attach(cam);

    // How long: time to read the history, then the orders over the landing.
    const words = (s) => (s ? s.split(/\s+/).length : 0);
    this.tTitle = 1.0; this.tHist = 4.6;
    this.histLen = info.history ? Math.max(9, words(info.history) / 3.3) : 0;
    this.tOrders = this.tHist + this.histLen + (info.history ? 0.6 : -1.2);
    const ordersLen = info.orders ? Math.max(4.5, words(info.orders) / 3.6) : 2.5;
    this.T = Math.max(16, this.tOrders + ordersLen + 1.2);
    this.t = 0; this.skipping = null;

    // The path, built round the gun: P its position, F straight ahead over the field, R to the
    // right.
    const P = this.endPos, F = new THREE.Vector3(dir.x, 0, dir.z).normalize(), R = new THREE.Vector3(-F.z, 0, F.x);
    // The path comes in on the side away from the loader kneeling beside the gun, never through
    // him; with no loader, from either side.
    const st = g.station, ld = st?.crew?.alive && st.rig ? st.rig.root.getWorldPosition(new THREE.Vector3()).sub(P).dot(R) : 0;
    const s = ld ? Math.sign(ld) : Math.random() < 0.5 ? 1 : -1;
    const at = (f, r, u) => P.clone().addScaledVector(F, f).addScaledVector(R, r * s).addScaledVector(UP, u);
    // A short intro flies a smaller loop, so it never has to hurry.
    const k = THREE.MathUtils.clamp(this.T / 24, 0.75, 1), far = (f, r, u) => at(f * k, r * k, u * k);
    const pts = [far(165, 70, 58), far(108, -6, 40), far(56, -40, 25), far(4, -30, 13), at(-10, -9, 5), at(-5.5, -1.2, 2.1), P.clone()];
    const looks = [far(30, 0, 0), far(30, -4, 0), at(12, -3, 0), at(16, -2, 0), at(36, 0, -0.5), at(55, 0, -1.5), P.clone().addScaledVector(dir, 60)];
    this.path = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    this.look = new THREE.CatmullRomCurve3(looks, false, 'centripetal');
    this.path.arcLengthDivisions = N;

    // Lift: wherever the path comes within `clear` metres of the ground (by height alone), it is
    // raised, the rise spread smoothly along the path so it never bumps. Not in the last stretch,
    // which lands at the gun.
    const lift = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) {
      const u = i / N, p = this.path.getPointAt(u, _p);
      const clear = 9 * (1 - smooth(0.86, 0.97, u));
      lift[i] = Math.max(0, BattleIntro.floor(p.x, p.z) + clear - p.y);
    }
    const kf = 0.35; // metres of fall-off per sample: the rise ramps in well before an obstacle
    for (let i = 1; i <= N; i++) lift[i] = Math.max(lift[i], lift[i - 1] - kf);
    for (let i = N - 1; i >= 0; i--) lift[i] = Math.max(lift[i], lift[i + 1] - kf);
    const blur = new Float32Array(N + 1), W = 12;
    for (let i = 0; i <= N; i++) {
      let a = 0, n = 0;
      for (let j = -W; j <= W; j++) { const q = Math.min(N, Math.max(0, i + j)); a += lift[q]; n++; }
      blur[i] = a / n * smooth(0.99, 0.9, i / N); // nothing at the very end
    }
    this.lift = blur;

    // Timing: speed eases up over the first 12% of the time and down over the last half; the
    // distance covered is its integral, so the camera never jerks.
    const dist = new Float32Array(N + 1);
    for (let i = 1; i <= N; i++) { const t = i / N, v = smooth(0, 0.12, t) * (1 - smooth(0.5, 1, t)) + 0.0005; dist[i] = dist[i - 1] + v; }
    for (let i = 0; i <= N; i++) dist[i] /= dist[N];
    this.dist = dist;

    this.fov0 = Math.min(g.baseFov, 56);
    this.roll = 0; this.prevYaw = null;
    this.active = true;
    this.show(info);
    this.update(0);
    return this.T;
  }

  /** How far along the path (0..1) at time fraction x. */
  along(x) {
    const f = Math.min(N, Math.max(0, x * N)), i = Math.floor(f), j = Math.min(N, i + 1);
    return this.dist[i] + (this.dist[j] - this.dist[i]) * (f - i);
  }
  liftAt(u) {
    const f = u * N, i = Math.floor(f), j = Math.min(N, i + 1);
    return this.lift[i] + (this.lift[j] - this.lift[i]) * (f - i);
  }

  /** The pose at time `t` into the flight, into pos / quat; returns the fov. */
  pose(t, pos, quat, dt) {
    const x = Math.min(1, t / this.T), u = this.along(x);
    this.path.getPointAt(u, pos);
    pos.y += this.liftAt(u);
    const tl = this.path.getUtoTmapping(u);
    this.look.getPoint(tl, _l);
    _m.lookAt(pos, _l, UP); quat.setFromRotationMatrix(_m);
    // Bank into the turns: how fast the heading swings, eased, and level again to land.
    _e.setFromQuaternion(quat, 'YXZ');
    if (this.prevYaw != null && dt > 0) {
      let dy = _e.y - this.prevYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      const want = THREE.MathUtils.clamp(-dy / dt * 0.35, -0.09, 0.09);
      this.roll += (want - this.roll) * Math.min(1, dt * 1.6);
    }
    this.prevYaw = _e.y;
    const level = 1 - smooth(0.7, 0.92, x);
    if (this.roll * level) { _q.setFromAxisAngle(_p.set(0, 0, 1), this.roll * level); quat.multiply(_q); }
    // The last moments come round to exactly the gun's own view.
    const lock = smooth(0.86, 1, x);
    if (lock > 0) quat.slerp(this.endQuat, lock);
    return THREE.MathUtils.lerp(this.fov0, this.game.baseFov, smooth(0.62, 1, x));
  }

  /** Cut it short: a quick dip to black, then the landing at the gun, sped up. (Along the
   *  path, which is clear of the ground, rather than a straight line through a hill.) */
  skip() {
    if (!this.active || this.skipping) return;
    const land = this.T * 0.94;
    this.skipping = { t: 0, jumped: this.t >= land, land };
    if (this.el) this.el.classList.add('out');
  }

  /** Advance by `dt` real seconds. False once it has handed over to the battle. */
  update(dt) {
    if (!this.active) return false;
    const g = this.game, cam = g.camera;
    let fov;
    if (this.skipping) {
      const S = this.skipping, OUT = 0.35;
      S.t += dt;
      if (!S.jumped) {
        // Down to black as it goes on flying, then on to the last stretch.
        this.t += dt; this.fade(smooth(0, OUT, S.t));
        if (S.t >= OUT) { S.jumped = true; S.from = this.t = S.land; S.t0 = S.t; this.prevYaw = null; }
      } else {
        // The landing, in a little over a second, up out of black.
        const k = (this.T - (S.from ?? S.land)) / 1.2;
        this.t = Math.min(this.T, this.t + dt * Math.max(1, k));
        if (S.t0 != null) this.fade(1 - smooth(0, 0.5, S.t - S.t0));
      }
      fov = this.pose(this.t, cam.position, cam.quaternion, dt);
      if (this.t >= this.T) { this.finish(); return false; }
    } else {
      this.t += dt;
      fov = this.pose(this.t, cam.position, cam.quaternion, dt);
      this.text(this.t);
      if (this.t >= this.T) { this.finish(); return false; }
    }
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    return true;
  }

  /** Back into the gun rig, the battle's camera exactly as it was. */
  finish() {
    const g = this.game, cam = g.camera;
    this.active = false;
    (this.parent || g.pitchObj).add(cam);
    cam.position.copy(g.camBase); cam.quaternion.identity(); cam.rotation.set(0, 0, 0);
    cam.fov = g.baseFov; cam.updateProjectionMatrix();
    this.hide();
  }

  // ---- the words on screen

  show(info) {
    const el = this.el;
    if (!el) return;
    const set = (sel, txt) => { const n = el.querySelector(sel); n.textContent = txt || ''; n.classList.toggle('none', !txt); };
    set('.kicker', info.kicker); set('h2', info.title); set('.place', info.place);
    // The history, a sentence at a time.
    const hist = el.querySelector('.hist');
    hist.replaceChildren();
    this.lines = [];
    if (info.history) {
      const sentences = info.history.match(/[^.!?]+[.!?]+['"’”)]*\s*/g) || [info.history];
      const total = sentences.reduce((a, s) => a + s.split(/\s+/).length, 0);
      let at = this.tHist;
      for (const s of sentences) {
        const span = document.createElement('span'); span.textContent = s; hist.append(span);
        this.lines.push({ span, at });
        at += (this.histLen - 1.5) * s.split(/\s+/).length / total;
      }
    }
    set('.orders b', info.orders ? 'YOUR ORDERS' : '');
    el.querySelector('.orders span').textContent = info.orders || '';
    el.classList.remove('hidden', 'out', 's-title', 's-story', 's-brief', 'paused');
    el.classList.toggle('told', !!info.history); // a history was read: the title stays small after it
    void el.offsetWidth;
    el.classList.add('on');
    this.stage = '';
  }

  text(t) {
    const el = this.el;
    if (!el) return;
    const stage = t < this.tTitle ? '' : t < this.tHist ? 'title' : t < this.tOrders ? 'story' : t < this.T - 0.9 ? 'brief' : 'gone';
    if (stage !== this.stage) {
      this.stage = stage;
      // (Stage classes carry an s- prefix: 'brief' is also the page's paragraph style, which
      // shrank the whole overlay to 640 px when the orders came up.)
      el.classList.toggle('s-title', stage === 'title' || stage === 'story');
      el.classList.toggle('s-story', stage === 'story');
      el.classList.toggle('s-brief', stage === 'brief');
      if (stage === 'gone') el.classList.add('out');
    }
    for (const L of this.lines) if (t >= L.at && !L.span.classList.contains('in')) L.span.classList.add('in');
    // Out of black at the start.
    this.fade(t < 1.4 ? 1 - smooth(0, 1.4, t) : 0);
  }

  fade(v) { const d = this.el && this.el.querySelector('.black'); if (d) d.style.opacity = v.toFixed(3); }

  hide() {
    const el = this.el;
    if (!el) return;
    el.classList.remove('on', 's-title', 's-story', 's-brief');
    el.classList.add('hidden');
    this.fade(0);
  }
}
