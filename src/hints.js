// First-battle hints: each one shown once, the first time it's useful, with the button it's
// about pulsing. Remembered on the device (mg_hints), so a returning player isn't told again.

const KEY = 'mg_hints';

/** Hints in the order they can come up. `when(g, t)`: true when it applies; `t` is seconds in battle. */
const HINTS = [
  { id: 'aim', el: 'fire-btn', when: (g, t) => t > 1.5, touch: 'Drag anywhere to aim · hold FIRE to shoot', desk: 'Move the mouse to aim · hold the button to shoot' },
  { id: 'heat', el: 'heat', when: (g) => g.heat > 0.55, text: 'Short bursts keep the barrel cool: an overheated gun stops firing' },
  { id: 'reload', el: 'reload-btn', when: (g) => g.ammo < 60 && !(g.reloading > 0) && !g.cheat('infAmmo'), touch: 'RELOAD to change the belt before it runs dry', desk: 'R changes the belt before it runs dry' },
  { id: 'arty', el: 'arty-btn', when: (g, t) => t > 25 && g.arty > 0 && !g.inBreak, touch: 'ARTY: a barrage comes down where you aim', desk: 'ARTY (F): a barrage comes down where you aim' },
  { id: 'nest', el: 'stations', when: (g, t) => t > 45 && g.stations.some((s) => !s.isPlayer && s.pressure > 1), touch: 'A nest in trouble: tap its card to run to that gun', desk: 'A nest in trouble: 1, 2, 3 (or Q / E) run to another gun' },
  { id: 'air', el: 'air-btn', when: (g) => g.air.count > 0 && !g.inBreak, touch: 'AIR is ready: a fighter strafes where you aim', desk: 'AIR is ready: a fighter strafes where you aim' },
  { id: 'flare', el: 'flare-btn', when: (g) => g.weather.cur.night > 0.5 && g.weather.flareStock > 0 && !g.inBreak, touch: 'Night: FLARE lights the ground for about 20 seconds', desk: 'Night: FLARE (G) lights the ground for about 20 seconds' },
];

export class Hints {
  constructor(box, touch) {
    this.box = box; this.touch = touch;
    try { this.seen = new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { this.seen = new Set(); }
    this.t = 0; this.showT = 0; this.gap = 0; this.pulsed = null;
  }
  /** A new battle: the clock starts again (hints already seen stay seen). */
  reset() { this.t = 0; this.hide(); this.gap = 0; }
  /** Forget them all (Options: show the hints again). */
  clear() { this.seen.clear(); this._save(); }
  _save() { try { localStorage.setItem(KEY, JSON.stringify([...this.seen])); } catch { /* full */ } }
  hide() {
    this.box.classList.remove('show'); this.showT = 0;
    if (this.pulsed) { this.pulsed.classList.remove('hint-pulse'); this.pulsed = null; }
  }
  update(g, dt) {
    this.t += dt;
    if (this.showT > 0) { if ((this.showT -= dt) <= 0) this.hide(); return; }
    if ((this.gap -= dt) > 0 || g.over) return;
    for (const h of HINTS) {
      if (this.seen.has(h.id) || !h.when(g, this.t)) continue;
      this.seen.add(h.id); this._save();
      this.box.textContent = h.text || (this.touch ? h.touch : h.desk);
      this.box.classList.add('show');
      const el0 = document.getElementById(h.el), el = el0 && (el0.closest('.bar') || el0);
      if (el) { el.classList.add('hint-pulse'); this.pulsed = el; }
      this.showT = 5.5; this.gap = 4; // one at a time, a breath between
      return;
    }
  }
}
