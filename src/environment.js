import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { heightAt, mulberry32, STATION_SITES, MAP } from './terrain.js';

const lam = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });

export const WIRE_LINES = [-28, -55];

// ---- shared tree pieces (each tree: a trunk bullets can hit + one merged foliage mesh)
const TREE = (() => {
  const trunk = new THREE.CylinderGeometry(0.15, 0.3, 1, 5); trunk.translate(0, 0.5, 0);
  const crown = new THREE.IcosahedronGeometry(1.6, 0);
  // Pine: three stacked cones in one geometry.
  const cones = [];
  for (let i = 0; i < 3; i++) {
    const c = new THREE.ConeGeometry(1.9 - i * 0.5, 2.6 - i * 0.4, 6);
    c.translate(0, 1.2 + i * 1.35, 0);
    cones.push(c);
  }
  const pine = mergeGeometries(cones);
  // Snow caps on the pine boughs.
  const caps = [];
  for (let i = 0; i < 3; i++) { const c = new THREE.ConeGeometry(1.35 - i * 0.38, 0.9, 6); c.translate(0, 2.2 + i * 1.35, 0); caps.push(c); }
  // Snowy pine: boughs and caps in one mesh, coloured per vertex (one draw call per tree).
  const paint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const pineSnow = mergeGeometries([...cones.map((c) => paint(c.clone(), 0x2c3d2a)), ...caps.map((c) => paint(c, 0xe6eaec))]);
  // Palm: a fan of drooping fronds.
  const fronds = [];
  for (let i = 0; i < 7; i++) {
    const f = new THREE.BoxGeometry(0.35, 0.05, 2.4);
    f.translate(0, 0, 1.2); f.rotateX(0.45); f.rotateY((i / 7) * Math.PI * 2);
    fronds.push(f);
  }
  const palm = mergeGeometries(fronds);
  return { trunk, crown, pine, pineSnow, palm };
})();

/**
 * Builds the map's scenery. Everything lives under one group and its static bodies are
 * tracked, so a new map can replace it cleanly (see dispose()).
 */
export function createEnvironment(scene, world, groundMaterial) {
  const root = new THREE.Group();
  scene.add(root);
  const bodies = [];
  const props = []; // meshes bullets can hit
  const rng = mulberry32(42 + MAP.seed);
  const kind = MAP.trees.kind;

  // Overcast late-afternoon sky (weather.js takes over every frame).
  scene.background = new THREE.Color(0x9aa6a8);
  scene.fog = new THREE.Fog(0x9aa6a8, 70, 280);
  const hemi = new THREE.HemisphereLight(0xd8dccf, 0x4a4433, 1.4);
  const sun = new THREE.DirectionalLight(0xffe2b8, 1.6);
  sun.position.set(-40, 60, -30);
  root.add(hemi, sun);

  // Smoke columns on the horizon.
  const smokeMat = new THREE.MeshLambertMaterial({ color: 0x3b3a38, transparent: true, opacity: 0.35, flatShading: true, depthWrite: false });
  const smokeGeo = new THREE.IcosahedronGeometry(1, 0);
  const smokes = [];
  for (let s = 0; s < 4; s++) {
    const bx = (rng() - 0.5) * 220, bz = -190 - rng() * 30;
    for (let k = 0; k < 9; k++) {
      const m = new THREE.Mesh(smokeGeo, smokeMat);
      m.scale.setScalar((3 + k * 1.3) * (0.8 + rng() * 0.5));
      m.position.set(bx + k * k * 0.35 + (rng() - 0.5) * 3, heightAt(bx, bz) + k * 4.5, bz + (rng() - 0.5) * 3);
      m.userData = { base: m.position.clone(), k };
      root.add(m); smokes.push(m);
    }
  }

  const addStaticBox = (pos, half, quat) => {
    const b = new CANNON.Body({ mass: 0, material: groundMaterial });
    b.addShape(new CANNON.Box(new CANNON.Vec3(half.x, half.y, half.z)));
    b.position.set(pos.x, pos.y, pos.z);
    if (quat) b.quaternion.set(quat.x, quat.y, quat.z, quat.w);
    world.addBody(b); bodies.push(b);
  };

  // ---- defensive nests: a ring of sandbags in front of each gun, ammo crates beside it.
  // Every bag is tracked: fire and blasts wear them away (game.js), and the crews rebuild between waves.
  const bagGeo = new THREE.BoxGeometry(0.6, 0.19, 0.34);
  bagGeo.translate(0, 0.095, 0);
  const sandy = MAP.id === 'forest' ? 0x9a8c6c : MAP.id === 'desert' ? 0xb49c6a : 0x8c7b55;
  const bags = new THREE.InstancedMesh(bagGeo, lam(sandy), STATION_SITES.length * 28);
  const crates = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.25, 0.3), lam(0x5d5a35), STATION_SITES.length * 3);
  const nestBags = [];
  const tmp = new THREE.Object3D();
  let nb = 0, nc = 0;
  STATION_SITES.forEach((st, si) => {
    const g0 = heightAt(st.x, st.z);
    const cf = Math.cos(st.facing), sf = Math.sin(st.facing);
    const put = (lx, ly, lz) => tmp.position.set(st.x + lx * cf + lz * sf, g0 + ly, st.z - lx * sf + lz * cf);
    for (let layer = 0; layer < 2; layer++) {
      const n = 14;
      for (let i = 0; i < n; i++) {
        const ang = Math.PI + (i / (n - 1) - 0.5) * Math.PI * 1.15 + (layer % 2) * 0.08;
        const R = 1.55;
        put(Math.sin(ang) * R, -0.02 + layer * 0.18, Math.cos(ang) * R - 0.2);
        tmp.rotation.set(0, ang + st.facing + Math.PI / 2 + (rng() - 0.5) * 0.15, 0);
        tmp.scale.set(1, 1 + (rng() - 0.5) * 0.2, 1);
        tmp.updateMatrix(); bags.setMatrixAt(nb, tmp.matrix);
        nestBags.push({ st: si, i: nb, layer, matrix: tmp.matrix.clone(), pos: tmp.position.clone(), hp: 10, alive: true });
        nb++;
      }
    }
    for (let i = 0; i < 3; i++) {
      put(0.9 + i * 0.1, 0.12 + i * 0.25, 0.4 - i * 0.05);
      tmp.rotation.set(0, 0.3 * i + st.facing, 0); tmp.scale.set(1, 1, 1);
      tmp.updateMatrix(); crates.setMatrixAt(nc++, tmp.matrix);
    }
  });
  root.add(bags, crates);

  // Czech hedgehogs.
  const steel = lam(0x3d3b37);
  const beamGeo = new THREE.BoxGeometry(0.16, 2.2, 0.16);
  for (let i = 0; i < MAP.hedgehogs; i++) {
    // On the bluffs map they stand where they were meant to: on the beach below.
    const beach = MAP.sea && !MAP.sea.river;
    const x = beach ? (rng() - 0.5) * 250 : (rng() - 0.5) * 120, z = beach ? 39 + rng() * 9 : -20 - rng() * 120;
    const g = new THREE.Group();
    for (const [rx, rz] of [[0, 0.95], [0, -0.95], [0.95, 0]]) {
      const b = new THREE.Mesh(beamGeo, steel);
      b.rotation.set(rx, 0, rz);
      g.add(b);
    }
    g.position.set(x, heightAt(x, z) + 0.55, z);
    g.rotation.y = rng() * Math.PI;
    root.add(g);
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
    const pushWire = () => {
      if (pts.length > 3) root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
      pts.length = 0;
    };
    for (let x = -60; x <= 60; x += 3.5) {
      if (rng() < 0.12) { pushWire(); continue; }
      const z = lineZ + (rng() - 0.5) * 3;
      const p = new THREE.Mesh(postGeo, wood);
      const y = heightAt(x, z);
      p.position.set(x, y, z);
      p.rotation.z = (rng() - 0.5) * 0.3;
      root.add(p);
      pts.push(new THREE.Vector3(x, y + 0.9, z), new THREE.Vector3(x + 1.75, heightAt(x + 1.75, z) + 0.55, z));
      pts.push(new THREE.Vector3(x, y + 0.45, z));
    }
    pushWire();
  }

  // ---- trees: standing ones can be shot up and blown down (game.js handles the damage).
  const trunkMat = lam(kind === 'palm' ? 0x6b5536 : kind === 'stump' ? 0x2c241b : 0x3f3122);
  const leafMat = lam(kind === 'pine' ? 0x2c3d2a : kind === 'palm' ? 0x56692c : 0x3d4f26);
  const snowMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const trees = [];
  const nearWire = (z) => WIRE_LINES.some((w) => Math.abs(z - w) < 3.5);
  for (let i = 0; i < MAP.trees.n; i++) {
    let x, z;
    if (rng() < MAP.trees.field) {
      // Out in no-man's land: cover that can be shot to splinters.
      x = (rng() - 0.5) * 110; z = -24 - rng() * 116;
      if (nearWire(z)) z -= 7;
      if (STATION_SITES.some((s) => Math.hypot(x - s.x, z - s.z) < 16)) continue;
    } else {
      x = (rng() - 0.5) * 260; z = -30 - rng() * 190;
      if (Math.abs(x) < 50 && z > -150) x += Math.sign(x || 1) * 55;
    }
    const y = heightAt(x, z);
    const h = kind === 'stump' ? 1.2 + rng() * 3.5 : kind === 'pine' ? 5 + rng() * 6 : kind === 'palm' ? 5 + rng() * 4 : 3 + rng() * 6;
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rng() * Math.PI * 2;
    const t = new THREE.Mesh(TREE.trunk, trunkMat);
    t.scale.set(kind === 'pine' ? 0.9 : 1, kind === 'pine' ? h * 0.45 : h, kind === 'pine' ? 0.9 : 1);
    group.add(t);
    if (kind === 'pine') {
      const snowy = MAP.id === 'forest';
      const f = new THREE.Mesh(snowy ? TREE.pineSnow : TREE.pine, snowy ? snowMat : leafMat); f.position.y = h * 0.2; f.scale.setScalar(h / 7); group.add(f);
    } else if (kind === 'palm') {
      t.rotation.z = 0.12; t.scale.x = t.scale.z = 0.7;
      const f = new THREE.Mesh(TREE.palm, leafMat); f.position.set(h * 0.12, h, 0); group.add(f);
    } else if (kind === 'broadleaf' && rng() < 0.55) {
      const l = new THREE.Mesh(TREE.crown, leafMat);
      l.position.y = h + 0.6; l.scale.set(1.3, 1.6 + rng(), 1.3);
      group.add(l);
    }
    const lean = (rng() - 0.5) * (kind === 'stump' ? 0.5 : 0.2);
    const tree = { group, trunk: t, h, hp: 30 + h * 9, alive: true, fall: null, lean, ph: rng() * 6, pos: group.position };
    t.userData.tree = tree;
    if (rng() < MAP.trees.fallen && kind !== 'palm') {
      // Already brought down by earlier shelling: a log on the ground.
      tree.alive = false;
      group.rotation.set(0, group.rotation.y, 1.45);
      group.position.y += 0.2;
    } else group.rotation.z = lean;
    root.add(group); props.push(t);
    trees.push(tree);
  }

  // ---- rocks / rubble: one instanced mesh, solid to bullets.
  if (MAP.rocks) {
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, lam(MAP.id === 'desert' ? 0x9c7f58 : MAP.id === 'town' || MAP.id === 'ruins' ? 0x77746c : 0x6a6a66), MAP.rocks);
    for (let i = 0; i < MAP.rocks; i++) {
      const x = (rng() - 0.5) * 130, z = -18 - rng() * 140;
      if (STATION_SITES.some((s) => Math.hypot(x - s.x, z - s.z) < 12)) { tmp.scale.setScalar(0); tmp.updateMatrix(); rocks.setMatrixAt(i, tmp.matrix); continue; }
      const sc = 0.4 + rng() * (MAP.id === 'town' || MAP.id === 'ruins' ? 1.4 : 1.1);
      tmp.position.set(x, heightAt(x, z) + sc * 0.2, z);
      tmp.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      tmp.scale.set(sc * (1 + rng()), sc * 0.6, sc * (1 + rng() * 0.6));
      tmp.updateMatrix(); rocks.setMatrixAt(i, tmp.matrix);
      if (sc > 0.9) addStaticBox({ x, y: tmp.position.y, z }, { x: sc * 0.9, y: sc * 0.45, z: sc * 0.8 });
    }
    rocks.computeBoundingSphere();
    root.add(rocks); props.push(rocks);
  }

  // ---- buildings: ruined walls, styled per map.
  const style = {
    farm: { mat: lam(0x8a8478), roof: lam(0x5b3a2c), list: [[-45, -95], [38, -120], [-20, -160], [60, -70]], hMin: 1.2, hRnd: 3.2, size: [8, 6] },
    cabin: { mat: lam(0x5a4632), roof: lam(0x3c2e22), list: [[-48, -100], [44, -132]], hMin: 0.8, hRnd: 2, size: [7, 5] },
    adobe: { mat: lam(0xc2a67a), roof: lam(0x8e7652), list: [[-50, -110], [46, -90], [12, -170]], hMin: 1, hRnd: 2.2, size: [7, 6] },
    // Gutted blocks of flats: taller, wider shells with jagged tops.
    ruins: {
      mat: lam(0x9b9183), roof: lam(0x4a4440), hMin: 3, hRnd: 9, size: [13, 9],
      list: [[-46, -36], [-64, -64], [-44, -92], [-66, -118], [-30, -146], [46, -40], [66, -66], [44, -96], [64, -124], [26, -150], [-4, -168], [-20, -62], [22, -74]],
    },
    town: {
      mat: lam(0x9a9284), roof: lam(0x5b3a2c), hMin: 2.2, hRnd: 5, size: [9, 7],
      list: [[-48, -40], [-62, -62], [-46, -88], [-64, -112], [-44, -138], [48, -36], [64, -58], [46, -84], [62, -110], [44, -140], [-14, -150], [18, -160]],
    },
  }[MAP.houses] || null;
  if (style) {
    for (const [hx, hz] of style.list) {
      const y = heightAt(hx, hz);
      const g = new THREE.Group();
      const [L, W] = style.size;
      const walls = [[0, -W / 2, L, 0.5, 0], [0, W / 2, L, 0.5, 0], [-L / 2, 0, W, 0.5, Math.PI / 2], [L / 2, 0, W, 0.5, Math.PI / 2]];
      for (const [wx, wz, len, th, ry] of walls) {
        const segs = 4;
        for (let s = 0; s < segs; s++) {
          if (rng() < 0.12) continue; // blown-out gap
          const height = style.hMin + rng() * style.hRnd;
          const m = new THREE.Mesh(new THREE.BoxGeometry(len / segs, height, th), style.mat);
          const off = (s - (segs - 1) / 2) * (len / segs);
          m.position.set(wx + Math.cos(ry) * off, height / 2 - 0.3, wz - Math.sin(ry) * off);
          m.rotation.y = ry;
          g.add(m);
        }
      }
      const r = new THREE.Mesh(new THREE.BoxGeometry(L * 0.6, 0.2, W * 0.65), style.roof);
      r.position.set(1.5, 1.2, 1.5); r.rotation.set(0.5, 0.2, 0.3);
      g.add(r);
      g.position.set(hx, y, hz);
      g.rotation.y = rng() * Math.PI;
      root.add(g);
      g.updateMatrixWorld(true);
      g.children.forEach((c) => {
        props.push(c);
        const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
        c.matrixWorld.decompose(p, q, s);
        const gp = c.geometry.parameters;
        addStaticBox(p, { x: gp.width / 2, y: gp.height / 2, z: gp.depth / 2 }, q);
      });
    }
  }

  // Burning tank wrecks: permanent fires that keep the field smoky.
  const wrecks = [];
  const hullMat = lam(MAP.id === 'desert' ? 0x8a7a52 : 0x3b3d33), trackMat = lam(0x2a2826);
  for (const [wx, wz, ry, tilt] of MAP.wrecks) {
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
    root.add(g);
    g.updateMatrixWorld(true);
    for (const c of g.children) props.push(c);
    const q = new THREE.Quaternion().setFromEuler(g.rotation);
    addStaticBox({ x: wx, y: g.position.y + 0.9, z: wz }, { x: 1.7, y: 0.9, z: 2.6 }, q);
    wrecks.push(new THREE.Vector3(wx + 0.3, g.position.y + 1.9, wz - 0.3));
  }

  if (MAP.sea) addSeaFront(root, rng, wrecks, hullMat);
  if (MAP.landmarks === 'stalingrad') addSkyline(root);
  if (MAP.landmarks === 'abbey') addAbbey(root, rng);
  if (MAP.bridge) addBridge(root, props, addStaticBox);
  if (MAP.gliders) addGliders(root, rng, props, addStaticBox);
  if (MAP.bunkers) {
    // Captured concrete strongpoints on the crest either side of the line.
    const conc = lam(0x8d8a80), dark = lam(0x1d1c1a);
    for (const [bx, bz, ry] of [[-50, 9, 0.25], [52, 7, -0.2], [-88, 14, 0.4]]) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(6, 2.6, 5), conc); body.position.y = 1; g.add(body);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.5, 5.6), conc); roof.position.y = 2.5; g.add(roof);
      const slit = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.35, 0.2), dark); slit.position.set(0, 1.7, -2.52); g.add(slit);
      g.position.set(bx, heightAt(bx, bz) - 0.6, bz); g.rotation.y = ry;
      root.add(g); g.updateMatrixWorld(true);
      for (const c of g.children) props.push(c);
      addStaticBox({ x: bx, y: g.position.y + 1.3, z: bz }, { x: 3.2, y: 1.5, z: 2.7 }, new THREE.Quaternion().setFromEuler(g.rotation));
    }
  }

  return {
    root, bodies, props, wrecks, hemi, sun, smokeMat, trees, nestBags, bagMesh: bags,
    update(t, wind = 1) {
      for (const m of smokes) {
        m.position.x = m.userData.base.x + Math.sin(t * 0.3 + m.userData.k * 0.7) * 0.8;
        m.rotation.y = t * 0.05 + m.userData.k;
      }
      // Standing trees sway; harder in a gale.
      const amp = 0.006 + Math.max(0, wind - 1) * 0.012;
      for (const tr of trees) {
        if (!tr.alive || tr.fall) continue;
        tr.group.rotation.z = tr.lean + Math.sin(t * (1.1 + wind * 0.25) + tr.ph) * amp * (kind === 'stump' ? 0.2 : 1);
        tr.group.rotation.x = Math.sin(t * 0.8 + tr.ph * 1.7) * amp * 0.6;
      }
    },
    dispose() {
      scene.remove(root);
      for (const b of bodies) world.removeBody(b);
      root.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        // Per-building wall boxes are one-off geometries.
        if (o.isMesh && o.geometry && o.geometry.type === 'BoxGeometry' && !Object.values(TREE).includes(o.geometry)) o.geometry.dispose();
      });
    },
  };
}

/**
 * The sea behind the bluffs: water out to the horizon, landing craft burning at the waterline,
 * and the fleet offshore with barrage balloons over it. Scenery only, nothing here is shot at.
 */
function addSeaFront(root, rng, wrecks, hullMat) {
  const { level, z: z0 } = MAP.sea;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1800, 900), new THREE.MeshLambertMaterial({ color: 0x4d6266 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, level, z0 + 440);
  root.add(sea);
  if (MAP.sea.river) {
    // The river: a few barges and boats on the crossing, one burning, and the low far bank.
    const barge = lam(0x3c3a34);
    for (let i = 0; i < 5; i++) {
      const x = (rng() - 0.5) * 300, z = 70 + rng() * 160;
      const b = new THREE.Mesh(new THREE.BoxGeometry(5, 1.2, 14), barge); b.position.set(x, level + 0.3, z); b.rotation.y = 1.2 + rng() * 0.6; root.add(b);
      if (i < 2) wrecks.push(new THREE.Vector3(x, level + 1.2, z));
    }
    const far = new THREE.Mesh(new THREE.BoxGeometry(2000, 3, 60), lam(0x4b4a3c)); far.position.set(0, level + 1, 1100); root.add(far);
    return;
  }
  // Landing craft wrecked at the water's edge; some still burn.
  const ramp = lam(0x55574d);
  for (let i = 0; i < 7; i++) {
    const x = (rng() - 0.5) * 230, z = 44 + rng() * 5;
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 10), hullMat); hull.position.y = 0.6; g.add(hull);
    const r = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.7, 0.2), ramp); r.position.set(0, 0.2, -5.4); r.rotation.x = -1.1; g.add(r);
    g.position.set(x, level - 0.3, z); g.rotation.set(0, Math.PI + (rng() - 0.5) * 0.8, (rng() - 0.5) * 0.25);
    root.add(g);
    if (rng() < 0.5) wrecks.push(new THREE.Vector3(x, level + 1.4, z));
  }
  // The fleet: transports and destroyers, barrage balloons on cables above them.
  const grey = lam(0x5b6064), deck = lam(0x45494b), balloon = lam(0xa3a69c);
  const cable = new THREE.LineBasicMaterial({ color: 0x3a3a3a, transparent: true, opacity: 0.5 });
  for (let i = 0; i < 14; i++) {
    const big = rng() < 0.4, L = big ? 120 : 80 + rng() * 30;
    const x = (rng() - 0.5) * 900, z = z0 + 160 + rng() * 380;
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(L * 0.12, 4, L), grey); hull.position.y = 1; g.add(hull);
    const sup = new THREE.Mesh(new THREE.BoxGeometry(L * 0.08, big ? 8 : 6, L * 0.22), deck); sup.position.set(0, big ? 6 : 5, -L * 0.08); g.add(sup);
    for (let f = 0; f < (big ? 1 : 2); f++) {
      const fun = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.2, 5, 6), deck); fun.position.set(0, 7, L * 0.1 + f * 7); g.add(fun);
    }
    g.position.set(x, level, z); g.rotation.y = Math.PI / 2 + (rng() - 0.5) * 0.4;
    root.add(g);
    if (rng() < 0.6) {
      const by = level + 45 + rng() * 25;
      const b = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), balloon); b.scale.set(3, 3, 7);
      b.position.set(x + 6, by, z); root.add(b);
      root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, level + 6, z), new THREE.Vector3(x + 6, by - 2, z)]), cable));
    }
  }
}

/**
 * The canal bridge: a steel deck with girder sides, and on our bank the tall frame and
 * counterweight that lift it. Its girders stop bullets; the deck carries men and wrecks.
 */
function addBridge(root, props, addStaticBox) {
  const B = MAP.bridge, steel = lam(0x6c7468), dark = lam(0x3f4540), y0 = heightAt(B.x, B.z);
  const g = new THREE.Group(); g.position.set(B.x, y0, B.z); root.add(g);
  const add = (w, h, d, x, y, z, mat = steel, rx = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.x = rx; g.add(m); props.push(m); return m; };
  add(B.half * 2, 0.3, B.len * 2, 0, -0.15, 0, dark);                             // deck
  for (const sx of [-1, 1]) {
    const x = sx * (B.half + 0.15);
    add(0.3, 1.2, B.len * 2, x, 0.45, 0);                                          // girder side
    add(0.25, 2.6, 0.5, x, -1.4, B.len - 1.2, dark); add(0.25, 2.6, 0.5, x, -1.4, -B.len + 1.2, dark); // piers on the banks
    for (let k = -3; k <= 3; k++) { const st = add(0.12, 1.4, 0.12, x, 1.4, k * B.len / 3.5); st.rotation.x = k % 2 ? 0.5 : -0.5; } // truss
    add(0.2, 0.2, B.len * 2, x, 2.1, 0);                                           // top chord
    // The lifting frame on our end: an upright, an arm reaching back, the counterweight above.
    add(0.5, 6.5, 0.5, x, 3.2, B.len + 0.6);
    add(0.4, 0.4, 7, x, 5.6, B.len - 1.6, steel, -0.35);
  }
  add(B.half * 2 + 1, 2.4, 2.2, 0, 7.2, B.len + 1.4, dark);                        // counterweight
  add(B.half * 2 + 0.6, 0.3, 0.3, 0, 2.1, -B.len + 0.2); add(B.half * 2 + 0.6, 0.3, 0.3, 0, 5.8, B.len + 0.6);
  addStaticBox({ x: B.x, y: y0 - 0.15, z: B.z }, { x: B.half, y: 0.15, z: B.len });
  for (const sx of [-1, 1]) addStaticBox({ x: B.x + sx * (B.half + 0.15), y: y0 + 0.45, z: B.z }, { x: 0.15, y: 0.6, z: B.len });
  // The cafe at the far end of the bridge.
  const cafe = new THREE.Group(); cafe.position.set(B.x + 13, heightAt(B.x + 13, B.z - 17), B.z - 17); root.add(cafe);
  const walls = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 6), lam(0xd3c7a8)); walls.position.y = 2.4; cafe.add(walls); props.push(walls);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.6, 6.6), lam(0x4a3e36)); roof.position.y = 5.6; cafe.add(roof);
  for (const wx of [-2.4, 0, 2.4]) { const w = new THREE.Mesh(new THREE.BoxGeometry(1, 1.2, 0.1), lam(0x2b2a28)); w.position.set(wx, 3.2, 3.02); cafe.add(w); }
  addStaticBox({ x: cafe.position.x, y: cafe.position.y + 2.4, z: cafe.position.z }, { x: 4, y: 2.5, z: 3 });
}

/** Horsa gliders where they came down in the night, close by the bridge on our bank. */
function addGliders(root, rng, props, addStaticBox) {
  const body = lam(0x3b3e30), white = lam(0xd9d6cc), black = lam(0x1c1c1a);
  for (const [x, z, ry, broken] of [[-24, -20, 0.35, 0], [33, -14, -0.5, 1], [-60, -9, 1.3, 0]]) {
    const g = new THREE.Group();
    const add = (w, h, d, px, py, pz, mat = body) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(px, py, pz); g.add(m); props.push(m); return m; };
    add(2.4, 2.4, 13, 0, 1.2, 0);                                  // fuselage
    add(2, 2, 2.4, 0, 1.15, -7.6).rotation.x = 0.15;               // nose, buried a little
    add(24, 0.25, 2.8, 0, 2.55, -1.5);                             // high wing
    for (const k of [-1, 1]) { add(1.2, 0.27, 2.82, k * 5, 2.56, -1.5, white); add(1.2, 0.27, 2.82, k * 6.2, 2.56, -1.5, black); } // invasion stripes
    for (const k of [0, 1, 2]) add(2.45, 2.45, 0.55, 0, 1.2, 2.6 + k * 1.1, k % 2 ? black : white);
    if (!broken) { add(1.4, 1.4, 4, 0, 1.6, 8); add(0.2, 2.4, 1.6, 0, 3, 9.4); add(6, 0.2, 1.4, 0, 2.2, 9.4); }
    else { const t = add(1.4, 1.4, 4, 1.8, 0.7, 9.5); t.rotation.y = 0.7; }   // tail broken off
    g.position.set(x, heightAt(x, z) - 0.2, z); g.rotation.set(0, ry, (rng() - 0.5) * 0.08);
    root.add(g);
    addStaticBox({ x, y: g.position.y + 1.2, z }, { x: 1.2, y: 1.2, z: 6.5 }, new THREE.Quaternion().setFromEuler(g.rotation));
  }
}

/**
 * The city's skyline beyond the field: the grain elevator on the left, factory halls and
 * chimneys on the right. Scenery only, out of rifle range.
 */
function addSkyline(root) {
  const conc = lam(0xa39c8b), brick = lam(0x6e4535), dark = lam(0x2e2b28);
  const put = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); root.add(m); return m; };
  // Grain elevator: a tall concrete head house and a row of silos.
  const ex = -78, ez = -172, ey = heightAt(ex, ez);
  put(new THREE.BoxGeometry(12, 38, 12), conc, ex, ey + 19, ez);
  for (let i = 0; i < 5; i++) put(new THREE.CylinderGeometry(3.2, 3.2, 26, 10), conc, ex + 9 + i * 6.2, ey + 13, ez + 1);
  for (let i = 0; i < 4; i++) put(new THREE.BoxGeometry(1.6, 2.4, 0.3), dark, ex - 3 + (i % 2) * 6, ey + 26 + ((i / 2) | 0) * 6, ez + 6.1); // shell holes
  // Factory district: gutted halls and chimneys.
  for (const [hx, hz, w] of [[60, -182, 38], [96, -168, 26]]) {
    const hy = heightAt(hx, hz);
    put(new THREE.BoxGeometry(w, 11, 18), brick, hx, hy + 5.5, hz);
    for (let k = 0; k < 5; k++) put(new THREE.BoxGeometry(0.5, 0.5, 18), dark, hx - w / 2 + 3 + k * (w - 6) / 4, hy + 11.5, hz); // bare roof girders
  }
  for (const [cx, cz, h] of [[48, -196, 34], [70, -200, 30], [90, -188, 26], [104, -192, 36]]) {
    put(new THREE.CylinderGeometry(1.3, 1.9, h, 8), brick, cx, heightAt(cx, cz) + h / 2, cz);
  }
}

/** The bombed abbey on the summit: long, jagged walls of pale stone with gaping windows. */
function addAbbey(root, rng) {
  const M = MAP.massif, stone = lam(0xcdc5b2), dark = lam(0x3a3631);
  const g = new THREE.Group(); g.position.set(M.x, heightAt(M.x, M.z) - 1, M.z); root.add(g);
  const wall = (x, z, len, rot) => {
    for (let i = 0; i < 6; i++) {
      const h = 5 + rng() * 9, w = len / 6;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 2), stone);
      const off = (i - 2.5) * w;
      m.position.set(x + Math.cos(rot) * off, h / 2, z - Math.sin(rot) * off); m.rotation.y = rot; g.add(m);
      if (h > 9) { const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.4, 1.6, 2.1), dark); win.position.set(m.position.x, h - 3, m.position.z); win.rotation.y = rot; g.add(win); }
    }
  };
  wall(0, 14, 66, 0); wall(0, -14, 66, 0); wall(-33, 0, 28, Math.PI / 2); wall(33, 0, 28, Math.PI / 2); wall(0, 0, 40, 0);
}
