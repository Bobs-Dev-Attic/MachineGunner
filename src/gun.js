import * as THREE from 'three';

const M = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });

/** Low-poly belt-fed machine gun on a pintle mount; camera sits behind it. */
export function buildGun() {
  const g = new THREE.Group();
  const dark = M(0x232323), steel = M(0x3a3a3a), wood = M(0x5b3d22), brass = M(0xb18b34);
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m;
  };
  add(new THREE.BoxGeometry(0.1, 0.11, 0.42), dark, 0, 0, -0.05);                      // receiver
  add(new THREE.BoxGeometry(0.11, 0.04, 0.3), steel, 0, 0.07, -0.05);                   // feed cover
  const jacketMat = M(0x232323);
  const jacket = add(new THREE.CylinderGeometry(0.035, 0.035, 0.55, 7), jacketMat, 0, 0.01, -0.53, Math.PI / 2);
  // cooling holes as dark rings
  for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(0.038, 0.038, 0.02, 7), steel, 0, 0.01, -0.33 - i * 0.09, Math.PI / 2);
  add(new THREE.CylinderGeometry(0.014, 0.014, 0.12, 6), dark, 0, 0.01, -0.86, Math.PI / 2); // muzzle
  add(new THREE.CylinderGeometry(0.03, 0.022, 0.06, 6), dark, 0, 0.01, -0.82, Math.PI / 2);   // booster
  add(new THREE.BoxGeometry(0.07, 0.1, 0.3), wood, 0, -0.035, 0.27, 0.12);              // stock
  add(new THREE.BoxGeometry(0.04, 0.12, 0.05), wood, 0, -0.1, 0.07, 0.35);              // grip
  add(new THREE.BoxGeometry(0.005, 0.04, 0.005), dark, 0, 0.1, -0.75);                  // front sight
  add(new THREE.BoxGeometry(0.03, 0.025, 0.01), dark, 0, 0.1, 0.06);                    // rear sight
  // Bipod legs folded under the jacket.
  add(new THREE.BoxGeometry(0.015, 0.015, 0.3), steel, 0.03, -0.04, -0.6, 0.1);
  add(new THREE.BoxGeometry(0.015, 0.015, 0.3), steel, -0.03, -0.04, -0.6, 0.1);
  // Ammo belt hanging to the left.
  const belt = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.07), brass);
    r.position.set(-0.07 - i * 0.012, 0.02 - i * 0.03 - i * i * 0.003, -0.07);
    r.rotation.z = -0.5 - i * 0.05;
    belt.add(r);
  }
  g.add(belt);
  // Mount post
  add(new THREE.CylinderGeometry(0.025, 0.03, 0.5, 6), steel, 0, -0.3, -0.25);

  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.01, -0.93); g.add(muzzle);
  const ejector = new THREE.Object3D(); ejector.position.set(0.06, 0, -0.05); g.add(ejector);

  // Muzzle flash: two crossed star cards.
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false });
  const flash = new THREE.Group();
  const fg = new THREE.CircleGeometry(0.12, 5);
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(fg, flashMat);
    f.rotation.set(i === 0 ? 0 : Math.PI / 2, i === 2 ? Math.PI / 2 : 0, 0);
    if (i) f.scale.set(0.6, 2.2, 1), f.position.z = -0.12;
    flash.add(f);
  }
  flash.position.copy(muzzle.position);
  flash.visible = false;
  g.add(flash);

  const light = new THREE.PointLight(0xffb060, 0, 9, 2);
  light.position.copy(muzzle.position);
  g.add(light);

  return { group: g, muzzle, ejector, flash, light, jacket, belt, heatMat: jacketMat };
}
