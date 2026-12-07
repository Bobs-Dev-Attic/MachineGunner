import * as THREE from 'three';

const M = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
const additive = (color, opacity = 1) => new THREE.MeshBasicMaterial({
  color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
});

const BELT_ROUNDS = 26;
const BELT_PITCH = 0.019; // spacing between rounds along the belt (m)

/** Low-poly belt-fed machine gun on a pintle mount; camera sits behind it. */
export function buildGun() {
  const g = new THREE.Group();
  const dark = M(0x232323), steel = M(0x3a3a3a), wood = M(0x5b3d22), olive = M(0x4a4c30);
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = g) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m;
  };
  add(new THREE.BoxGeometry(0.1, 0.11, 0.42), dark, 0, 0, -0.05);                      // receiver
  // Feed cover: hinged at its front edge so the rear swings up to lay a new belt in.
  const cover = new THREE.Group(); cover.position.set(0, 0.07, -0.2); g.add(cover);
  add(new THREE.BoxGeometry(0.11, 0.04, 0.3), steel, 0, 0, 0.15, 0, 0, 0, cover);
  add(new THREE.BoxGeometry(0.03, 0.025, 0.04), dark, 0, 0.002, 0.31, 0, 0, 0, cover);  // latch tab
  add(new THREE.CylinderGeometry(0.012, 0.012, 0.115, 6), dark, 0, 0, 0, 0, 0, Math.PI / 2, cover); // hinge pin
  // Inside, seen only with the cover up: the feed pawls and the top of the bolt.
  add(new THREE.BoxGeometry(0.08, 0.012, 0.16), M(0x8a8478), 0, 0.058, -0.06);
  add(new THREE.BoxGeometry(0.02, 0.02, 0.05), steel, 0.02, 0.07, -0.1);
  add(new THREE.BoxGeometry(0.06, 0.03, 0.07), steel, -0.075, 0.035, -0.1);             // feed tray (left)
  const jacketMat = M(0x232323);
  const jacket = add(new THREE.CylinderGeometry(0.035, 0.035, 0.55, 7), jacketMat, 0, 0.01, -0.53, Math.PI / 2);
  // Cooling holes as rings; their positions are also where heat smoke rises from.
  const vents = [];
  for (let i = 0; i < 5; i++) {
    add(new THREE.CylinderGeometry(0.038, 0.038, 0.02, 7), steel, 0, 0.01, -0.33 - i * 0.09, Math.PI / 2);
    const v = new THREE.Object3D(); v.position.set(0, 0.045, -0.33 - i * 0.09); g.add(v); vents.push(v);
  }
  add(new THREE.CylinderGeometry(0.014, 0.014, 0.12, 6), dark, 0, 0.01, -0.86, Math.PI / 2); // muzzle
  add(new THREE.CylinderGeometry(0.03, 0.022, 0.06, 6), dark, 0, 0.01, -0.82, Math.PI / 2);   // booster
  add(new THREE.BoxGeometry(0.07, 0.1, 0.3), wood, 0, -0.035, 0.27, 0.12);              // stock
  add(new THREE.BoxGeometry(0.04, 0.12, 0.05), wood, 0, -0.1, 0.07, 0.35);              // grip
  add(new THREE.BoxGeometry(0.005, 0.04, 0.005), dark, 0, 0.1, -0.75);                  // front sight
  add(new THREE.BoxGeometry(0.03, 0.025, 0.01), dark, 0, 0.1, 0.06);                    // rear sight
  add(new THREE.BoxGeometry(0.015, 0.015, 0.3), steel, 0.03, -0.04, -0.6, 0.1);         // bipod legs
  add(new THREE.BoxGeometry(0.015, 0.015, 0.3), steel, -0.03, -0.04, -0.6, 0.1);
  add(new THREE.CylinderGeometry(0.025, 0.03, 0.5, 6), steel, 0, -0.3, -0.25);          // mount post

  // Cocking handle on the right: slides back with each shot.
  const bolt = add(new THREE.BoxGeometry(0.03, 0.02, 0.035), steel, 0.065, 0.01, -0.12);
  // Ammo box hanging on the left, the belt runs from it up into the feed tray.
  const ammoBox = add(new THREE.BoxGeometry(0.1, 0.16, 0.22), olive, -0.27, -0.38, -0.08);
  add(new THREE.BoxGeometry(0.02, 0.03, 0.12), steel, -0.27, -0.285, -0.08);

  // ---- belt: instanced cartridges, tips and links following a sagging curve
  const caseGeo = new THREE.CylinderGeometry(0.0065, 0.0065, 0.058, 6); caseGeo.rotateX(Math.PI / 2);
  const tipGeo = new THREE.ConeGeometry(0.0063, 0.024, 6); tipGeo.rotateX(-Math.PI / 2); tipGeo.translate(0, 0, -0.04);
  const linkGeo = new THREE.BoxGeometry(0.02, 0.016, 0.012); linkGeo.translate(0, 0, 0.012);
  const mk = (geo, color) => {
    const im = new THREE.InstancedMesh(geo, M(color), BELT_ROUNDS);
    im.frustumCulled = false; g.add(im); return im;
  };
  const beltCases = mk(caseGeo, 0xb8903a), beltTips = mk(tipGeo, 0xa4643a), beltLinks = mk(linkGeo, 0x2a2a2a);
  const restPts = [
    new THREE.Vector3(-0.03, 0.035, -0.1),   // inside the receiver (hidden)
    new THREE.Vector3(-0.1, 0.04, -0.1),     // feed tray
    new THREE.Vector3(-0.17, 0.0, -0.095),
    new THREE.Vector3(-0.22, -0.1, -0.09),
    new THREE.Vector3(-0.255, -0.2, -0.085),
    new THREE.Vector3(-0.27, -0.3, -0.08),   // into the ammo box
  ];
  const curve = new THREE.CatmullRomCurve3(restPts.map((p) => p.clone()));
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _t = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
  const _z = new THREE.Vector3(0, 0, 1), _e = new THREE.Euler();

  /**
   * feed: 0..n, how far the belt still has to slide toward the feed (in rounds).
   * sway: Vector2 swing of the hanging part; ammo hides the tail as the belt runs out.
   */
  function updateBelt(feed, sway, ammo, jitter) {
    for (let i = 2; i < restPts.length; i++) {
      const w = (i - 1) / (restPts.length - 1); // free end swings most
      const p = curve.points[i];
      p.copy(restPts[i]);
      p.x += sway.x * w + (Math.random() - 0.5) * jitter * w;
      p.z += sway.y * w + (Math.random() - 0.5) * jitter * w;
      p.y += Math.abs(sway.x) * w * 0.3;
    }
    curve.updateArcLengths();
    const L = curve.getLength();
    const n = Math.min(BELT_ROUNDS, ammo);
    let k = 0;
    for (let i = 0; i < n; i++) {
      const s = (i + 0.5 + feed) * BELT_PITCH;
      if (s > L) break;
      const u = s / L;
      curve.getPointAt(u, _p);
      curve.getTangentAt(u, _t);
      // Cartridges stay parallel to the barrel; roll them to follow the belt's curve.
      _q.setFromEuler(_e.set(0, 0, Math.atan2(_t.y, _t.x)));
      _m.compose(_p, _q, _one);
      beltCases.setMatrixAt(k, _m); beltTips.setMatrixAt(k, _m); beltLinks.setMatrixAt(k, _m);
      k++;
    }
    for (const im of [beltCases, beltTips, beltLinks]) { im.count = k; im.instanceMatrix.needsUpdate = true; }
    void _z;
  }

  // ---- muzzle flash: forward cone, star cards and side prongs (additive)
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.01, -0.93); g.add(muzzle);
  const ejector = new THREE.Object3D(); ejector.position.set(0.06, 0, -0.05); g.add(ejector);
  const flash = new THREE.Group();
  flash.position.copy(muzzle.position);
  const coreMat = additive(0xfff2c0), outerMat = additive(0xff9a30, 0.85);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.38, 6, 1, true), outerMat);
  cone.rotation.x = -Math.PI / 2; cone.position.z = -0.19; flash.add(cone);
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.2, 5, 1, true), coreMat);
  core.rotation.x = -Math.PI / 2; core.position.z = -0.1; flash.add(core);
  const star = new THREE.Mesh(new THREE.CircleGeometry(0.11, 5), outerMat); flash.add(star);
  const prongs = [];
  const prongGeo = new THREE.PlaneGeometry(0.035, 0.22); prongGeo.translate(0, 0.11, 0);
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(prongGeo, coreMat);
    p.rotation.z = (i / 4) * Math.PI * 2 + Math.PI / 4;
    flash.add(p); prongs.push(p);
  }
  flash.visible = false;
  g.add(flash);

  function showFlash() {
    flash.visible = true;
    flash.rotation.z = Math.random() * Math.PI;
    const s = 0.75 + Math.random() * 0.6;
    flash.scale.set(s, s, 0.6 + Math.random() * 0.9);
    star.visible = Math.random() < 0.7;
    star.scale.setScalar(0.6 + Math.random() * 0.8);
    for (const p of prongs) { p.visible = Math.random() < 0.75; p.scale.y = 0.4 + Math.random() * 1.2; }
    core.scale.set(1, 0.6 + Math.random() * 0.8, 1);
  }

  const light = new THREE.PointLight(0xffb060, 0, 9, 2);
  light.position.copy(muzzle.position);
  g.add(light);

  /** Cover open amount 0..1 (eased toward `target`), and the barrel's after-firing smoke.
   *  `smoke` (0..1+) is how much the barrel has been worked lately; `emit(pos, k)` spawns a wisp. */
  let coverOpen = 0, wispAcc = 0, plumeAcc = 0, plumeT = Math.random() * 10;
  const _wp = new THREE.Vector3();
  const tick = (dt, coverTarget, smoke, emit) => {
    const k = coverTarget > coverOpen ? 9 : 14; // pops up, snaps shut
    coverOpen += (coverTarget - coverOpen) * Math.min(1, dt * k);
    cover.rotation.x = -coverOpen * 1.25;
    if (smoke > 0.02 && emit) {
      wispAcc += dt * (1.5 + smoke * 7);
      while (wispAcc >= 1) {
        wispAcc--;
        const atMuzzle = Math.random() < 0.55;
        (atMuzzle ? muzzle : vents[(Math.random() * vents.length) | 0]).getWorldPosition(_wp);
        emit(_wp, Math.min(1, smoke), atMuzzle);
      }
    }
  };

  /** After a long burst the whole barrel smokes: a column rolls up off the jacket and the
   *  muzzle, curling as it rises. `load` (0..1.6) is how hard the barrel has been worked;
   *  `emit(pos, k, sx, sz)` spawns a puff with a sideways drift for the curl. */
  const plume = (dt, load, emit) => {
    if (load < 0.03) { plumeAcc = 0; return; }
    plumeT += dt;
    plumeAcc += dt * load * 26;
    while (plumeAcc >= 1) {
      plumeAcc--;
      (Math.random() < 0.3 ? muzzle : vents[(Math.random() * vents.length) | 0]).getWorldPosition(_wp);
      emit(_wp, Math.min(1.6, load), Math.sin(plumeT * 2.3) * 0.08, Math.cos(plumeT * 1.7) * 0.08);
    }
  };

  return {
    group: g, muzzle, ejector, flash, light, jacket, vents, bolt, ammoBox, cover, tick, plume,
    heatMat: jacketMat, updateBelt, showFlash, BELT_ROUNDS,
  };
}
