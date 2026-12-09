// Objectives: what a mission's line is there to protect. Some of the attackers are engineers
// with demolition charges (a satchel on the chest, and it goes up if a round hits it); they make
// for the objective, through the gaps between our nests if it lies behind us, and set a charge.
// A planted charge burns a fuse for a few seconds: shoot it and the fuse is cut. Each charge
// that goes off wrecks part of it; lose enough and the mission is lost. In a pass there's nothing
// to blow: every man who gets through it and away down the road counts against you.
//
// Kinds (a mission's `objective`):
//   bridge   - the road bridge over the canal out in front (canal map): three charges bring it down
//   pass     - the road through a mountain pass behind the line: hold it, let no more than a few through
//   airfield - a landing strip behind the line: parked fighters, the fuel dump (all four to lose it)
//   battery  - our own field guns on the flank: each one blown stops firing
//   railway  - a railhead behind the line: the engine, an ammunition train, the points
//   depot    - a supply dump behind the line: stacks of ammunition and fuel (all four to lose it)
import * as THREE from 'three';
import { MAP, heightAt, STATION_SITES, mulberry32, inStream } from './terrain.js';

const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...o });
const _v = new THREE.Vector3();

export const OBJECTIVES = {
  bridge: { title: 'BRIDGE', name: 'the bridge', lose: 3, brief: 'Objective: keep the bridge. Enemy engineers will try to blow it; three charges bring it down. Shoot a planted charge to cut its fuse.' },
  pass: { title: 'PASS', name: 'the pass', lose: 6, brief: 'Objective: hold the pass. If six of them get through behind you and away down the road, the pass is lost.' },
  airfield: { title: 'AIRFIELD', name: 'the airfield', lose: 4, brief: 'Objective: protect the airfield behind you. Sappers will go for the three groups of fighters and the fuel dump; if all four go up, the field is finished. Stop them at the wire.' },
  battery: { title: 'GUNS', name: 'the battery', lose: 3, brief: 'Objective: protect our battery on the flank. Every gun they blow is one less firing for you; lose all three and the position is lost.' },
  railway: { title: 'RAILHEAD', name: 'the railhead', lose: 3, brief: 'Objective: hold the railhead behind you. Sappers will go for the engine, the ammunition train and the points; three charges and the line is cut.' },
  depot: { title: 'DUMP', name: 'the supply dump', lose: 4, brief: 'Objective: guard the supply dump behind you. Every stack they blow is ammunition and fuel the line goes without; if all four go up, it is gone.' },
};

export class Objective {
  constructor(game) {
    this.game = game;
    this.kind = null; this.root = null; this.points = []; this.charges = [];
  }

  get active() { return !!this.kind && !this.lost; }
  get info() { return OBJECTIVES[this.kind]; }

  clear() {
    const g = this.game;
    if (!this.later) this.later = [];
    if (this.root) { g.scene.remove(this.root); this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    for (const c of this.charges) g.scene.remove(c.mesh);
    // Put back what was wrecked in the last attempt (our guns are kept between battles), unless
    // the map has been rebuilt since.
    if (this.envRef !== g.env) { this.spoilt = []; this.tilted = []; this.lostGuns = []; this.felled = []; }
    this.envRef = g.env;
    for (const [o, mat] of this.spoilt || []) o.material = mat;
    for (const [grp, rx, rz] of this.tilted || []) { grp.rotation.x = rx; grp.rotation.z = rz; }
    for (const G of this.lostGuns || []) if (!g.ourLine.guns.includes(G)) g.ourLine.guns.push(G);
    // Trees cleared off the ground the objective stands on grow back for the next battle.
    for (const t of this.felled || []) { t.group.visible = true; g.env.trees.push(t); g.env.props.push(t.trunk); if (t.crown) g.env.props.push(t.crown); }
    this.spoilt = []; this.tilted = []; this.lostGuns = []; this.later = []; this.felled = [];
    this.root = null; this.kind = null; this.points = []; this.charges = []; this.lost = false; this.hits = 0; this.through = 0;
  }

  /** Set up the objective for a mission (null: none). */
  build(kind) {
    this.clear();
    if (!kind || !OBJECTIVES[kind] || MAP.ship) return;
    if (kind === 'bridge' && !MAP.bridge) return;
    // A map that drops away to the sea behind the line has no room back there for a set piece.
    if (MAP.bluff != null && ['pass', 'airfield', 'railway', 'depot'].includes(kind)) return;
    this.kind = kind;
    const g = this.game;
    this.root = new THREE.Group(); this.root.name = 'objective';
    g.scene.add(this.root);
    this.rng = mulberry32((MAP.seed || 1) + 777);
    this['build_' + kind]();
    // Nothing growing through the set piece: clear the trees off its ground.
    const keep = [], E = g.env;
    for (const t of E.trees) {
      if (this.clearOf(t.pos.x, t.pos.z)) { keep.push(t); continue; }
      t.group.visible = false; this.felled.push(t);
      for (const m of [t.trunk, t.crown]) { const i = m ? E.props.indexOf(m) : -1; if (i >= 0) E.props.splice(i, 1); }
    }
    E.trees.length = 0; E.trees.push(...keep);
    this.hits = 0; this.through = 0;
  }

  // ---------------------------------------------------------------- set pieces

  point(x, z, name, group = null, kind = 'plant') {
    const p = { pos: new THREE.Vector3(x, heightAt(x, z), z), name, group, kind, alive: true };
    this.points.push(p);
    return p;
  }

  add(mesh, x, y, z, ry = 0, parent = this.root) {
    mesh.position.set(x, y, z); mesh.rotation.y = ry; parent.add(mesh); return mesh;
  }

  build_bridge() {
    // The bridge itself is the map's (environment.js); the charges go on its piers and deck.
    const B = MAP.bridge;
    for (const [dz, name] of [[-0.7, 'the far end of the bridge'], [0, 'the middle of the bridge'], [0.7, 'the near end of the bridge']]) {
      const z = B.z + dz * B.len, x = B.x + (this.rng() - 0.5) * B.half;
      this.point(x, z, name);
    }
  }

  build_pass() {
    // Cliffs closing in on both flanks, and the road running back through the gap behind us.
    const rock = lam(MAP.id === 'desert' ? 0x9a7f5a : 0x77736a), rock2 = lam(MAP.id === 'desert' ? 0x86704e : 0x66625a);
    const geo = new THREE.DodecahedronGeometry(1, 1);
    for (const side of [-1, 1]) {
      for (let z = -170; z <= 60; z += 9 + this.rng() * 6) {
        // Narrowest just behind our line, the throat of the pass.
        const throat = Math.min(1, Math.abs(z - 20) / 120);
        const x = side * (68 + throat * 30 + this.rng() * 10);
        if (side === Math.sign(MAP.batterySide || 1) && z > 5 && z < 45) continue; // room for the battery
        const h = 14 + this.rng() * 22 * (1 - throat * 0.4), w = 9 + this.rng() * 8;
        const m = new THREE.Mesh(geo, this.rng() < 0.5 ? rock : rock2);
        m.scale.set(w, h, w * (0.8 + this.rng() * 0.6));
        m.rotation.set(this.rng() * 0.4, this.rng() * 6, this.rng() * 0.4);
        m.position.set(x, heightAt(x, z) + h * 0.35, z);
        m.userData.surface = 'stone';
        this.root.add(m); this.game.env.props.push(m);
      }
    }
    // The road: a pale strip from the enemy's side, through the line, away to the rear.
    const road = lam(MAP.id === 'desert' ? 0xbfa77a : 0x8a7d66);
    const pts = [];
    for (let z = -150; z <= 80; z += 5) { const x = 13 + Math.sin(z * 0.02) * 4; pts.push([x, z]); }
    const pos = [], idx = [];
    pts.forEach(([x, z], i) => { for (const s of [-1, 1]) pos.push(x + s * 2.4, heightAt(x + s * 2.4, z) + 0.05, z); if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } });
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setIndex(idx); rg.computeVertexNormals();
    this.root.add(new THREE.Mesh(rg, road));
    // A signpost at the throat, and the way out: the point the men who get through make for.
    const post = new THREE.Group();
    post.add(this.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), lam(0x4e3b26)), 0, 1.1, 0, 0, post));
    post.add(this.add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.25, 0.05), lam(0xd8d0b8)), 0.45, 1.9, 0, 0, post));
    post.position.set(17, heightAt(17, 30), 30); this.root.add(post);
    this.point(14, 60, 'the road behind us', null, 'gate');
  }

  build_airfield() {
    const g = this.game, z0 = 44;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(170, 0.1, 16), lam(MAP.id === 'desert' ? 0xb79e72 : 0x6f6a58));
    strip.position.set(0, heightAt(0, z0 + 16) + 0.03, z0 + 16); this.root.add(strip);
    // Pierced-steel planking marks along it.
    const mark = lam(0xd8d2c0);
    for (let x = -80; x <= 80; x += 12) this.add(new THREE.Mesh(new THREE.BoxGeometry(5, 0.12, 0.6), mark), x, heightAt(x, z0 + 16) + 0.06, z0 + 16);
    // Parked fighters in sandbag pens.
    const skin = lam(0x6e7664), dark = lam(0x2a2c28);
    for (const [x, name] of [[-34, 'the fighters on the left'], [0, 'the fighters in the middle'], [34, 'the fighters on the right']]) {
      const P = new THREE.Group();
      const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.65, 8.5, 8), skin); fus.rotation.x = Math.PI / 2 - 0.12; fus.position.y = 1.5; P.add(fus);
      P.add(this.add(new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.2, 2.1), skin), 0, 1.2, 1, 0, P));
      P.add(this.add(new THREE.Mesh(new THREE.BoxGeometry(4, 0.15, 1.2), skin), 0, 2.1, -3.7, 0, P));
      P.add(this.add(new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.6, 1.3), skin), 0, 2.8, -3.7, 0, P));
      P.add(this.add(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 0.06), dark), 0, 1.9, 4.9, 0, P));
      for (const s of [-1, 1]) P.add(this.add(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.2, 8), dark), s * 1.6, 0.35, 1.4, 0, P));
      P.children.forEach((c) => { if (c.geometry.type === 'CylinderGeometry' && c !== fus) c.rotation.z = Math.PI / 2; });
      P.position.set(x, heightAt(x, z0), z0); P.rotation.y = Math.PI + (this.rng() - 0.5) * 0.3;
      this.root.add(P);
      this.point(x + 2.5, z0 - 2, name, P);
    }
    // The fuel dump: drums under a net.
    const D = new THREE.Group(), drum = lam(0x5a5f3a);
    for (let i = 0; i < 14; i++) D.add(this.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.88, 8), drum), (i % 5) * 0.65 - 1.3, 0.44 + (i >= 10 ? 0.88 : 0), Math.floor((i % 10) / 5) * 0.65, 0, D));
    D.position.set(-62, heightAt(-62, 36), 36); this.root.add(D);
    this.point(-61, 34.5, 'the fuel dump', D);
    // A hangar and the windsock.
    const hang = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 18, 12, 1, false, 0, Math.PI), lam(0x5d5f55, { side: THREE.DoubleSide }));
    hang.rotation.set(0, 0, Math.PI / 2); hang.rotation.order = 'ZYX';
    hang.position.set(58, heightAt(58, 62), 62); hang.rotation.y = Math.PI / 2; this.root.add(hang);
    const pole = this.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 6, 5), lam(0xdddddd)), -46, heightAt(-46, 30) + 3, 30);
    this.sock = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.4, 8, 1, true), lam(0xe0702a, { side: THREE.DoubleSide }));
    this.sock.position.set(-46, pole.position.y + 2.6, 30); this.root.add(this.sock);
    void g;
  }

  build_battery() {
    // Our own guns (ourline.js): the charges go on the guns themselves.
    const guns = this.game.ourLine.guns || [];
    const names = ['the first gun', 'the second gun', 'the third gun'];
    guns.forEach((G, i) => { const p = this.point(G.c.x + 1.2, G.c.z - 1.2, names[i] || 'a gun', G.gun); p.gun = G; });
    // Ready ammunition by the guns.
    const box = lam(0x5b4a30);
    for (const G of guns) for (let i = 0; i < 6; i++) this.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.3, 0.4), box), G.c.x + 2.6, heightAt(G.c.x + 2.6, G.c.z + 2) + 0.15 + (i % 3) * 0.3, G.c.z + 2 + Math.floor(i / 3) * 0.45);
  }

  build_railway() {
    const z = 36, steel = lam(0x3b3b3a), wood = lam(0x4b3a28), ballast = lam(0x6d665a);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(260, 0.3, 4.2), ballast); bed.position.set(0, heightAt(0, z) + 0.05, z); this.root.add(bed);
    for (const s of [-0.72, 0.72]) this.add(new THREE.Mesh(new THREE.BoxGeometry(260, 0.12, 0.12), steel), 0, heightAt(0, z) + 0.3, z + s);
    const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.12, 2.6), wood, 200);
    for (let i = 0; i < 200; i++) { const x = -130 + i * 1.3; sl.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, heightAt(x, z) + 0.22, z)); }
    this.root.add(sl);
    // The engine and a train of ammunition wagons.
    const black = lam(0x232323), red = lam(0x5a2a22), grey = lam(0x55574f);
    const E = new THREE.Group();
    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 7, 12), black); boiler.rotation.z = Math.PI / 2; boiler.position.set(0, 2.2, 0); E.add(boiler);
    E.add(this.add(new THREE.Mesh(new THREE.BoxGeometry(3, 3, 2.9), black), -4.6, 2.6, 0, 0, E));
    E.add(this.add(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 1.4, 8), black), 2.6, 3.7, 0, 0, E));
    E.add(this.add(new THREE.Mesh(new THREE.BoxGeometry(10, 0.7, 2.6), grey), -1, 0.95, 0, 0, E));
    for (let i = 0; i < 4; i++) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.2, 12), red); w.rotation.x = Math.PI / 2; for (const s of [-1, 1]) { const ww = w.clone(); ww.position.set(-3.5 + i * 2.3, 0.8, s * 1.2); E.add(ww); } }
    E.position.set(-24, heightAt(-24, z) + 0.3, z); this.root.add(E);
    this.point(-22, z - 2.6, 'the engine', E);
    const wagons = [];
    for (let i = 0; i < 4; i++) {
      const W = new THREE.Group();
      W.add(this.add(new THREE.Mesh(new THREE.BoxGeometry(8, 2.6, 2.7), i % 2 ? red : grey), 0, 2.2, 0, 0, W));
      W.add(this.add(new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.25, 2.9), black), 0, 3.55, 0, 0, W));
      W.position.set(-12 + i * 9, heightAt(-12 + i * 9, z) + 0.3, z); this.root.add(W);
      wagons.push(W);
    }
    this.point(-3, z - 2.6, 'the ammunition train', wagons[1]);
    this.point(30, z - 2.4, 'the points', null);
    // A water tower and a platform.
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 3, 12), lam(0x4a4a44)); tank.position.set(-58, heightAt(-58, 46) + 7, 46); this.root.add(tank);
    for (const [dx, dz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) this.add(new THREE.Mesh(new THREE.BoxGeometry(0.25, 5.5, 0.25), wood), -58 + dx, heightAt(-58, 46) + 2.75, 46 + dz);
    this.add(new THREE.Mesh(new THREE.BoxGeometry(40, 0.8, 4), lam(0x8a8476)), 20, heightAt(20, z + 4.5) + 0.4, z + 4.5);
  }

  build_depot() {
    const box = lam(0x5b4a30), box2 = lam(0x4e5434), drum = lam(0x5a5f3a), net = lam(0x4f5a3a, { transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    const spots = [[-36, 30, 'the shell dump'], [-10, 38, 'the small-arms stack'], [16, 32, 'the fuel drums'], [42, 40, 'the mortar bombs']];
    for (const [x, z, name] of spots) {
      const S = new THREE.Group();
      const fuel = /fuel/.test(name);
      for (let i = 0; i < 18; i++) {
        const m = fuel ? new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.88, 8), drum) : new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.5), i % 3 ? box : box2);
        S.add(this.add(m, (i % 4) * (fuel ? 0.65 : 0.95) - 1.4, (fuel ? 0.44 : 0.18) + Math.floor(i / 12) * (fuel ? 0.88 : 0.36), Math.floor((i % 12) / 4) * 0.6 - 0.6, 0, S));
      }
      const n = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 4.5, 3, 3), net); n.rotation.x = -Math.PI / 2; n.position.y = 1.6; S.add(n);
      S.position.set(x, heightAt(x, z), z); S.rotation.y = (this.rng() - 0.5) * 0.6; this.root.add(S);
      this.point(x, z - 2.4, name, S);
    }
  }

  /** False where the set piece stands (no trees there). */
  clearOf(x, z) {
    switch (this.kind) {
      case 'railway': return !(z > 30 && z < 50 && (Math.abs(z - 36) < 6 || Math.hypot(x + 58, z - 46) < 5 || (x > -2 && x < 42 && z < 43)));
      case 'airfield': return !(z > 32 && z < 72 && Math.abs(x) < 90);
      case 'depot': return !this.points.some((p) => Math.hypot(x - p.pos.x, z - p.pos.z - 2.4) < 6);
      case 'pass': return Math.abs(x - (13 + Math.sin(z * 0.02) * 4)) > 4.5;
      default: return true;
    }
  }

  // ---------------------------------------------------------------- the sappers

  /** A charge-carrier's goal: the standing part of the objective nearest his line of advance. */
  pick(e) {
    let best = null, bd = Infinity;
    for (const p of this.points) {
      if (!p.alive) continue;
      // One that already has a charge burning on it is left to that.
      const taken = this.charges.some((c) => c.point === p && !c.cut && !c.done);
      const d = Math.abs(p.pos.x - e.pos.x) + Math.random() * 25 + (taken ? 500 : 0);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  /** A charge already burning on it. */
  taken(p) { return this.charges.some((c) => c.point === p && !c.cut && !c.done); }

  /** Where he runs next: through a gap in our line first if the objective is behind it. */
  waypoint(e) {
    if (!e.sapPoint || !e.sapPoint.alive) e.sapPoint = this.pick(e);
    const p = e.sapPoint;
    if (!p) return null;
    if (p.pos.z > -4 && e.pos.z < -6) {
      // The gaps either side of each nest, nearest the way he's going.
      if (!e.sapGap) {
        const xs = STATION_SITES.map((s) => s.x).sort((a, b) => a - b), gaps = [];
        for (let i = 0; i < xs.length - 1; i++) gaps.push((xs[i] + xs[i + 1]) / 2);
        gaps.push(xs[0] - 14, xs[xs.length - 1] + 14);
        const want = (e.pos.x + p.pos.x) / 2;
        const gx = gaps.sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0] + (Math.random() - 0.5) * 5;
        e.sapGap = new THREE.Vector3(gx, 0, -1);
      }
      return e.sapGap;
    }
    return p.pos;
  }

  /** He's there: a charge goes down with a burning fuse. */
  plant(e) {
    const p = e.sapPoint, g = this.game;
    if (!p || !p.alive) return;
    const mesh = new THREE.Group();
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.22), lam(0x6b5a3a)); bag.position.y = 0.1; mesh.add(bag);
    mesh.position.set(e.pos.x, heightAt(e.pos.x, e.pos.z), e.pos.z);
    g.scene.add(mesh);
    const c = { pos: mesh.position.clone().setY(mesh.position.y + 0.15), mesh, point: p, fuse: 7 + Math.random() * 3, spark: 0 };
    this.charges.push(c);
    g.hud.banner('CHARGE PLANTED', 1.6);
    g.notify(`Charge on ${p.name}! Shoot it to cut the fuse`, 'bad');
    g.radio.sayNow('Able One', `They've put a charge on ${p.name}!`, 'bad', 7);
  }

  /** One of them got through the pass and away down the road. */
  escape(e) {
    const g = this.game;
    e.alive = false; g.scene.remove(e.rig.root);
    this.through++;
    const left = this.info.lose - this.through;
    if (left <= 0) return this.fail(`They broke through ${this.info.name}`);
    g.notify(left === 1 ? 'Another one through the pass: one more and it\'s lost' : `One of them through the pass: ${left} more and it's lost`, 'bad');
    if (this.through === 1 || left <= 2) g.radio.sayNow('Command', left <= 2 ? `Able One, they're getting through behind you. Close that gap!` : 'Able One, we have enemy on the road behind you. Hold the pass!', 'bad', 7);
  }

  /** A round into the ground or the kit near a burning charge: the fuse is cut. */
  shot(p) {
    for (const c of this.charges) {
      if (c.cut || c.pos.distanceToSquared(p) > 0.9 * 0.9) continue;
      c.cut = true;
      this.game.particles.dirt(c.pos);
      this.game.hud.popup('FUSE CUT');
      this.game.score += 200;
      return true;
    }
    return false;
  }

  blow(c) {
    const g = this.game, p = c.point;
    g.scene.remove(c.mesh);
    g.explode(c.pos.clone(), 5.5, 11);
    if (!p.alive) return;
    p.alive = false; this.hits++;
    // What's left of it: blackened, knocked askew and burning.
    if (p.group) {
      p.group.traverse((o) => { if (o.isMesh) { this.spoilt.push([o, o.material]); o.material = o.material.clone(); o.material.color.multiplyScalar(0.35); } });
      this.tilted.push([p.group, p.group.rotation.x, p.group.rotation.z]);
      p.group.rotation.z += (Math.random() - 0.5) * 0.25; p.group.rotation.x += (Math.random() - 0.5) * 0.15;
    }
    if (p.gun) { const G = this.game.ourLine.guns; const i = G.indexOf(p.gun); if (i >= 0) { G.splice(i, 1); this.lostGuns.push(p.gun); } }
    g.addFire(p.pos.clone().setY(p.pos.y + 0.6), Infinity, this.kind === 'depot' || /fuel|ammunition/.test(p.name) ? 1.4 : 0.9);
    // Ammunition and fuel go up in a string of blasts.
    if (/fuel|ammunition|shell|mortar|small-arms/.test(p.name)) for (let i = 1; i <= 3; i++) this.later.push({ t: i * (0.35 + Math.random() * 0.4), pos: p.pos.clone().add(_v.set((Math.random() - 0.5) * 4, 0.5, (Math.random() - 0.5) * 4)) });
    const left = this.info.lose - this.hits;
    g.hud.banner(`${this.info.title} HIT`, 2);
    if (left <= 0) return this.fail(`They blew ${this.info.name}`);
    g.notify(left === 1 ? `They blew ${p.name}. One more and ${this.info.name} is lost` : `They blew ${p.name}. ${left} more and ${this.info.name} is lost`, 'bad');
    g.radio.sayNow('Command', `Able One, ${p.name} is gone. Don't let them near ${this.info.name} again!`, 'bad', 7);
  }

  fail(why) {
    const g = this.game;
    if (this.lost || g.over) return;
    this.lost = true;
    g.lossReason = why;
    g.hud.banner(`${this.info.title} LOST`, 3);
    g.radio.sayNow('Command', `Able One, ${this.info.name} is lost. Pull back, pull back`, 'bad', 9);
    g.gameOver();
  }

  update(dt) {
    if (!this.kind) return;
    const g = this.game;
    for (const c of this.charges) {
      if (c.cut || c.done) continue;
      c.fuse -= dt;
      // The fuse fizzing: sparks and a thread of smoke.
      if ((c.spark -= dt) <= 0) {
        c.spark = 0.05;
        g.particles.fire.spawn(c.pos, { x: (Math.random() - 0.5) * 1.2, y: 0.8 + Math.random(), z: (Math.random() - 0.5) * 1.2 }, 0.04, 0xffd070, 0.18);
        if (Math.random() < 0.3) g.particles.smoke.spawn(c.pos, { x: 0, y: 0.6, z: 0 }, 0.05, 0xb0aca0, 0.8);
      }
      if (c.fuse <= 0) { c.done = true; this.blow(c); }
    }
    this.charges = this.charges.filter((c) => !c.done);
    for (const L of this.later) if ((L.t -= dt) <= 0) { L.done = true; g.explode(L.pos, 3.5, 6); }
    this.later = this.later.filter((L) => !L.done);
    // The windsock swings round with the wind and fills as it freshens.
    if (this.sock) {
      const W = g.wind, s = Math.min(1, Math.hypot(W.x, W.z) / 1.6);
      this.sock.rotation.set(0, Math.atan2(W.x, W.z), -Math.PI / 2 * (0.35 + 0.6 * s));
      this.sock.rotation.order = 'YZX';
    }
  }

  /** For the minimap: the parts still standing and the charges burning. */
  marks() { return { points: this.points, charges: this.charges.filter((c) => !c.cut && !c.done) }; }
}
