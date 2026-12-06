import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { heightAt, mulberry32, STATION_SITES } from './terrain.js';

const lam = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });

export const WIRE_LINES = [-28, -55];

export function createEnvironment(scene, world, groundMaterial) {
  const props = []; // meshes bullets can hit
  const rng = mulberry32(42);

  // Overcast late-afternoon sky.
  scene.background = new THREE.Color(0x9aa6a8);
  scene.fog = new THREE.Fog(0x9aa6a8, 70, 280);
  const hemi = new THREE.HemisphereLight(0xd8dccf, 0x4a4433, 1.4);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe2b8, 1.6);
  sun.position.set(-40, 60, -30);
  scene.add(sun);

  // Smoke columns on the horizon.
  const smokeMat = new THREE.MeshLambertMaterial({ color: 0x3b3a38, transparent: true, opacity: 0.35, flatShading: true, depthWrite: false });
  const smokeGeo = new THREE.IcosahedronGeometry(1, 0);
  const smokes = [];
  for (let s = 0; s < 4; s++) {
    const bx = (rng() - 0.5) * 220, bz = -190 - rng() * 30;
    for (let k = 0; k < 9; k++) {
      const m = new THREE.Mesh(smokeGeo, smokeMat);
      const sc = 3 + k * 1.3;
      m.scale.setScalar(sc);
      m.position.set(bx + k * k * 0.35 + (rng() - 0.5) * 3, heightAt(bx, bz) + k * 4.5, bz + (rng() - 0.5) * 3);
      m.scale.multiplyScalar(0.8 + rng() * 0.5);
      m.userData = { base: m.position.clone(), k };
      scene.add(m); smokes.push(m);
    }
  }

  // ---- defensive nests: a ring of sandbags in front of each gun, ammo crates beside it
  const bagGeo = new THREE.BoxGeometry(0.6, 0.19, 0.34);
  bagGeo.translate(0, 0.095, 0);
  const bagMat = lam(0x8c7b55);
  const crateMat = lam(0x5d5a35);
  const crateGeo = new THREE.BoxGeometry(0.5, 0.25, 0.3);
  // One instanced draw call for all the bags, one for all the crates.
  const bags = new THREE.InstancedMesh(bagGeo, bagMat, STATION_SITES.length * 28);
  const crates = new THREE.InstancedMesh(crateGeo, crateMat, STATION_SITES.length * 3);
  const tmp = new THREE.Object3D();
  let nb = 0, nc = 0;
  for (const st of STATION_SITES) {
    const g0 = heightAt(st.x, st.z);
    const cf = Math.cos(st.facing), sf = Math.sin(st.facing);
    // Local (lx, lz) around the gun, rotated to the nest's facing.
    const put = (lx, ly, lz) => tmp.position.set(st.x + lx * cf + lz * sf, g0 + ly, st.z - lx * sf + lz * cf);
    for (let layer = 0; layer < 2; layer++) {
      const n = 14;
      for (let i = 0; i < n; i++) {
        const ang = Math.PI + (i / (n - 1) - 0.5) * Math.PI * 1.15 + (layer % 2) * 0.08;
        const R = 1.55;
        put(Math.sin(ang) * R, -0.02 + layer * 0.18, Math.cos(ang) * R - 0.2);
        tmp.rotation.set(0, ang + st.facing + Math.PI / 2 + (rng() - 0.5) * 0.15, 0);
        tmp.scale.set(1, 1 + (rng() - 0.5) * 0.2, 1);
        tmp.updateMatrix(); bags.setMatrixAt(nb++, tmp.matrix);
      }
    }
    for (let i = 0; i < 3; i++) {
      put(0.9 + i * 0.1, 0.12 + i * 0.25, 0.4 - i * 0.05);
      tmp.rotation.set(0, 0.3 * i + st.facing, 0); tmp.scale.set(1, 1, 1);
      tmp.updateMatrix(); crates.setMatrixAt(nc++, tmp.matrix);
    }
  }
  scene.add(bags, crates);

  // ---- obstacles on the field
  const addStaticBox = (pos, half, quat) => {
    const b = new CANNON.Body({ mass: 0, material: groundMaterial });
    b.addShape(new CANNON.Box(new CANNON.Vec3(half.x, half.y, half.z)));
    b.position.set(pos.x, pos.y, pos.z);
    if (quat) b.quaternion.set(quat.x, quat.y, quat.z, quat.w);
    world.addBody(b);
  };

  // Czech hedgehogs.
  const steel = lam(0x3d3b37);
  const beamGeo = new THREE.BoxGeometry(0.16, 2.2, 0.16);
  for (let i = 0; i < 22; i++) {
    const x = (rng() - 0.5) * 120, z = -20 - rng() * 120;
    const g = new THREE.Group();
    for (const [rx, rz] of [[0, 0.95], [0, -0.95], [0.95, 0]]) {
      const b = new THREE.Mesh(beamGeo, steel);
      b.rotation.set(rx, 0, rz);
      g.add(b);
    }
    g.position.set(x, heightAt(x, z) + 0.55, z);
    g.rotation.y = rng() * Math.PI;
    scene.add(g);
    g.children.forEach((c) => props.push(c));
    addStaticBox({ x, y: g.position.y, z }, { x: 0.7, y: 0.55, z: 0.7 });
  }

  // Barbed wire lines (posts + sagging wire).
  const postGeo = new THREE.BoxGeometry(0.08, 1.1, 0.08);
  postGeo.translate(0, 0.55, 0);
  const wood = lam(0x4e3b26);
  const wireMat = new THREE.LineBasicMaterial({ color: 0x2a2a2a });
  for (const lineZ of WIRE_LINES) {
    const pts = [];
    for (let x = -60; x <= 60; x += 3.5) {
      if (rng() < 0.12) { pushWire(); continue; }
      const z = lineZ + (rng() - 0.5) * 3;
      const p = new THREE.Mesh(postGeo, wood);
      const y = heightAt(x, z);
      p.position.set(x, y, z);
      p.rotation.z = (rng() - 0.5) * 0.3;
      scene.add(p);
      pts.push(new THREE.Vector3(x, y + 0.9, z), new THREE.Vector3(x + 1.75, heightAt(x + 1.75, z) + 0.55, z));
      pts.push(new THREE.Vector3(x, y + 0.45, z));
    }
    pushWire();
    function pushWire() {
      if (pts.length > 3) {
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        scene.add(new THREE.Line(geo, wireMat));
      }
      pts.length = 0;
    }
  }

  // Low-poly trees, many shattered by shellfire.
  const trunkMat = lam(0x3f3122), leafMat = lam(0x3d4f26);
  const trunkGeo = new THREE.CylinderGeometry(0.15, 0.3, 1, 5);
  trunkGeo.translate(0, 0.5, 0);
  const leafGeo = new THREE.IcosahedronGeometry(1.6, 0);
  for (let i = 0; i < 70; i++) {
    let x = (rng() - 0.5) * 260, z = -30 - rng() * 190;
    if (Math.abs(x) < 50 && z > -150) x += Math.sign(x || 1) * 55;
    const y = heightAt(x, z);
    const h = 3 + rng() * 6;
    const t = new THREE.Mesh(trunkGeo, trunkMat);
    t.scale.set(1, h, 1);
    t.position.set(x, y, z);
    t.rotation.z = (rng() - 0.5) * 0.2;
    scene.add(t); props.push(t);
    if (rng() < 0.55) {
      const l = new THREE.Mesh(leafGeo, leafMat);
      l.position.set(x, y + h + 0.6, z);
      l.scale.set(1.3, 1.6 + rng(), 1.3);
      scene.add(l);
    }
  }

  // Ruined farmhouses: broken walls.
  const stone = lam(0x8a8478), roof = lam(0x5b3a2c);
  const houses = [[-45, -95], [38, -120], [-20, -160], [60, -70]];
  for (const [hx, hz] of houses) {
    const y = heightAt(hx, hz);
    const g = new THREE.Group();
    const walls = [
      [0, -3, 8, 0.5, 0], [0, 3, 8, 0.5, 0], [-4, 0, 6, 0.5, Math.PI / 2], [4, 0, 6, 0.5, Math.PI / 2],
    ];
    for (const [wx, wz, len, th, ry] of walls) {
      const segs = 4;
      for (let s = 0; s < segs; s++) {
        const height = 1.2 + rng() * 3.2;
        const m = new THREE.Mesh(new THREE.BoxGeometry(len / segs, height, th), stone);
        const off = (s - (segs - 1) / 2) * (len / segs);
        m.position.set(wx + Math.cos(ry) * off, height / 2 - 0.3, wz - Math.sin(ry) * off);
        m.rotation.y = ry;
        g.add(m);
      }
    }
    const r = new THREE.Mesh(new THREE.BoxGeometry(5, 0.2, 4), roof);
    r.position.set(1.5, 1.2, 1.5); r.rotation.set(0.5, 0.2, 0.3);
    g.add(r);
    g.position.set(hx, y, hz);
    g.rotation.y = rng() * Math.PI;
    scene.add(g);
    g.updateMatrixWorld(true);
    g.children.forEach((c) => {
      props.push(c);
      const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
      c.matrixWorld.decompose(p, q, s);
      const gp = c.geometry.parameters;
      addStaticBox(p, { x: gp.width / 2, y: gp.height / 2, z: gp.depth / 2 }, q);
    });
  }

  // Burning tank wrecks: permanent fires that keep the field smoky.
  const wrecks = [];
  const hullMat = lam(0x3b3d33), trackMat = lam(0x2a2826);
  for (const [wx, wz, ry, tilt] of [[-32, -72, 0.6, 0.12], [27, -46, -0.9, -0.08], [55, -105, 2.2, 0.2]]) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 5), hullMat); hull.position.y = 0.85; g.add(hull);
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 1.2), hullMat); glacis.position.set(0, 1.05, 2.4); glacis.rotation.x = 0.6; g.add(glacis);
    for (const side of [-1, 1]) {
      const tr = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 5.3), trackMat); tr.position.set(side * 1.5, 0.45, 0); g.add(tr);
    }
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.05, 0.7, 7), hullMat);
    turret.position.set(0.3, 1.6, -0.3); turret.rotation.z = 0.35; g.add(turret);
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 6), trackMat);
    gun.rotation.x = Math.PI / 2 - 0.25; gun.position.set(0.3, 1.9, 1.2); g.add(gun);
    g.position.set(wx, heightAt(wx, wz) - 0.2, wz);
    g.rotation.set(tilt, ry, tilt * 0.5);
    scene.add(g);
    g.updateMatrixWorld(true);
    for (const c of g.children) props.push(c);
    const q = new THREE.Quaternion().setFromEuler(g.rotation);
    addStaticBox({ x: wx, y: g.position.y + 0.9, z: wz }, { x: 1.7, y: 0.9, z: 2.6 }, q);
    wrecks.push(new THREE.Vector3(wx + 0.3, g.position.y + 1.9, wz - 0.3));
  }

  return {
    props, wrecks, hemi, sun, smokeMat,
    update(t) {
      for (const m of smokes) {
        m.position.x = m.userData.base.x + Math.sin(t * 0.3 + m.userData.k * 0.7) * 0.8;
        m.rotation.y = t * 0.05 + m.userData.k;
      }
    },
  };
}
