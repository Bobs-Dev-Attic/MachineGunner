import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { heightAt, mulberry32, STATION_SITES, MAP, shipBeam, terraceEdge, craters, inStream } from './terrain.js';

import { lam } from './materials.js';

export const WIRE_LINES = [-28, -55];

// ---- shared tree trunk (each tree: a trunk bullets can hit + its own merged crown mesh)
const TREE = (() => {
  const trunk = new THREE.CylinderGeometry(0.15, 0.3, 1, 5); trunk.translate(0, 0.5, 0);
  return { trunk };
})();

// ---- tree species. Every tree is grown from the map's seed: its own trunk, branches and crown,
// merged into one vertex-coloured mesh (plus the trunk, which bullets hit).
// Which species grow where is set per campaign (and map) through FLORA before the map is built.
export const FLORA = { mix: null, season: 'summer', snow: false };
const MAP_FLORA = {
  fields: { oak: 4, maple: 2, poplar: 2 }, desert: { palm: 6, acacia: 3 }, forest: { fir: 7, pine: 2, birch: 1 },
  town: { maple: 3, oak: 2, poplar: 2 }, bluffs: { oak: 3, maple: 2, poplar: 1 }, canal: { poplar: 3, oak: 2, maple: 2 },
  hill: { oak: 2, maple: 1 }, ruins: { birch: 2, maple: 1 }, cassino: { cypress: 2, olive: 2, oak: 1 },
  island: { palm: 6, maple: 2, acacia: 1 }, battleship: { palm: 1 },
};
/** Species mix for a campaign on a map (null: the map's own). */
export function floraFor(camp, map) {
  const dry = map === 'desert';
  switch (camp) {
    case 'russia': case 'stalingrad': return map === 'forest' ? { fir: 4, birch: 3, pine: 2 } : { birch: 4, pine: 2, fir: 1, maple: 1 };
    case 'bulge': return { fir: 5, oak: 2, birch: 1 };
    case 'pacific': return { palm: 6, maple: 2, acacia: 1 };
    case 'italy': return { olive: 3, cypress: 3, stonepine: 2, poplar: 2, oak: 1 };
    case 'sicily': return { olive: 4, stonepine: 2, cypress: 1, palm: 1 };
    case 'africa': case 'alamein': return dry ? { palm: 3, acacia: 4 } : { olive: 3, acacia: 2, cypress: 1 };
    case 'mideast': return dry ? { palm: 4, acacia: 2, olive: 1 } : { olive: 3, palm: 2, poplar: 2, cypress: 1 };
    default: return null;
  }
}
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** Season from a mission's date line ("19–23 November 1942"). */
export function seasonOf(text) {
  const s = (text || '').toLowerCase();
  const m = MONTHS.findIndex((n) => s.includes(n));
  if (m < 0) return 'summer';
  return m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn';
}
const DECIDUOUS = { oak: 1, maple: 1, poplar: 1, birch: 1 };
const LEAF = {
  oak: { summer: [0x3d4f26, 0x4a5e2c, 0x35461f], autumn: [0x7a6a2a, 0x8a5a24, 0x6b5a26], spring: [0x55722e, 0x62803a] },
  maple: { summer: [0x4c6a2e, 0x587636, 0x42602a], autumn: [0xc0521f, 0xd98a2a, 0xb03a1e, 0xd2a032], spring: [0x6a8a36, 0x5e7e30] },
  poplar: { summer: [0x4f6b2f, 0x5a7534], autumn: [0xc9a63a, 0xb8962e], spring: [0x6c8c3c] },
  birch: { summer: [0x6f8f3a, 0x7d9a44, 0x648432], autumn: [0xd8b83a, 0xe0c24a, 0xc49a2c], spring: [0x86a84a, 0x7a9c40] },
  pine: [0x2c3d2a, 0x34472c, 0x2a3a26], fir: [0x26372a, 0x2c3d2a, 0x22322a], cypress: [0x23331f, 0x2a3b24],
  olive: [0x7b8a5c, 0x6f7d52, 0x86936a], stonepine: [0x3a4f2a, 0x42572e], acacia: [0x6b7438, 0x76803e], palm: [0x56692c, 0x627532, 0x4c5e28],
};
export const BARK = { oak: 0x3f3122, maple: 0x4a3a2a, poplar: 0x5a5040, birch: 0xd8d4c8, pine: 0x7a4e30, fir: 0x3a2c20, cypress: 0x4a3a2a,
  olive: 0x5e574a, stonepine: 0x6a4a32, acacia: 0x5a4632, palm: 0x6b5536, stump: 0x2c241b };

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _one = new THREE.Vector3(1, 1, 1);
const _c = new THREE.Color();
const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Flat-shaded, uv-free, non-indexed and coloured, so every part merges into one mesh. */
function prep(g, hex, rng, jit = 0.08) {
  if (g.index) g = g.toNonIndexed();
  g.deleteAttribute('uv');
  _c.setHex(hex); if (jit) _c.offsetHSL((rng() - 0.5) * jit * 0.3, 0, (rng() - 0.5) * jit);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([_c.r, _c.g, _c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const pick = (arr, rng) => arr[(rng() * arr.length) | 0];
/** A tilted direction: `tilt` from vertical, `az` round the trunk. */
const dirOf = (tilt, az) => V(Math.sin(tilt) * Math.cos(az), Math.cos(tilt), Math.sin(tilt) * Math.sin(az));

/**
 * Grows one tree of `sp`, `h` metres tall. Returns the crown geometry (branches, leaves, bark
 * details; null for a bare stump), the hittable trunk's height and girth, and the leaf colour.
 */
export function growTree(sp, h, rng, { leaves = true, snow = false, season = 'summer' } = {}) {
  const parts = [];
  const bark = BARK[sp] || BARK.oak;
  const dec = !!DECIDUOUS[sp];
  if (dec && season === 'winter') leaves = false;
  const pal = Array.isArray(LEAF[sp]) ? LEAF[sp] : LEAF[sp] ? LEAF[sp][season] || LEAF[sp].summer : LEAF.oak.summer;
  const leafHex = () => pick(pal, rng);
  const limb = (a, b, r0, r1, hex = bark) => {
    const d = b.clone().sub(a), len = d.length();
    const g = new THREE.CylinderGeometry(Math.max(0.012, r1), r0, len, 5, 1, true);
    g.translate(0, len / 2, 0);
    _q.setFromUnitVectors(_up, d.normalize());
    g.applyMatrix4(_m.compose(a, _q, _one));
    parts.push(prep(g, hex, rng, 0.04));
  };
  const clump = (p, r, sx = 1, sy = 1, sz = 1, hex = leafHex()) => {
    const g = new THREE.IcosahedronGeometry(r, 0);
    g.rotateY(rng() * 6); g.rotateX((rng() - 0.5) * 0.6);
    g.scale(sx * (0.85 + rng() * 0.3), sy, sz * (0.85 + rng() * 0.3)); g.translate(p.x, p.y, p.z);
    parts.push(prep(g, hex, rng));
    if (snow && leaves) {
      const s = new THREE.IcosahedronGeometry(r * 0.8, 0);
      s.scale(sx * 0.9, sy * 0.35, sz * 0.9); s.translate(p.x, p.y + r * sy * 0.55, p.z);
      parts.push(prep(s, 0xe6eaec, rng, 0.03));
    }
  };
  const cone = (p, r, ht, hex, seg = 7) => {
    const g = new THREE.ConeGeometry(r, ht, seg);
    g.rotateY(rng() * 6); g.translate(p.x, p.y + ht / 2, p.z);
    parts.push(prep(g, hex, rng));
  };
  /** A limb that forks `depth` more times; the twigs carry the leaves. */
  const grow = (a, dir, len, r, depth, spread, tip) => {
    const b = a.clone().addScaledVector(dir, len);
    limb(a, b, r, r * 0.62);
    if (depth > 0) {
      const n = 2 + (rng() < 0.45 ? 1 : 0) + (leaves ? 0 : 1);
      for (let i = 0; i < n; i++) {
        const d = dir.clone().add(V((rng() - 0.5) * spread * 2, (rng() - 0.2) * spread, (rng() - 0.5) * spread * 2)).normalize();
        const from = i === 0 ? b : a.clone().lerp(b, 0.45 + rng() * 0.45);
        grow(from, d, len * (0.55 + rng() * 0.2), r * 0.6, depth - 1, spread, tip);
      }
    } else if (leaves && tip) tip(b);
  };

  let th, rf;                       // the hittable trunk: height and girth
  switch (sp) {
    case 'oak': {
      th = h * 0.42; rf = 1.6;
      const n = 4 + ((rng() * 2) | 0);
      for (let i = 0; i < n; i++) {
        const az = (i / n) * 6.283 + rng() * 0.8;
        grow(V(0, th * (0.8 + rng() * 0.2), 0), dirOf(0.65 + rng() * 0.45, az), h * (0.3 + rng() * 0.08), 0.15 * rf, 2, 0.55,
          (p) => clump(p, 1.0 + rng() * 0.5, 1, 0.72));
      }
      if (leaves) clump(V(0, h * 0.86, 0), 1.7 + rng() * 0.4, 1.1, 0.7);
      break;
    }
    case 'maple': {
      th = h * 0.45; rf = 1.15;
      const n = 3 + ((rng() * 2) | 0);
      for (let i = 0; i < n; i++)
        grow(V(0, th * (0.85 + rng() * 0.15), 0), dirOf(0.32 + rng() * 0.35, (i / n) * 6.283 + rng()), h * (0.3 + rng() * 0.08), 0.13 * rf, 2, 0.5,
          (p) => clump(p, 1.05 + rng() * 0.4, 1, 0.9));
      if (leaves) { clump(V(0, h * 0.9, 0), 1.6, 1.1, 1); clump(V(0, h * 0.72, 0), 1.9, 1.2, 0.9); }
      break;
    }
    case 'poplar': {
      th = h * 0.6; rf = 0.85;
      limb(V(0, th, 0), V(0, h, 0), 0.13 * rf, 0.04);
      for (let i = 0; i < 7; i++) {
        const y = h * (0.25 + i * 0.1);
        limb(V(0, y, 0), V(0, y, 0).addScaledVector(dirOf(0.2 + rng() * 0.2, rng() * 6.283), h * 0.16), 0.05, 0.02);
      }
      if (leaves) for (let i = 0; i < 6; i++) clump(V((rng() - 0.5) * 0.3, h * (0.3 + i * 0.12), (rng() - 0.5) * 0.3), 1.0 - i * 0.08, 0.9, 1.9, 0.9);
      break;
    }
    case 'birch': {
      th = h * 0.7; rf = 0.62;
      limb(V(0, th, 0), V((rng() - 0.5) * 0.4, h, (rng() - 0.5) * 0.4), 0.15 * rf * 0.9, 0.03);
      // The dark scars on white bark.
      for (let i = 0; i < 6; i++) {
        const y = 0.4 + rng() * (th - 0.6), r = 0.3 * rf * (1 - y / th) + 0.15 * rf * (y / th) + 0.012;
        const g = new THREE.CylinderGeometry(r, r, 0.06 + rng() * 0.12, 6, 1, true); g.translate(0, y, 0);
        parts.push(prep(g, 0x2a2826, rng, 0.02));
      }
      for (let i = 0; i < 4; i++)
        grow(V(0, th * (0.55 + i * 0.13), 0), dirOf(0.45 + rng() * 0.4, rng() * 6.283), h * 0.22, 0.05, 1, 0.5,
          (p) => clump(p, 0.75 + rng() * 0.35, 1, 1.15));
      if (leaves) clump(V(0, h * 0.92, 0), 1.0, 1, 1.4);
      break;
    }
    case 'pine': {
      th = h * 0.72; rf = 0.95;
      limb(V(0, th, 0), V(0, h * 0.95, 0), 0.14 * rf, 0.05);
      const n = 3 + ((rng() * 3) | 0);
      for (let i = 0; i < n; i++)
        grow(V(0, th + rng() * h * 0.2, 0), dirOf(0.9 + rng() * 0.35, rng() * 6.283), h * (0.14 + rng() * 0.06), 0.06, 1, 0.4,
          (p) => clump(p, 1.2 + rng() * 0.5, 1, 0.45));
      if (leaves) clump(V(0, h * 0.96, 0), 1.3, 1, 0.55);
      break;
    }
    case 'fir': {
      th = h * 0.45; rf = 0.9;
      const tiers = 5 + ((rng() * 3) | 0);
      for (let i = 0; i < tiers; i++) {
        const f = i / tiers, y = h * (0.16 + f * 0.74), r = h * (0.2 - f * 0.15) + 0.3, ht = h * 0.24;
        const off = V((rng() - 0.5) * 0.2, 0, (rng() - 0.5) * 0.2);
        cone(V(off.x, y, off.z), r * (0.9 + rng() * 0.2), ht, leafHex());
        if (snow) cone(V(off.x, y + ht * 0.42, off.z), r * 0.72, ht * 0.38, 0xe6eaec);
      }
      break;
    }
    case 'cypress': {
      th = h * 0.25; rf = 0.8;
      for (let i = 0; i < 5; i++) { const f = i / 5; clump(V(0, h * (0.28 + f * 0.6), 0), (1.0 - f * 0.55) * (h / 9), 0.9, 1.7, 0.9); }
      cone(V(0, h * 0.86, 0), 0.4 * (h / 9), h * 0.16, leafHex(), 6);
      break;
    }
    case 'olive': {
      th = h * 0.36; rf = 1.5;
      const n = 2 + ((rng() * 2) | 0);
      for (let i = 0; i < n; i++)
        grow(V(0, th * (0.7 + rng() * 0.3), 0), dirOf(0.6 + rng() * 0.45, rng() * 6.283), h * 0.38, 0.12 * rf, 1, 0.8,
          (p) => clump(p, 1.1 + rng() * 0.45, 1.1, 0.6));
      if (leaves) clump(V(0, h * 0.85, 0), 1.3, 1.2, 0.6);
      break;
    }
    case 'stonepine': {
      th = h * 0.72; rf = 1.05;
      const n = 3 + ((rng() * 2) | 0);
      for (let i = 0; i < n; i++)
        grow(V(0, th, 0), dirOf(0.85 + rng() * 0.3, (i / n) * 6.283 + rng()), h * 0.2, 0.08, 1, 0.3,
          (p) => clump(p, 1.8 + rng() * 0.6, 1, 0.33));
      if (leaves) clump(V(0, h * 0.95, 0), 2.4, 1.1, 0.35);
      break;
    }
    case 'acacia': {
      th = h * 0.35; rf = 0.9;
      const n = 3 + ((rng() * 2) | 0);
      for (let i = 0; i < n; i++)
        grow(V(0, th, 0), dirOf(0.6 + rng() * 0.3, (i / n) * 6.283 + rng()), h * 0.48, 0.08, 1, 0.35,
          (p) => clump(V(p.x, h * (0.9 + rng() * 0.08), p.z), 1.4 + rng() * 0.6, 1, 0.24));
      break;
    }
    case 'palm': {
      th = h; rf = 0.7;
      const lean = 0.12, top = V(-Math.sin(lean) * h, Math.cos(lean) * h, 0);
      const n = 8 + ((rng() * 4) | 0);
      for (let i = 0; i < n; i++) {
        const dead = rng() < 0.2, az = (i / n) * 6.283 + rng() * 0.4, len = 2.0 + rng() * 1.0;
        const droop = dead ? 1.7 : 0.3 + rng() * 0.5;
        const hex = dead ? 0x7a6a44 : leafHex();
        // Each frond arches: a stiff inner half, then the tip bending down.
        for (const [k, a0, l] of [[0, droop * 0.45, len * 0.5], [1, droop * 1.35 + 0.35, len * 0.55]]) {
          const g = new THREE.BoxGeometry(0.42 - k * 0.1, 0.05, l);
          g.translate(0, 0, l / 2); g.rotateX(a0); g.translate(0, k ? -Math.sin(droop * 0.45) * len * 0.5 : 0, k ? Math.cos(droop * 0.45) * len * 0.5 : 0);
          g.rotateY(az); g.translate(top.x, top.y, top.z);
          parts.push(prep(g, hex, rng));
        }
      }
      if (rng() < 0.6) clump(V(top.x, top.y - 0.35, top.z), 0.35, 1, 1.3, 1, 0x8a5a24);  // dates
      break;
    }
    default: { // stump: shell-shattered, splinters at the top and a broken limb or two
      th = h; rf = 1;
      for (let i = 0; i < 4; i++) {
        const g = new THREE.ConeGeometry(0.08, 0.4 + rng() * 0.6, 4);
        g.translate(Math.cos(i * 1.6) * 0.1, h + 0.2, Math.sin(i * 1.6) * 0.1);
        parts.push(prep(g, 0x6a5a44, rng, 0.06));
      }
      if (h > 2.5) for (let i = 0; i < ((rng() * 3) | 0); i++)
        limb(V(0, h * (0.5 + rng() * 0.4), 0), V(0, h * 0.6, 0).addScaledVector(dirOf(1 + rng() * 0.4, rng() * 6.283), 0.8 + rng()), 0.07, 0.03);
    }
  }
  return { geo: parts.length ? mergeGeometries(parts) : null, th, rf, leaf: leaves && sp !== 'stump' ? pal[0] : null };
}

/** Picks a species from the mix (`stump` share left for shell-torn maps). */
export function pickSpecies(mix, rng) {
  let tot = 0; for (const k in mix) tot += mix[k];
  let r = rng() * tot;
  for (const k in mix) if ((r -= mix[k]) <= 0) return k;
  return Object.keys(mix)[0];
}
export { MAP_FLORA };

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
    return b;
  };

  // ---- defensive nests: a ring of sandbags in front of each gun, ammo crates beside it.
  // Every bag is tracked: fire and blasts wear them away (game.js), and the crews rebuild between waves.
  const bagGeo = new THREE.BoxGeometry(0.6, 0.19, 0.34);
  bagGeo.translate(0, 0.095, 0);
  const sandy = MAP.id === 'forest' ? 0x9a8c6c : MAP.id === 'desert' ? 0xb49c6a : 0x8c7b55;
  // On rocky ground (`sangar` maps) the nests are walls of stacked stones instead: same places,
  // tracked the same way, but bigger, grey and harder to knock down. Coloured per instance.
  // Where each bag of a nest goes, by its style (terrain.js NEST): local x and z (the enemy toward
  // -z), the layer, `ang` (the bag lies across the radius at that angle, as in the horseshoe), and
  // `lie` for a loose bag dropped on the ground; `rim` puts it on the ground where it lies.
  const layouts = STATION_SITES.map((st, si) => {
    const out = [], lr = mulberry32(MAP.seed + 300 + si);
    const arc = (layers, n, R, span, z0 = -0.2, opts = {}) => {
      for (let layer = opts.layer0 || 0; layer < (opts.layer0 || 0) + layers; layer++) for (let i = 0; i < n; i++) {
        const ang = Math.PI + (span >= Math.PI * 2 ? i / n : i / (n - 1) - 0.5) * span + (layer % 2) * 0.08;
        if (opts.skip && opts.skip(ang, i)) continue;
        out.push({ x: Math.sin(ang) * R, z: Math.cos(ang) * R + z0, layer, ang, rim: !!opts.rim });
      }
    };
    const back = (ang) => Math.cos(ang) > 0.96; // the way in, at the back
    switch (st.nest) {
      case 'ring': arc(2, 24, 1.6, Math.PI * 2, -0.1, { skip: back }); break;
      case 'deep': arc(3, 15, 1.6, Math.PI * 1.3); arc(2, 17, 1.95, Math.PI * 1.3); break;
      case 'hasty':
        arc(1, 11, 1.55, Math.PI, -0.2, { skip: () => lr() < 0.3 });
        for (const sx of [-1, 1]) out.push({ x: sx * (1.9 + lr() * 0.3), z: 0.2 + lr() * 0.6, layer: 0, ang: lr() * 6, lie: true });
        break;
      case 'pit': arc(1, 28, 1.85, Math.PI * 2, 0, { skip: back, rim: true }); break;
      case 'wall':
        for (let layer = 0; layer < 3; layer++) {
          const w = layer === 2 ? 2.2 : 2.5;
          for (let x = -w; x <= w + 0.01; x += 0.38) out.push({ x: x + (layer % 2) * 0.19, z: -1.7, layer, ang: Math.PI });
          for (const sx of [-1, 1]) for (let k = 0; k < (layer === 2 ? 2 : 3); k++) out.push({ x: sx * (w + 0.35), z: -1.35 + k * 0.38, layer, ang: sx * Math.PI / 2 });
        }
        break;
      default: arc(2, 14, 1.55, Math.PI * 1.15); // horseshoe
    }
    return out;
  });
  const bags = new THREE.InstancedMesh(bagGeo, lam(0xffffff), layouts.reduce((n, l) => n + l.length, 0) + STATION_SITES.length * 2); // room for spares
  const stoneCol = (MAP.id === 'desert' ? [0xa89a80, 0x9a8b70, 0xb3a68c, 0x8c7f68] : [0x8b8478, 0x7a746a, 0x9a9488, 0x6c665d]).map((c) => new THREE.Color(c)), bagCol = new THREE.Color(sandy);
  const srng = mulberry32(MAP.seed + 7);
  const crates = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.25, 0.3), lam(0x5d5a35), STATION_SITES.length * 3);
  const nestBags = [];
  const tmp = new THREE.Object3D();
  let nb = 0, nc = 0;
  // A gutted house round a nest (`house` sites): a low, broken sill in front for the gun to fire
  // over between two standing corners, side walls and a back wall with a broken floor hanging
  // inside. Local space: the gun at the origin, the enemy towards -z. Solid to bullets and bodies.
  const houseMat = lam(0x9a9284), floorMat = lam(0x6e665a);
  const lineHouse = (st, g0, put) => {
    const block = (x0, z0, x1, z1, h, th, mat = houseMat, y0 = -0.6) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, h, th), mat);
      put((x0 + x1) / 2, y0 + h / 2, (z0 + z1) / 2);
      m.position.copy(tmp.position);
      m.rotation.y = st.facing - Math.atan2(z1 - z0, x1 - x0);
      root.add(m); props.push(m);
      m.updateMatrixWorld(true);
      addStaticBox(m.position, { x: len / 2, y: h / 2, z: th / 2 }, m.quaternion);
      return m;
    };
    const F = -3.2, B = 4.6, S = 5.2, T = 0.45, O = 4.2; // front, back, sides, thickness, opening
    // The front: a sill knocked down to waist height, jagged, between two corners still standing.
    for (let i = 0; i < 7; i++) block(-O + i * 2 * O / 7, F, -O + (i + 1) * 2 * O / 7, F, 0.72 + rng() * 0.3, T);
    block(-S, F, -O, F, 5.2 + rng() * 2, T); block(O, F, S, F, 4.4 + rng() * 2.5, T);
    // Side walls and the back, in pieces of different heights, a doorway in the back.
    for (const sx of [-S, S]) for (let i = 0; i < 3; i++) {
      const z0 = F + i * (B - F) / 3, z1 = F + (i + 1) * (B - F) / 3;
      block(sx, z0, sx, z1, i === 0 ? 4 + rng() * 2.5 : 2 + rng() * 4, T);
    }
    for (let i = 0; i < 4; i++) {
      if (i === 2) continue; // the doorway the runners come through
      block(-S + i * (2 * S) / 4, B, -S + (i + 1) * (2 * S) / 4, B, 1.6 + rng() * 4, T);
    }
    // The first floor: a slab still hanging along the back, broken off and sagging.
    const slab = block(-S + 0.3, 2.9, S - 0.6, 2.9, 0.22, 3.4, floorMat, 2.9);
    slab.rotation.z += 0.12; slab.updateMatrixWorld(true);
    // Rubble from the front wall spilled outside it.
    for (let i = 0; i < 7; i++) {
      const lx = -O + 0.3 + rng() * (2 * O - 0.6), lz = F - 0.5 - rng() * 1.6, sz = 0.3 + rng() * 0.45;
      const m = new THREE.Mesh(new THREE.BoxGeometry(sz * 1.4, sz, sz), houseMat);
      put(lx, sz * 0.3, lz); m.position.copy(tmp.position); m.position.y = heightAt(m.position.x, m.position.z) + sz * 0.3;
      m.rotation.set(rng(), rng() * 3, rng()); root.add(m); props.push(m);
    }
  };
  // A roofed shelter round a nest: a log dugout (snow on the roof in winter), a coconut-log bunker
  // or a concrete bunker. Walls on three sides, a low wall in front and a slit under the roof for
  // the gun; a doorway at the back. Local space as for the house; solid to bullets and bodies.
  const snowy = FLORA.snow || MAP.id === 'forest';
  const shelter = (st, g0, put, kind) => {
    const concrete = kind === 'bunker';
    const wallMat = lam(concrete ? 0x8d8a80 : kind === 'palmlogs' ? 0x6e5a3e : 0x5a4a34);
    const topMat = lam(concrete ? 0x847f74 : snowy ? 0xe6eaec : kind === 'palmlogs' ? 0x4b4a2a : 0x4a3f2a);
    // R (the roof) high and O (half the slit) wide enough that the roof and the corners frame the
    // view from the gun rather than close it in.
    const F = -2.3, B = 2.5, S = 3.1, O = 2.85, R = 2.3, SILL = 0.5, D = -0.6;
    const logGeo = new THREE.CylinderGeometry(0.14, 0.14, 1, 6);
    const solid = (m) => { root.add(m); props.push(m); m.updateMatrixWorld(true); };
    const body = (cx, cz, len, h, th, ry, y0) => {
      put(cx, y0 + h / 2, cz);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0));
      addStaticBox(tmp.position.clone(), { x: len / 2, y: h / 2, z: th / 2 }, q);
      return tmp.position.clone();
    };
    // A wall from (x0, z0) to (x1, z1), from y0 to y1: stacked logs, or a slab of concrete.
    const wall = (x0, z0, x1, z1, y0, y1) => {
      const len = Math.hypot(x1 - x0, z1 - z0), ry = st.facing - Math.atan2(z1 - z0, x1 - x0);
      const c = body((x0 + x1) / 2, (z0 + z1) / 2, len, y1 - y0, concrete ? 0.6 : 0.3, ry, y0);
      if (concrete) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(len, y1 - y0, 0.6), wallMat);
        m.position.copy(c); m.rotation.y = ry; solid(m);
        return;
      }
      for (let y = y0 + 0.14; y < y1; y += 0.27) {
        const m = new THREE.Mesh(logGeo, wallMat);
        put((x0 + x1) / 2, y, (z0 + z1) / 2); m.position.copy(tmp.position);
        m.rotation.set(0, ry + (srng() - 0.5) * 0.04, Math.PI / 2); m.scale.set(1, len + 0.3 + srng() * 0.2, 1);
        solid(m);
      }
    };
    wall(-O, F, O, F, D, SILL);                       // the low front wall under the slit
    wall(-S, F, -O, F, D, R); wall(O, F, S, F, D, R); // corners either side of the slit
    wall(-S, F, -S, B, D, R); wall(S, F, S, B, D, R); // sides
    wall(-S, B, 0.5, B, D, R); wall(1.6, B, S, B, D, R); // the back, with the doorway
    // The roof: logs laid across (or a concrete slab), and earth or snow heaped over it.
    const ry = st.facing;
    if (concrete) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(2 * S + 0.8, 0.55, B - F + 0.8), wallMat);
      put(0, R + 0.27, (F + B) / 2); m.position.copy(tmp.position); m.rotation.y = ry; solid(m);
    } else {
      for (let z = F - 0.3; z <= B + 0.3; z += 0.28) {
        const m = new THREE.Mesh(logGeo, wallMat);
        put(0, R + 0.14, z); m.position.copy(tmp.position);
        m.rotation.set(0, ry + (srng() - 0.5) * 0.05, Math.PI / 2); m.scale.set(1, 2 * S + 0.6 + srng() * 0.4, 1);
        solid(m);
      }
      const m = new THREE.Mesh(new THREE.BoxGeometry(2 * S + 0.4, 0.4, B - F + 0.3), topMat);
      put(0, R + 0.45, (F + B) / 2 + 0.1); m.position.copy(tmp.position); m.rotation.y = ry; solid(m);
    }
    body(0, (F + B) / 2, 2 * S + 0.8, 0.6, B - F + 0.8, ry, R);
  };
  STATION_SITES.forEach((st, si) => {
    const g0 = heightAt(st.x, st.z);
    const cf = Math.cos(st.facing), sf = Math.sin(st.facing);
    const put = (lx, ly, lz) => tmp.position.set(st.x + lx * cf + lz * sf, g0 + ly, st.z - lx * sf + lz * cf);
    // The horseshoe draws its jitter from the scenery's numbers as it always has; the other styles
    // from their own (and use up as many of the scenery's), so the rest of the map stays put.
    const horse = st.nest === 'horseshoe', jr = horse ? rng : mulberry32(MAP.seed + 500 + si);
    if (!horse) for (let k = 0; k < 56; k++) rng();
    // Filled and dropped in a hurry: every bag a little out of line, twisted, fatter or flatter than
    // the next; each sits on the ground under it (or the course below), tilted with the slope.
    // From a stream of its own, so the rest of the map's scenery stays where it was.
    const ur = mulberry32(MAP.seed + 900 + si);
    const lay = [];                               // what's been laid so far: [x, z, top]
    // However the ground lies, the wall is never built higher than its courses would stand on the
    // flat: a bag that would rise above that is set lower into the ground instead, so the gunner
    // still sees over it.
    const courses = Math.max(0, ...layouts[si].filter((q) => !q.lie).map((q) => q.layer));
    const capTop = g0 - 0.02 + courses * (MAP.sangar ? 0.24 : 0.18) + 0.19 * (MAP.sangar ? 1.8 : 1.12);
    const topAt = (x, z, r) => { let t = -Infinity; for (const q of lay) if ((q[0] - x) ** 2 + (q[1] - z) ** 2 < r * r) t = Math.max(t, q[2]); return t; };
    for (const b of layouts[si]) {
      {
        const { ang, layer } = b;
        const stone = !!MAP.sangar;
        if (!stone && layer > 0 && !b.lie && ur() < 0.06) continue; // a gap in the upper course
        const lx = b.x + (ur() - 0.5) * 0.12, lz = b.z + (ur() - 0.5) * 0.12;
        put(lx, 0, lz);
        const yaw = ang + st.facing + Math.PI / 2 + (jr() - 0.5) * 0.15 + (ur() - 0.5) * 0.35;
        const sy = 1 + (jr() - 0.5) * 0.2 + (ur() - 0.5) * 0.25, slen = 0.9 + ur() * 0.22, swid = 0.92 + ur() * 0.2;
        // The ground under its two ends and two edges: it rests on the highest and tilts with them.
        const ex = Math.cos(yaw) * 0.28 * slen, ez = -Math.sin(yaw) * 0.28 * slen, fx = Math.sin(yaw) * 0.15, fz = Math.cos(yaw) * 0.15;
        const X = tmp.position.x, Z = tmp.position.z;
        const hL = heightAt(X - ex, Z - ez), hR = heightAt(X + ex, Z + ez), hF = heightAt(X - fx, Z - fz), hB = heightAt(X + fx, Z + fz);
        const ground = Math.max(hL, hR, hF, hB, heightAt(X, Z)) - 0.03;
        const below = layer > 0 ? topAt(X, Z, 0.42) : -Infinity;
        const y = Math.max(ground, below > -Infinity ? below - 0.015 : ground);
        tmp.position.y = y;
        const settle = layer > 0 && below > -Infinity ? 0.5 : 1; // upper bags follow the course below, roughly
        tmp.rotation.set(Math.atan2(hF - hB, 0.3) * settle + (ur() - 0.5) * 0.08, yaw, Math.atan2(hR - hL, 0.56 * slen) * settle + (ur() - 0.5) * 0.1, 'YXZ');
        tmp.scale.set(slen, sy, swid);
        if (b.lie) { tmp.position.y = ground; tmp.rotation.z = (jr() - 0.5) * 0.3; }
        if (stone) {
          tmp.rotation.x += (srng() - 0.5) * 0.25; tmp.rotation.z += (srng() - 0.5) * 0.3; tmp.rotation.y += (srng() - 0.5) * 0.4;
          tmp.scale.set(0.95 + srng() * 0.35, 1.3 + srng() * 0.5, 1.1 + srng() * 0.4);
        }
        const over = tmp.position.y + 0.19 * tmp.scale.y - capTop;
        if (over > 0 && !b.lie) tmp.position.y -= over;
        lay.push([X, Z, tmp.position.y + 0.19 * tmp.scale.y * 0.96]); // its top: what the next course sits on
        tmp.updateMatrix(); bags.setMatrixAt(nb, tmp.matrix);
        bags.setColorAt(nb, stone ? stoneCol[(srng() * 4) | 0] : bagCol);
        const hp = stone ? 18 : 10;
        nestBags.push({ st: si, i: nb, layer, matrix: tmp.matrix.clone(), pos: tmp.position.clone(), hp, max: hp, stone, alive: true });
        nb++;
      }
    }
    // Now and then a spare bag slung up on top of the wall and left there, slumped.
    if (!MAP.sangar && lay.length) {
      const spares = (ur() < 0.55 ? 1 : 0) + (ur() < 0.25 ? 1 : 0);
      for (let k = 0; k < spares && nb < bags.count; k++) {
        const q = lay[(ur() * lay.length) | 0], X = q[0] + (ur() - 0.5) * 0.2, Z = q[1] + (ur() - 0.5) * 0.2;
        tmp.position.set(X, Math.max(topAt(X, Z, 0.45), heightAt(X, Z)) - 0.02, Z);
        tmp.rotation.set((ur() - 0.5) * 0.25, ur() * Math.PI * 2, (ur() - 0.5) * 0.35, 'YXZ');
        tmp.scale.set(0.95 + ur() * 0.15, 0.75 + ur() * 0.15, 1.05 + ur() * 0.15);
        if (tmp.position.y + 0.19 * tmp.scale.y > capTop) continue; // not where it would stand above the wall
        tmp.updateMatrix(); bags.setMatrixAt(nb, tmp.matrix); bags.setColorAt(nb, bagCol);
        nestBags.push({ st: si, i: nb, layer: 9, matrix: tmp.matrix.clone(), pos: tmp.position.clone(), hp: 10, max: 10, stone: false, alive: true });
        nb++;
      }
    }
    if (st.shelter === 'house') lineHouse(st, g0, put);
    else if (st.shelter) shelter(st, g0, put, st.shelter);
    for (let i = 0; i < 3; i++) {
      put(0.9 + i * 0.1, 0.12 + i * 0.25, 0.4 - i * 0.05);
      tmp.rotation.set(0, 0.3 * i + st.facing, 0); tmp.scale.set(1, 1, 1);
      tmp.updateMatrix(); crates.setMatrixAt(nc++, tmp.matrix);
    }
  });
  bags.count = nb; // only the bags actually laid (gaps and spares vary)
  root.add(bags, crates);

  // Czech hedgehogs.
  const steel = lam(0x3d3b37);
  const beamGeo = new THREE.BoxGeometry(0.16, 2.2, 0.16);
  for (let i = 0; i < MAP.hedgehogs; i++) {
    // On the bluffs map they stand where they were meant to: on the beach below.
    const beach = MAP.sea && !MAP.sea.river;
    const x = beach ? (rng() - 0.5) * 250 : (rng() - 0.5) * 120, z = beach ? 39 + rng() * 9 : -20 - rng() * 120;
    if (inStream(x, z, 0.8)) continue; // not in the brook or the canal
    const g = new THREE.Group();
    for (const [rx, rz] of [[0, 0.95], [0, -0.95], [0.95, 0]]) {
      const b = new THREE.Mesh(beamGeo, steel);
      b.rotation.set(rx, 0, rz);
      g.add(b);
    }
    g.position.set(x, heightAt(x, z) + 0.55, z);
    g.rotation.y = rng() * Math.PI;
    root.add(g);
    g.children.forEach((c) => { c.userData.metal = true; props.push(c); });
    addStaticBox({ x, y: g.position.y, z }, { x: 0.7, y: 0.55, z: 0.7 });
  }

  // Barbed wire lines (posts + sagging wire).
  const postGeo = new THREE.BoxGeometry(0.08, 1.1, 0.08);
  postGeo.translate(0, 0.55, 0);
  const wood = lam(0x4e3b26);
  const wireMat = new THREE.LineBasicMaterial({ color: 0x2a2a2a });
  for (const lineZ of MAP.noWire ? [] : WIRE_LINES) {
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
  // Species follow the campaign (FLORA.mix) or the map; shell-torn maps keep mostly stumps.
  const barkMats = {};
  const barkMat = (sp) => barkMats[sp] || (barkMats[sp] = lam(BARK[sp] || BARK.oak));
  const crownMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const stumpy = kind === 'stump';
  const mix = { ...(FLORA.mix || MAP_FLORA[MAP.id] || MAP_FLORA.fields) };
  if (stumpy) { let t = 0; for (const k in mix) t += mix[k]; mix.stump = t * 3; }
  const snow = FLORA.snow || MAP.id === 'forest';
  const trees = [];
  const nearWire = (z) => WIRE_LINES.some((w) => Math.abs(z - w) < 3.5);
  // Woods on the line (Hill 112's copse, the forest edge, jungle on the island's flanks): planted
  // after the rest, from their own numbers, so the trees out in the field stay where they were.
  // An ellipse round (x, z), or a rectangle with `rect`; `sp` forces one species.
  const woods = [];
  for (const W of MAP.woods || []) for (let j = 0; j < W.n; j++) woods.push(W);
  const crng = mulberry32(MAP.seed + 112);
  for (let i = 0; i < MAP.trees.n + woods.length; i++) {
    let x, z;
    const W = i >= MAP.trees.n ? woods[i - MAP.trees.n] : null, inCopse = !!W;
    if (W) {
      if (W.rect) { x = W.x + (crng() - 0.5) * 2 * W.rx; z = W.z + (crng() - 0.5) * 2 * W.rz; } else {
        const a = crng() * Math.PI * 2, r = Math.sqrt(crng());
        x = W.x + Math.cos(a) * r * W.rx; z = W.z + Math.sin(a) * r * W.rz;
      }
      if (STATION_SITES.some((s) => Math.hypot(x - s.x, z - s.z) < (s.shelter ? 7 : 5))) continue;
      if (nearWire(z) && z < -20) continue;
    } else if (rng() < MAP.trees.field) {
      // Out in no-man's land: cover that can be shot to splinters.
      x = (rng() - 0.5) * 110; z = -24 - rng() * 116;
      if (nearWire(z)) z -= 7;
      if (STATION_SITES.some((s) => Math.hypot(x - s.x, z - s.z) < 16)) continue;
    } else {
      x = (rng() - 0.5) * 260; z = -30 - rng() * 190;
      if (Math.abs(x) < 50 && z > -150) x += Math.sign(x || 1) * 55;
    }
    const sp = inCopse ? W.sp || pickSpecies(mix, crng) : pickSpecies(mix, rng);
    if (inStream(x, z, 0.5)) continue; // trees stand on the banks, not in the water
    const y = heightAt(x, z);
    const h = {
      stump: 1.2 + rng() * 3.5, fir: 6 + rng() * 7, pine: 8 + rng() * 6, palm: 5 + rng() * 4, poplar: 9 + rng() * 6,
      oak: 5 + rng() * 4, maple: 5 + rng() * 4, birch: 6 + rng() * 5, cypress: 6 + rng() * 6, olive: 3 + rng() * 2,
      stonepine: 7 + rng() * 5, acacia: 3.5 + rng() * 2,
    }[sp] || 4 + rng() * 5;
    const fallen = rng() < MAP.trees.fallen && sp !== 'palm';
    const grown = growTree(sp, h, rng, { leaves: !fallen, snow, season: FLORA.season });
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rng() * Math.PI * 2;
    const t = new THREE.Mesh(TREE.trunk, barkMat(sp));
    t.scale.set(grown.rf, grown.th, grown.rf);
    if (sp === 'palm') { t.rotation.z = 0.12; t.scale.x = t.scale.z = 0.7; }
    group.add(t);
    let crown = null;
    if (grown.geo) { crown = new THREE.Mesh(grown.geo, crownMat); crown.userData.own = true; group.add(crown); }
    const lean = (rng() - 0.5) * (sp === 'stump' ? 0.5 : sp === 'olive' || sp === 'stonepine' ? 0.3 : 0.16);
    const tree = { group, trunk: t, crown, sp, h, hp: (30 + h * 9) * (0.7 + grown.rf * 0.3), alive: true, fall: null, lean, ph: rng() * 6, pos: group.position,
      leaf: grown.leaf, shake: 0, stiff: sp === 'stump' ? 0.2 : sp === 'oak' || sp === 'olive' ? 0.6 : sp === 'poplar' || sp === 'birch' ? 1.4 : 1 };
    t.userData.tree = tree;
    if (fallen) {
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
      if (STATION_SITES.some((s) => Math.hypot(x - s.x, z - s.z) < 12) || inStream(x, z, 0.5)) { tmp.scale.setScalar(0); tmp.updateMatrix(); rocks.setMatrixAt(i, tmp.matrix); continue; }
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
  const houses = [];   // where the buildings stand (they can be set on fire)
  if (style) {
    for (let [hx, hz] of style.list) {
      // Never across a stream or canal: a house on the bank is moved back from it, away from
      // our line, until its whole footprint (any way round) is on dry ground.
      const R = Math.hypot(style.size[0], style.size[1]) / 2 + 1;
      for (let k = 0; k < 40 && [0, 1, 2, 3, 4, 5, 6, 7].some((a) => inStream(hx + Math.cos(a * 0.785) * R, hz + Math.sin(a * 0.785) * R) || inStream(hx, hz)); k++) hz -= 1;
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
      r.userData.roof = true;
      g.add(r);
      g.position.set(hx, y, hz);
      g.rotation.y = rng() * Math.PI;
      root.add(g);
      // Each piece of wall can be knocked down by shellfire (game.js blastHouses): its body, its
      // strength and how tall it stood are kept with it.
      const house = { x: hx, y, z: hz, L, W, h: Math.max(...g.children.map((c) => c.geometry.parameters.height || 0)) - 0.3, rot: g.rotation.y, group: g, segs: [], mat: style.mat };
      houses.push(house);
      g.updateMatrixWorld(true);
      g.children.forEach((c) => {
        props.push(c);
        const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
        c.matrixWorld.decompose(p, q, s);
        const gp = c.geometry.parameters;
        const body = addStaticBox(p, { x: gp.width / 2, y: gp.height / 2, z: gp.depth / 2 }, q);
        house.segs.push({ mesh: c, body, h0: gp.height, hp: c.userData.roof ? 80 : 60 + gp.height * 22, roof: !!c.userData.roof, down: false, house });
      });
    }
  }

  // Terrace walls (Monte Cassino): dry-stone walls holding up each terrace, broken by gaps and shell
  // holes and kept out of gullies. Solid to bullets, and cover the attackers drop behind.
  const walls = [];
  for (const f of MAP.features || []) {
    if (f.type !== 'terraces' || !f.walls) continue;
    const wrng = mulberry32(MAP.seed + 31), LEN = 3.4, max = f.n * 50;
    const wm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), lam(0xffffff), max);
    const cols = [0x8f887b, 0x7d776c, 0x9b9486, 0x857d70].map((c) => new THREE.Color(c));
    const gully = (x, z) => (MAP.features || []).some((g) => g.type === 'ridge' && g.h < 0 && Math.hypot(x - g.x1 - (g.x2 - g.x1) * Math.max(0, Math.min(1, ((x - g.x1) * (g.x2 - g.x1) + (z - g.z1) * (g.z2 - g.z1)) / ((g.x2 - g.x1) ** 2 + (g.z2 - g.z1) ** 2))), z - g.z1 - (g.z2 - g.z1) * Math.max(0, Math.min(1, ((x - g.x1) * (g.x2 - g.x1) + (z - g.z1) * (g.z2 - g.z1)) / ((g.x2 - g.x1) ** 2 + (g.z2 - g.z1) ** 2)))) < g.w * 1.8);
    let k = 0;
    for (let n = 0; n < f.n; n++) {
      for (let x = -80 + wrng() * LEN; x < 80; x += LEN) {
        if (wrng() < 0.16) continue; // fallen in, or a gap where the path goes up
        const zTop = terraceEdge(f, n, x), z = zTop + f.edge * f.step * 0.5;
        if (z < -165 || gully(x, z) || STATION_SITES.some((st) => Math.hypot(x - st.x, z - st.z) < 9)) continue;
        if (craters.some((c) => Math.hypot(x - c.x, z - c.z) < c.r * 1.1)) continue;
        const foot = heightAt(x, zTop + f.edge * f.step), top = heightAt(x, zTop - 0.6) + 0.25 + wrng() * 0.2;
        if (top - foot < 0.6) continue;
        const slope = f.a * f.k * Math.cos(x * f.k);
        tmp.position.set(x + LEN / 2, (foot - 0.4 + top) / 2, z);
        tmp.rotation.set(0, -Math.atan(slope), (wrng() - 0.5) * 0.04);
        tmp.scale.set(LEN * (0.9 + wrng() * 0.1), top - foot + 0.4, 0.55);
        tmp.updateMatrix(); wm.setMatrixAt(k, tmp.matrix); wm.setColorAt(k, cols[(wrng() * 4) | 0]);
        walls.push({ x: x + LEN / 2, z });
        if (++k >= max) break;
      }
    }
    wm.count = k; root.add(wm); props.push(wm); wm.updateMatrixWorld(true);
  }

  // Burning tank wrecks: permanent fires that keep the field smoky.
  const wrecks = [];
  const hullMat = lam(MAP.id === 'desert' ? 0x8a7a52 : 0x3b3d33), trackMat = lam(0x2a2826);
  for (let [wx, wz, ry, tilt] of MAP.wrecks) {
    for (let k = 0; k < 20 && [-3, 0, 3].some((d) => inStream(wx + d * Math.sin(ry), wz + d * Math.cos(ry), 0.5)); k++) wz -= 1;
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
    for (const c of g.children) { c.userData.metal = true; props.push(c); }
    const q = new THREE.Quaternion().setFromEuler(g.rotation);
    addStaticBox({ x: wx, y: g.position.y + 0.9, z: wz }, { x: 1.7, y: 0.9, z: 2.6 }, q);
    wrecks.push(new THREE.Vector3(wx + 0.3, g.position.y + 1.9, wz - 0.3));
  }

  if (MAP.sea) addSeaFront(root, rng, wrecks, hullMat);
  if (MAP.ship) addBattleship(root, props, addStaticBox);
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
      for (const c of g.children) { c.userData.surface = 'stone'; props.push(c); }
      addStaticBox({ x: bx, y: g.position.y + 1.3, z: bz }, { x: 3.2, y: 1.5, z: 2.7 }, new THREE.Quaternion().setFromEuler(g.rotation));
    }
  }

  return {
    root, bodies, props, wrecks, houses, walls, hemi, sun, smokeMat, trees, nestBags, bagMesh: bags,
    update(t, wind = 1) {
      for (const m of smokes) {
        m.position.x = m.userData.base.x + Math.sin(t * 0.3 + m.userData.k * 0.7) * 0.8;
        m.rotation.y = t * 0.05 + m.userData.k;
      }
      // Standing trees sway; harder in a gale.
      const amp = 0.006 + Math.max(0, wind - 1) * 0.012;
      // Each sways at its own pace (tall poplars and birches more than oaks); gusts roll across
      // the field, a hit tree shudders, and the leaves turn in the wind.
      const dtt = Math.min(0.1, Math.max(0, t - (this.lastT ?? t))); this.lastT = t;
      for (const tr of trees) {
        if (!tr.alive || tr.fall) continue;
        const gust = 0.75 + 0.5 * Math.sin(t * 0.35 + tr.pos.x * 0.03);
        const a = amp * tr.stiff * gust;
        let sz = Math.sin(t * (1.1 + wind * 0.25) + tr.ph) * a, sx = Math.sin(t * 0.8 + tr.ph * 1.7) * a * 0.6;
        if (tr.shake > 0) { tr.shake = Math.max(0, tr.shake - dtt * 2.5); sz += Math.sin(t * 31 + tr.ph) * 0.03 * tr.shake; sx += Math.cos(t * 27) * 0.02 * tr.shake; }
        tr.group.rotation.z = tr.lean + sz;
        tr.group.rotation.x = sx;
        if (tr.crown && tr.leaf != null) tr.crown.rotation.y = Math.sin(t * 1.9 + tr.ph * 2.3) * a * 1.5;
      }
    },
    dispose() {
      scene.remove(root);
      for (const b of bodies) world.removeBody(b);
      root.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        // Per-building wall boxes are one-off geometries.
        if (o.isMesh && o.geometry && (o.userData.own || (o.geometry.type === 'BoxGeometry' && !Object.values(TREE).includes(o.geometry)))) o.geometry.dispose();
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
  const open = MAP.sea.open;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1800, open ? 1800 : 900), new THREE.MeshLambertMaterial({ color: open ? 0x3f5a66 : 0x4d6266 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, level, open ? 0 : z0 + 440);
  root.add(sea);
  if (open) { addWarships(root, rng, level); return; }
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
  const add = (w, h, d, x, y, z, mat = steel, rx = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.x = rx; g.add(m); m.userData.metal = true; props.push(m); return m; };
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
    const add = (w, h, d, px, py, pz, mat = body) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(px, py, pz); g.add(m); m.userData.surface = 'wood'; props.push(m); return m; };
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

/** Open ocean round the battleship: her escorts, destroyers and a cruiser, keeping station. */
function addWarships(root, rng, level) {
  const grey = lam(0x5f666b), dark = lam(0x464c50);
  for (let i = 0; i < 9; i++) {
    const big = i < 2, L = big ? 150 : 90 + rng() * 25;
    const a = (i / 9) * Math.PI * 2 + rng() * 0.4, R = 300 + rng() * 260;
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(L * 0.11, 5, L), grey); hull.position.y = 1.5; g.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(L * 0.055, L * 0.18, 4), grey); bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.position.set(0, 1.5, L * 0.59); g.add(bow);
    const sup = new THREE.Mesh(new THREE.BoxGeometry(L * 0.07, big ? 12 : 8, L * 0.2), dark); sup.position.set(0, big ? 9 : 7, L * 0.08); g.add(sup);
    const fun = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.7, 7, 6), dark); fun.position.set(0, 9, -L * 0.08); g.add(fun);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 14, 4), dark); mast.position.set(0, 16, L * 0.12); g.add(mast);
    g.position.set(Math.cos(a) * R, level, Math.sin(a) * R);
    g.rotation.y = Math.PI + (rng() - 0.5) * 0.2;   // all on the same heading as the flagship
    root.add(g);
  }
}

/**
 * The battleship's own upperworks round the guns: a low turret forward with its long guns, and
 * aft the bridge tower, the funnel and the mast. They stop bullets. The deck itself is the
 * terrain (terrain.js), with a rail along its edges.
 */
function addBattleship(root, props, addStaticBox) {
  const grey = lam(0x6a7176), dark = lam(0x4a5054), steel = lam(0x3f4447);
  const add = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; root.add(m); m.userData.metal = true; props.push(m); return m; };
  const deckY = (z) => heightAt(0, z);
  // Turret forward, trained out over the bow.
  for (const [tz, raised] of [[-74, 0], [-104, 0]]) {
    const y = deckY(tz) + raised;
    add(new THREE.CylinderGeometry(6.5, 6.5, 1.6, 14), dark, 0, y + 0.8, tz);
    add(new THREE.BoxGeometry(10, 3.2, 11), grey, 0, y + 3, tz);
    for (const x of [-2.6, 0, 2.6]) {
      const b = add(new THREE.CylinderGeometry(0.42, 0.55, 15, 8), steel, x, y + 3.4, tz - 12);
      b.rotation.x = Math.PI / 2 - 0.06;
    }
    addStaticBox({ x: 0, y: y + 2.4, z: tz }, { x: 5, y: 2.4, z: 5.5 });
  }
  // Aft: the bridge tower, funnel and mast, behind the guns.
  const ay = deckY(30);
  add(new THREE.BoxGeometry(18, 7, 16), grey, 0, ay + 3.5, 36);
  add(new THREE.BoxGeometry(12, 6, 10), grey, 0, ay + 10, 34);
  add(new THREE.BoxGeometry(14, 2.2, 7), dark, 0, ay + 14, 31);       // the bridge, its windows
  add(new THREE.BoxGeometry(14.2, 0.7, 7.2), steel, 0, ay + 14.3, 31);
  add(new THREE.CylinderGeometry(3, 3.6, 12, 8), dark, 0, ay + 13, 44);
  add(new THREE.CylinderGeometry(0.4, 0.5, 26, 6), steel, 0, ay + 22, 28);
  add(new THREE.BoxGeometry(9, 0.3, 0.3), steel, 0, ay + 30, 28);
  addStaticBox({ x: 0, y: ay + 4, z: 36 }, { x: 9, y: 4, z: 8 });
  // Secondary guns in tubs along the sides.
  for (const z of [-40, 10]) for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(2.2, 2.4, 1.1, 10), dark, s * 24, deckY(z) + 0.55, z);
    const b = add(new THREE.CylinderGeometry(0.15, 0.18, 4, 6), steel, s * 24, deckY(z) + 1.6, z - 1.8);
    b.rotation.x = Math.PI / 2 - 0.4;
  }
  // The rail along the deck edge.
  const pts = (s) => { const a = []; for (let z = -176; z <= 50; z += 4) { const hw = shipBeam(z) - 0.4; if (hw > 0.5) a.push(new THREE.Vector3(s * hw, heightAt(0, z) + 1, z)); } return a; };
  const railMat = new THREE.LineBasicMaterial({ color: 0x3a3f42 });
  for (const s of [-1, 1]) for (const dy of [0, -0.5]) root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts(s).map((p) => p.clone().setY(p.y + dy))), railMat));
}
