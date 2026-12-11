import * as THREE from 'three';
import * as CANNON from 'cannon-es';

// Deterministic PRNG so terrain/craters are identical every run.
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Machine-gun nests along the line. facing: yaw of the nest's centre line (+ = left).
// `mound`: [height, spread] of the rise of ground the nest is dug into. A map can set its own
// `sites` (same ids, left to right); setMap copies them into this list, so everything that holds
// on to it (or to one of its sites) follows the map.
const DEFAULT_SITES = [
  { id: 'L', name: 'LEFT NEST', x: -26, z: 3, facing: -0.2, mound: [1.6, 110] },
  { id: 'C', name: 'CENTRE', x: 0, z: 0, facing: 0, mound: [2.2, 220] },
  { id: 'R', name: 'RIGHT NEST', x: 26, z: 2, facing: 0.2, mound: [1.6, 110] },
];
export const STATION_SITES = DEFAULT_SITES.map((s) => ({ ...s }));

// How the nests are built (environment.js): 'horseshoe' (the usual open-backed ring of bags),
// 'ring' (closed all round), 'deep' (thick and high, for a position held for weeks), 'hasty' (a
// thin, gappy layer: no time to dig), 'pit' (the gun dug in below a low lip) or 'wall' (a straight
// breastwork, as along a trench line). A site's own `nest` wins, then the mission's (set here
// before the map loads), then the map's; a nest inside a shelter is always a horseshoe.
export const NEST = { style: null };
export const NEST_STYLES = ['horseshoe', 'ring', 'deep', 'hasty', 'pit', 'wall'];

// ---- maps: each one shapes the ground, colours it and decides what stands on it (environment.js).
export const MAPS = {
  fields: {
    name: 'Hedgerow Fields', seed: 1944, craters: 26, amp: 1, dunes: 0,
    palette: [0x5b6b34, 0x6e6239, 0x4a3f2a],
    trees: { n: 70, kind: 'broadleaf', field: 0, fallen: 0.45 }, hedgehogs: 22, houses: 'farm', rocks: 0,
    wrecks: [[-32, -72, 0.6, 0.12], [27, -46, -0.9, -0.08], [55, -105, 2.2, 0.2]],
    weather: ['clear', 'clear', 'rain', 'fog', 'snow', 'wind'],
    // A brook winding across no-man's land between the wire belts; rainwater in a few shell holes.
    water: { streams: [{ z: -41, a1: 4.5, k1: 0.031, a2: 2, k2: 0.083, ph: 0.7, w: 4, d: 1.15, flow: 0.55 }], ponds: 0.35 },
  },
  desert: {
    nest: 'ring', name: 'Desert Ridge', seed: 1943, craters: 16, amp: 0.7, dunes: 1.6,
    palette: [0xc9a96e, 0xbb9659, 0x8a6a44],
    trees: { n: 14, kind: 'palm', field: 0.3, fallen: 0 }, hedgehogs: 10, houses: 'adobe', rocks: 40,
    wrecks: [[-38, -80, 0.4, 0.1], [30, -58, -1.2, -0.06]],
    weather: ['clear', 'clear', 'wind', 'sandstorm'],
    presets: { clear: { sky: 0xc9bd9c, sun: 2.1, hemi: 1.5, far: 300 }, wind: { sky: 0xbfae88 } },
    // The line holds a low, stony ridge across the desert: a long gentle face falling to the flat
    // ground in front, the crest dying away to the right. Too rocky to dig: the nests are stone
    // sangars. A dry wadi winds up out of the desert toward the left flank: dead ground the centre
    // and right can't see into, that the left gun on its outcrop looks straight down.
    features: [
      { type: 'crest', z: -2, a: 3, k: 0.05, h: 4.2, wf: 16, wb: 26, fadeR: [15, 70, 0.6] },
      { type: 'path', pts: [[-72, -150], [-52, -96], [-45, -46], [-36, -16]], h: -5, w: 3 }, // the wadi
    ],
    sangar: true,
    sites: [
      { id: 'L', name: 'OUTCROP', x: -27, z: -3, facing: -0.3, mound: [2.8, 30] },
      { id: 'C', name: 'RIDGE', x: 0, z: 0, facing: 0, mound: [0.4, 60] },
      { id: 'R', name: 'RIDGE END', x: 28, z: -16, facing: 0.2, mound: [0.5, 40] },
    ],
  },
  forest: {
    nest: 'pit', name: 'Frozen Forest', seed: 1945, craters: 18, amp: 1.35, dunes: 0,
    palette: [0xc4cacb, 0xaeb6b8, 0x5a5346],
    trees: { n: 165, kind: 'pine', field: 0.38, fallen: 0.15 }, hedgehogs: 8, houses: 'cabin', rocks: 10,
    wrecks: [[-30, -86, 0.9, 0.08]],
    weather: ['snow', 'snow', 'blizzard', 'fog', 'clear'],
    water: { streams: [{ z: -72, a1: 5, k1: 0.027, a2: 2.4, k2: 0.07, ph: 2.1, w: 4.4, d: 1.1, ice: true }], ponds: 0.2, ice: true },
    // The line holds the edge of the woods on a low rise, the open snowfield in front: trees close
    // beside the guns and thick behind them. The centre gun is in a log dugout roofed with logs and
    // snow, firing through the slit under the roof; the left is up on a knoll, the right lower and
    // forward, at the tip of the trees.
    features: [{ type: 'crest', z: 2, a: 4, k: 0.04, h: 2.2, wf: 30, wb: 40 }],
    woods: [{ x: 0, z: 26, rx: 100, rz: 20, n: 75, rect: true }, { x: 0, z: 1, rx: 75, rz: 5, n: 22, rect: true }],
    sites: [
      { id: 'L', name: 'KNOLL', x: -27, z: -2, facing: -0.2, mound: [4.6, 50] },
      { id: 'C', name: 'DUGOUT', x: 0, z: 2, facing: 0, mound: [0.6, 80], arc: 0.95, shelter: 'dugout' },
      { id: 'R', name: 'TREELINE', x: 27, z: -9, facing: 0.2, mound: [0.4, 40] },
    ],
  },
  town: {
    name: 'Ruined Town', seed: 1946, craters: 22, amp: 0.35, dunes: 0,
    palette: [0x6d6a5e, 0x7c7465, 0x48443b],
    trees: { n: 26, kind: 'broadleaf', field: 0.2, fallen: 0.6 }, hedgehogs: 26, houses: 'town', rocks: 30,
    wrecks: [[-12, -78, 1.5, 0.05], [34, -48, -0.6, -0.04], [-50, -60, 0.2, 0.1]],
    weather: ['rain', 'fog', 'clear', 'rain'],
    // A straight canal through the ruins.
    water: { streams: [{ z: -43, a1: 0.8, k1: 0.02, a2: 0, k2: 0, ph: 0, w: 3.4, d: 1.4, flow: 0.25, canal: true }], ponds: 0.3 },
    // The left gun is dug in on the ground floor of a gutted corner house and fires out through
    // the blown-in front wall: walls on three sides shield it from blasts, but they also narrow
    // what it can reach (`arc`, half-angle the crew will swing to; `shelter`, environment.js).
    sites: [
      { id: 'L', name: 'CORNER HOUSE', x: -27, z: 4, facing: -0.15, mound: [0.6, 60], arc: 1.0, shelter: 'house' },
      { id: 'C', name: 'CENTRE', x: 0, z: 0, facing: 0, mound: [2.2, 220] },
      { id: 'R', name: 'RIGHT NEST', x: 26, z: 2, facing: 0.2, mound: [1.6, 110] },
    ],
  },
  hill: {
    nest: 'ring', name: 'Hill 112', seed: 1947, craters: 75, amp: 1.15, dunes: 0,
    palette: [0x4d4636, 0x5b4e39, 0x2f2920],
    trees: { n: 55, kind: 'stump', field: 0.35, fallen: 0.5 }, hedgehogs: 14, houses: 'farm', rocks: 0,
    wrecks: [[-32, -72, 0.6, 0.12], [27, -46, -0.9, -0.08], [55, -105, 2.2, 0.2], [-8, -112, 2.6, 0.15]],
    weather: ['rain', 'fog', 'clear', 'wind'],
    water: { streams: [], ponds: 0.4 }, // flooded shell holes
    // The line holds the top of the hill: the ground falls away in front to the valley the attack
    // comes up from, and behind to the reverse slope. The guns stand at different heights: the
    // centre on the summit at the edge of the shattered copse, the left forward and lower on a
    // spur, the right on the shoulder at the head of a draw that runs down the slope: dead ground
    // the other two guns can't see into, and only the right gun can cover.
    summit: { x: 2, z: 6, h: 9, sx: 62, sz: 58,
      ridges: [{ x1: -14, z1: 2, x2: -38, z2: -50, h: 1.2, w: 7 },     // the spur
        { x1: 20, z1: -16, x2: 36, z2: -100, h: -4.5, w: 6 }] },      // the draw
    sites: [
      { id: 'L', name: 'FORWARD SPUR', x: -30, z: -24, facing: -0.3, mound: [0.8, 40] },
      { id: 'C', name: 'SUMMIT', x: 2, z: 4, facing: 0, mound: [0.6, 60] },
      { id: 'R', name: 'RIGHT SHOULDER', x: 34, z: -14, facing: 0.25, mound: [0.6, 60] },
    ],
    woods: [{ x: 2, z: 15, rx: 15.6, rz: 12, n: 26, sp: 'stump' }], // the shell-stripped copse on the summit
  },
  bluffs: {
    name: 'Omaha Bluffs', seed: 1906, craters: 48, amp: 0.8, dunes: 0,
    palette: [0x667640, 0x7a7448, 0x4c4130],
    trees: { n: 60, kind: 'broadleaf', field: 0.15, fallen: 0.35 }, hedgehogs: 46, houses: 'farm', rocks: 12,
    wrecks: [[-36, -74, 0.7, 0.1], [30, -52, -1.1, -0.06]],
    weather: ['wind', 'clear', 'fog', 'rain'],
    // The line is on the crest: behind it the bluff drops to the beach, the sea and the fleet.
    // `bluff` is the height of the sand below; the obstacles stand on the beach (environment.js).
    bluff: -13, sea: { level: -13.3, z: 44 }, bunkers: true,
    water: { streams: [], ponds: 0.3 },
    // Along the uneven crest: the left gun in a captured concrete bunker on a knob of the bluff,
    // its slit turned inland; the centre on the crest; the right lower, forward on the slope.
    sites: [
      { id: 'L', name: 'BUNKER', x: -27, z: 3, facing: -0.2, mound: [4.2, 40], arc: 0.95, shelter: 'bunker' },
      { id: 'C', name: 'CREST', x: 0, z: 0, facing: 0, mound: [1.4, 100] },
      { id: 'R', name: 'FORWARD SLOPE', x: 26, z: -9, facing: 0.2, mound: [0.4, 40] },
    ],
  },
  canal: {
    nest: 'hasty', name: 'Caen Canal', seed: 1916, craters: 10, amp: 0.55, dunes: 0,
    palette: [0x5f7238, 0x6d6a3c, 0x4a3f2a],
    trees: { n: 80, kind: 'broadleaf', field: 0.22, fallen: 0.2 }, hedgehogs: 0, houses: 'farm', rocks: 0,
    wrecks: [],
    weather: ['clear', 'fog', 'clear', 'wind'],
    // A deep, straight ship canal across the front, crossed by one bridge (see `bridge`): men
    // wade the canal slowly or rush the bridge. Gliders lie on our bank (environment.js).
    water: { streams: [{ z: -40, a1: 0, k1: 0, a2: 0, k2: 0, ph: 0, w: 5, d: 2.4, flow: 0.12, canal: true }], ponds: 0.1 },
    bridge: { x: 0, z: -40, half: 3.2, len: 9 }, gliders: true,
  },
  ruins: {
    nest: 'deep', name: 'Stalingrad', seed: 1942, craters: 70, amp: 0.3, dunes: 0,
    palette: [0x6d675c, 0x7b7366, 0x403b34],
    trees: { n: 24, kind: 'stump', field: 0.3, fallen: 0.6 }, hedgehogs: 30, houses: 'ruins', rocks: 70,
    wrecks: [[-18, -70, 1.1, 0.1], [36, -96, -0.7, -0.08], [-40, -118, 2.4, 0.12]],
    weather: ['clear', 'wind', 'fog', 'rain'],
    // Gutted blocks of flats, the grain elevator and factory chimneys on the skyline; behind our
    // line the bank drops to the Volga (`sea.river`: barges instead of a fleet).
    bluff: -6, sea: { level: -6.3, z: 40, river: true }, landmarks: 'stalingrad',
    water: { streams: [], ponds: 0.25 },
  },
  cassino: {
    nest: 'deep', name: 'Monte Cassino', seed: 1949, craters: 85, amp: 1.5, dunes: 0,
    palette: [0x5f5e45, 0x6c644a, 0x3a332a],
    trees: { n: 45, kind: 'stump', field: 0.3, fallen: 0.5 }, hedgehogs: 0, houses: 'town', rocks: 90,
    wrecks: [[-34, -88, 0.8, 0.12]],
    weather: ['rain', 'clear', 'fog', 'wind'],
    // Rocky, shell-torn slopes below the mountain; the ruined abbey on its summit (environment.js).
    massif: { x: -15, z: -215, h: 62 }, landmarks: 'abbey',
    water: { streams: [], ponds: 0.45 },
    // The slope climbs toward the mountain in old terraces, each held up by a stone wall: the attack
    // comes down them at us, and men drop behind the walls. The guns are at very different heights:
    // the left high on a rock knoll, the centre on a terrace, the right low in the mouth of a ravine
    // that runs straight up the mountainside, the one gun that can see up it. Stone sangars.
    features: [
      { type: 'terraces', z0: -24, step: 13, rise: 1.5, edge: 0.22, n: 9, k: 0.04, a: 3, walls: true },
      { type: 'ridge', x1: 28, z1: 6, x2: 46, z2: -150, h: -5.5, w: 5 },      // the ravine
    ],
    sangar: true,
    sites: [
      { id: 'L', name: 'ROCK KNOLL', x: -28, z: -4, facing: -0.2, mound: [6, 45] },
      { id: 'C', name: 'TERRACE', x: 0, z: 2, facing: 0, mound: [0.8, 60] },
      { id: 'R', name: 'RAVINE', x: 28, z: -4, facing: 0.15, mound: [0.3, 40] },
    ],
  },
  island: {
    nest: 'pit', name: 'Pacific Island', seed: 1950, craters: 30, amp: 0.9, dunes: 0,
    palette: [0x4f6a2c, 0x5f7234, 0x4a3e28],
    // Jungle: palms and broad-leaved trees thick out in front, the line on a coral ridge above
    // the beach where the landing came ashore, and the fleet lying off it.
    trees: { n: 150, kind: 'palm', field: 0.4, fallen: 0.2 }, hedgehogs: 0, houses: null, rocks: 24,
    wrecks: [[-30, -80, 0.7, 0.1]],
    weather: ['clear', 'rain', 'clear', 'wind', 'fog'],
    presets: { clear: { sky: 0xa6c0cc, sun: 2.0, hemi: 1.5 }, rain: { sky: 0x7f8f92 } },
    bluff: -13, sea: { level: -13.3, z: 44 },
    water: { streams: [], ponds: 0.3 },
    // Knolls along the ridge with jungle closing in on both flanks: the left gun high on a knoll,
    // the centre on the ridge, the right in a coconut-log bunker roofed with logs and earth.
    woods: [{ x: -70, z: -28, rx: 22, rz: 28, n: 34 }, { x: 70, z: -30, rx: 22, rz: 28, n: 34 }],
    sites: [
      { id: 'L', name: 'KNOLL', x: -27, z: -2, facing: -0.2, mound: [4.6, 45] },
      { id: 'C', name: 'RIDGE', x: 0, z: 1, facing: 0, mound: [1.0, 90] },
      { id: 'R', name: 'LOG BUNKER', x: 27, z: 0, facing: 0.2, mound: [0.6, 40], arc: 0.95, shelter: 'palmlogs' },
    ],
  },
  battleship: {
    name: 'Battleship', seed: 1951, craters: 0, amp: 0, dunes: 0,
    palette: [0x7a7464, 0x827b6a, 0x6a655a],
    // At sea: the three guns are anti-aircraft mounts on the deck of a battleship, and the
    // attack comes from the air. heightAt gives the deck; everything else is open water.
    trees: { n: 0, kind: 'palm', field: 0, fallen: 0 }, hedgehogs: 0, houses: null, rocks: 0, wrecks: [],
    weather: ['clear', 'clear', 'wind', 'rain'],
    presets: { clear: { sky: 0xa2bccb, sun: 2.0, hemi: 1.5, far: 320 }, wind: { sky: 0x93a8b3 } },
    ship: true, sea: { level: -9, z: 0, open: true }, noWire: true, noLine: true, noSquad: true, noAirborne: true,
    water: { streams: [], ponds: 0 },
  },
};
export let MAP = MAPS.fields;
/** Half the beam of the battleship's deck at z (0 off the ends), and the deck's height there. */
export function shipBeam(z) {
  if (z < -60) return 32 * Math.sqrt(Math.max(0, (z + 180) / 120));
  if (z > 38) return 32 * Math.sqrt(Math.max(0, 1 - (z - 38) / 14));
  return 32;
}
function shipHeight(x, z) {
  const hw = shipBeam(z), deck = Math.max(0, (-z - 50) * 0.025);
  const out = Math.abs(x) - hw;
  if (out < 0) return deck;
  return out < 2.5 ? deck - out * 4 : -24;
}
/** True on the bridge deck's footprint, where the canal's trough and water give way to the deck. */
export function onBridge(x, z) { const B = MAP.bridge; return !!B && Math.abs(x - B.x) < B.half && Math.abs(z - B.z) < B.len; }
export const craters = [];
/** Streams on the current map (see MAPS[...].water). */
export let streams = [];
const NO_WATER = { streams: [], ponds: 0 };

/** Centre line of a stream: z as a function of x. */
export function streamZ(s, x) { return s.z + Math.sin(x * s.k1 + s.ph) * s.a1 + Math.sin(x * s.k2 + s.ph * 2.3) * s.a2; }
/** True if (x, z) is in a stream or on its banks (`pad` metres more), bridge decks excepted:
 *  where buildings, trees, wrecks and obstacles mustn't be put. */
export function inStream(x, z, pad = 0) {
  if (onBridge(x, z)) return false;
  for (const s of streams) if (streamDist(s, x, z) < s.w * 1.05 + pad) return true;
  return false;
}
/** Horizontal distance from (x, z) to the stream's centre line (good enough for gentle bends). */
function streamDist(s, x, z) {
  const dzdx = Math.cos(x * s.k1 + s.ph) * s.a1 * s.k1 + Math.cos(x * s.k2 + s.ph * 2.3) * s.a2 * s.k2;
  return Math.abs(z - streamZ(s, x)) / Math.sqrt(1 + dzdx * dzdx);
}

/** Switch the active map: the height function and crater field change with it. */
export function setMap(id) {
  MAP = MAPS[id] || MAPS.fields;
  MAP.id = id in MAPS ? id : 'fields';
  (MAP.sites || DEFAULT_SITES).forEach((d, i) => {
    Object.assign(STATION_SITES[i], { arc: 0, shelter: null }, d);
    STATION_SITES[i].nest = d.nest || (d.shelter ? 'horseshoe' : NEST.style || MAP.nest || 'horseshoe');
  });
  craters.length = 0;
  const water = MAP.water || NO_WATER;
  streams = water.streams;
  const rng = mulberry32(MAP.seed);
  for (let i = 0; i < MAP.craters; i++) {
    const c = { x: (rng() - 0.5) * 150, z: -12 - rng() * 140, r: 2.5 + rng() * 4, d: 0.6 + rng() * 1.1 };
    const wet = rng();
    if (MAP.sites ? STATION_SITES.some((s) => Math.hypot(c.x - s.x, c.z - s.z) < 10) : Math.hypot(c.x, c.z) < 10) continue; // never right in front of a gun
    if (streams.some((s) => streamDist(s, c.x, c.z) < s.w * 1.6 + c.r)) continue; // keep the banks whole
    c.pond = c.d > 0.9 && wet < water.ponds; // rainwater (or ice) lying in the bottom
    craters.push(c);
  }
}
setMap('fields');

// Height function shared by visuals, physics and AI.
export function heightAt(x, z, ground = false) {
  if (MAP.ship) return shipHeight(x, z);
  let h = baseHeight(x, z);
  if (!ground && onBridge(x, z)) return h + 0.35; // the deck (the mesh and the physics keep the canal under it)
  // Stream channels: a smooth trough whose bottom lies `d` below the banks.
  for (let i = 0; i < streams.length; i++) {
    const s = streams[i], t = streamDist(s, x, z) / (s.w * 1.4);
    if (t < 1) h -= s.d * (s.canal ? (t < 0.62 ? 1 : 0.5 * (1 + Math.cos(Math.PI * (t - 0.62) / 0.38))) : 0.5 * (1 + Math.cos(Math.PI * t)));
  }
  return h;
}

/**
 * Height of the water surface at (x, z), or -Infinity if it is dry there.
 * Streams run 45% of their depth below the banks; flooded craters fill to 45%.
 */
export function waterLevel(x, z) {
  if (MAP.ship) return Math.abs(x) > shipBeam(z) ? MAP.sea.level : -Infinity;
  if (onBridge(x, z)) return -Infinity;
  for (let i = 0; i < streams.length; i++) {
    const s = streams[i];
    if (streamDist(s, x, z) < s.w * 0.86) return baseHeight(x, streamZ(s, x)) - s.d * 0.45;
  }
  for (let i = 0; i < craters.length; i++) {
    const c = craters[i];
    if (!c.pond) continue;
    const dx = x - c.x, dz = z - c.z;
    if (dx * dx + dz * dz < c.r * c.r * 0.45) return pondLevel(c);
  }
  return -Infinity;
}
export function pondLevel(c) { return c.level ?? (c.level = heightAt(c.x, c.z) + c.d * 0.42); }
/** True if a point at height y is under water. */
export function underWater(x, y, z) { return y < waterLevel(x, z); }

function baseHeight(x, z) {
  let h = 0;
  const A = MAP.amp;
  h += (Math.sin(x * 0.045) * 1.2 + Math.cos(z * 0.038) * 1.0) * A;
  h += (Math.sin(x * 0.13 + z * 0.07) * 0.35 + Math.cos(x * 0.09 - z * 0.15) * 0.3) * A;
  // Sand dunes: long ridges across the field.
  if (MAP.dunes) h += (Math.sin(x * 0.06 + z * 0.025) * 0.9 + Math.sin(z * 0.11 - x * 0.02) * 0.45) * MAP.dunes * Math.min(1, Math.max(0, -z - 8) / 25);
  // The rise each nest is dug into (the centre's is the defensive hill), and the ground rising
  // behind the line, unless the line is on a summit.
  for (let i = 0; i < STATION_SITES.length; i++) {
    const st = STATION_SITES[i], m = st.mound;
    h += m[0] * Math.exp(-((x - st.x) ** 2 + (z - st.z) ** 2) / m[1]);
    if (st.nest === 'pit') h -= 0.55 * Math.exp(-((x - st.x) ** 2 + (z - st.z) ** 2) / 4.5); // dug in
  }
  if (MAP.features) for (const f of MAP.features) h += feature(f, x, z);
  if (MAP.summit) {
    const S = MAP.summit;
    h += S.h * Math.exp(-((x - S.x) ** 2) / (2 * S.sx * S.sx) - ((z - S.z) ** 2) / (2 * S.sz * S.sz));
    for (const r of S.ridges) h += r.h * ridgeK(r, x, z);
  } else h += Math.max(0, z) * 0.08;
  // Distant ridges framing the battlefield.
  h += Math.max(0, Math.abs(x) - 70) * 0.25;
  h += Math.max(0, -z - 165) * 0.3;
  // A mountain massif across the far end of the field.
  if (MAP.massif) {
    const M = MAP.massif;
    h += M.h * Math.exp(-((x - M.x) ** 2) / 3500 - ((z - M.z) ** 2) / 1600) + Math.max(0, -z - 120) * 0.25 * (1 + Math.sin(x * 0.04));
  }
  // The bluff: from an uneven crest behind our line the ground falls away to the beach.
  if (MAP.bluff) {
    const crest = 21 + Math.sin(x * 0.05) * 2.5 + Math.sin(x * 0.13 + 1) * 1.2;
    let s = Math.min(1, Math.max(0, (z - crest) / 17));
    s = s * s * (3 - 2 * s);
    if (s > 0) h = h * (1 - s) + (MAP.bluff - Math.max(0, z - 40) * 0.05 + Math.sin(x * 0.3 + z * 0.2) * 0.4 * (1 - s)) * s;
  }
  for (const c of craters) {
    const dx = x - c.x, dz = z - c.z;
    const q = (dx * dx + dz * dz) / (c.r * c.r);
    if (q < 1.6) {
      h -= c.d * Math.max(0, 1 - q);          // bowl
      h += c.d * 0.45 * Math.exp(-((q - 1.1) ** 2) * 12); // rim
    }
  }
  return h;
}

/** A terrace's front edge: the z of the top of the wall holding up terrace `n` (0 = the lowest) at x. */
export function terraceEdge(f, n, x) { return f.z0 + Math.sin(x * f.k) * f.a - (n + 1) * f.step; }

/** Height a landform adds at (x, z): a ridge line across the field (`crest`), stepped terraces
 *  climbing away from the line, a ridge or gully along a segment, or a mound. */
function feature(f, x, z) {
  switch (f.type) {
    case 'crest': {
      const d = z - (f.z + Math.sin(x * f.k) * f.a), w = d < 0 ? f.wf : f.wb;
      let k = 1;
      if (f.fadeR) { const [a, b, m] = f.fadeR; let t = Math.min(1, Math.max(0, (x - a) / (b - a))); k = 1 - m * t * t * (3 - 2 * t); }
      return f.h * k * Math.exp(-(d * d) / (2 * w * w));
    }
    case 'terraces': {
      const t = Math.min(f.n, Math.max(0, (f.z0 + Math.sin(x * f.k) * f.a - z) / f.step));
      const n = Math.floor(t), fr = t - n;
      let s = Math.min(1, Math.max(0, (fr - (1 - f.edge)) / f.edge));
      s = s * s * (3 - 2 * s);
      return f.rise * (n + (n < f.n ? s : 0));
    }
    case 'ridge': return f.h * ridgeK(f, x, z);
    case 'path': { // a winding ridge or gully through several points, fading out only at its two ends
      const P = f.pts, L = f.len || (f.len = P.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - P[i][0], p[1] - P[i][1]), 0));
      let best = Infinity, at = 0, run = 0;
      for (let i = 0; i < P.length - 1; i++) {
        const [x1, z1] = P[i], [x2, z2] = P[i + 1], ax = x2 - x1, az = z2 - z1, l2 = ax * ax + az * az, l = Math.sqrt(l2);
        const t = Math.max(0, Math.min(1, ((x - x1) * ax + (z - z1) * az) / l2));
        const d2 = (x - x1 - ax * t) ** 2 + (z - z1 - az * t) ** 2;
        if (d2 < best) { best = d2; at = (run + t * l) / L; }
        run += l;
      }
      let e = Math.min(1, at / 0.1, (1 - at) / 0.1);
      return f.h * Math.exp(-best / (2 * f.w * f.w)) * e * e * (3 - 2 * e);
    }
    case 'mound': return f.h * Math.exp(-((x - f.x) ** 2 + (z - f.z) ** 2) / f.s);
  }
  return 0;
}

/** 0..1: how much of a ridge (or, with negative height, a draw) along a segment lies at (x, z). */
function ridgeK(r, x, z) {
  const ax = r.x2 - r.x1, az = r.z2 - r.z1, L2 = ax * ax + az * az;
  const t = Math.max(0, Math.min(1, ((x - r.x1) * ax + (z - r.z1) * az) / L2));
  const dx = x - (r.x1 + ax * t), dz = z - (r.z1 + az * t);
  const ends = Math.min(1, t / 0.15, (1 - t) / 0.15);
  return Math.exp(-(dx * dx + dz * dz) / (2 * r.w * r.w)) * ends * ends * (3 - 2 * ends);
}

const SAND = new THREE.Color(0xb3a37a), BARE = new THREE.Color(0x7d6b4c), HULL = new THREE.Color(0x5d6266);
let terrainGeo = null;
let physHF = null;                       // the physics ground, reshaped with fresh craters
const PH = { minX: 0, maxZ: 0, es: 2, nx: 0, nz: 0 };
const T = { minX: -140, maxX: 140, minZ: -230, maxZ: 50, es: 2.5 };

export function createTerrain(scene, world, groundMaterial) {
  // ---- visual mesh: flat shaded, per-face colour jitter for low-poly look
  const { minX, maxX, minZ, maxZ, es } = T;
  const nx = Math.round((maxX - minX) / es), nz = Math.round((maxZ - minZ) / es);
  const positions = [], colors = [];
  const [c1, c2, c3] = MAP.palette.map((h) => new THREE.Color(h));
  const tmp = new THREE.Color();
  const r = mulberry32(7);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const x0 = minX + i * es, x1 = x0 + es, z0 = minZ + j * es, z1 = z0 + es;
      const p = [
        [x0, heightAt(x0, z0, true), z0], [x1, heightAt(x1, z0, true), z0],
        [x1, heightAt(x1, z1, true), z1], [x0, heightAt(x0, z1, true), z1],
      ];
      for (const tri of [[0, 3, 1], [1, 3, 2]]) {
        let cx = 0, cz = 0, cy = 0;
        for (const k of tri) { positions.push(...p[k]); cx += p[k][0]; cy += p[k][1]; cz += p[k][2]; }
        cx /= 3; cy /= 3; cz /= 3;
        // Mud near craters and the no-man's-land strip, grass elsewhere.
        let mud = 0;
        for (const c of craters) {
          const dd = Math.hypot(cx - c.x, cz - c.z) / c.r;
          if (dd < 1.4) mud = Math.max(mud, 1.4 - dd);
        }
        tmp.copy(c1).lerp(c2, Math.min(1, r() * 0.6 + (cz < -10 && cz > -150 ? 0.25 : 0)));
        tmp.lerp(c3, Math.min(1, mud));
        // Sand down on the beach, bare earth on the face of the bluff.
        if (MAP.bluff && cz > 18) tmp.lerp(cy < MAP.bluff + 1.2 ? SAND : BARE, Math.min(1, (cz - 18) / 10));
        // The ship's grey sides below the deck edge; planking lines along the deck.
        if (MAP.ship) { if (cy < -0.4) tmp.copy(HULL); else if (((cx + 140) / 2.5 | 0) % 2) tmp.offsetHSL(0, 0, -0.02); }
        tmp.offsetHSL(0, 0, (r() - 0.5) * 0.04);
        for (let k = 0; k < 3; k++) colors.push(tmp.r, tmp.g, tmp.b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  terrainGeo = geo;
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.receiveShadow = true;
  scene.add(mesh);

  // ---- physics heightfield covering the playable battlefield
  const pMinX = -90, pMaxX = 90, pMinZ = -175, pMaxZ = 25, pes = 2;
  const pnx = Math.round((pMaxX - pMinX) / pes) + 1, pnz = Math.round((pMaxZ - pMinZ) / pes) + 1;
  const data = [];
  for (let i = 0; i < pnx; i++) {
    const row = [];
    // Heightfield local Y maps to world -Z after the -90deg X rotation.
    for (let j = 0; j < pnz; j++) row.push(heightAt(pMinX + i * pes, pMaxZ - j * pes, true));
    data.push(row);
  }
  const hf = new CANNON.Heightfield(data, { elementSize: pes });
  physHF = hf; Object.assign(PH, { minX: pMinX, maxZ: pMaxZ, es: pes, nx: pnx, nz: pnz });
  const body = new CANNON.Body({ mass: 0, material: groundMaterial });
  body.addShape(hf);
  body.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  body.position.set(pMinX, 0, pMaxZ);
  world.addBody(body);
  mesh.userData.body = body;
  return mesh;
}

// Fast analytic ray vs terrain: march then bisect.
export function raycastTerrain(origin, dir, maxDist = 250) {
  let prevT = 0;
  const step = 0.6;
  for (let t = step; t <= maxDist; t += step) {
    const x = origin.x + dir.x * t, y = origin.y + dir.y * t, z = origin.z + dir.z * t;
    if (y < heightAt(x, z)) {
      let a = prevT, b = t;
      for (let k = 0; k < 8; k++) {
        const m = (a + b) / 2;
        const my = origin.y + dir.y * m;
        if (my < heightAt(origin.x + dir.x * m, origin.z + dir.z * m)) b = m; else a = m;
      }
      return b;
    }
    prevT = t;
  }
  return Infinity;
}

/** A fresh shell crater at (x, z), `r` across the bowl and `d` deep: the ground, the drawn
 *  terrain and the physics ground all take its shape. A shell landing in one already there
 *  deepens and widens it a little instead. Returns the crater, or null if none was made. */
export function addCrater(x, z, r, d) {
  if (!terrainGeo || MAP.ship) return null;
  for (const c of craters) {
    if (c.fresh && Math.hypot(c.x - x, c.z - z) < c.r * 0.6) {
      if (c.d >= 1.1) return c;
      c.d = Math.min(1.1, c.d + d * 0.35); c.r = Math.min(3.6, c.r * 1.08);
      reshapeGround(c.x, c.z, c.r * 1.4);
      return c;
    }
  }
  if (craters.length >= MAP.craters + 90) return null;
  const c = { x, z, r, d, fresh: true };
  craters.push(c);
  reshapeGround(x, z, r * 1.4);
  return c;
}

/** A new battle on the same ground: the shell holes of the last one are filled in. */
export function clearFreshCraters() {
  const gone = craters.filter((c) => c.fresh);
  if (!gone.length) return;
  for (let i = craters.length - 1; i >= 0; i--) if (craters[i].fresh) craters.splice(i, 1);
  for (const c of gone) reshapeGround(c.x, c.z, c.r * 1.4);
}

/** Bring the drawn terrain and the physics ground back to heightAt() within `R` of (x, z). */
function reshapeGround(x, z, R) {
  const { minX, minZ, maxX, maxZ, es } = T;
  const nx = Math.round((maxX - minX) / es), nz = Math.round((maxZ - minZ) / es);
  const i0 = Math.max(0, Math.floor((x - R - minX) / es) - 1), i1 = Math.min(nx - 1, Math.floor((x + R - minX) / es) + 1);
  const j0 = Math.max(0, Math.floor((z - R - minZ) / es) - 1), j1 = Math.min(nz - 1, Math.floor((z + R - minZ) / es) + 1);
  if (i0 <= i1 && j0 <= j1) {
    const pos = terrainGeo.attributes.position, a = pos.array;
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const base = (i * nz + j) * 18;
        for (let v = 0; v < 18; v += 3) a[base + v + 1] = heightAt(a[base + v], a[base + v + 2], true);
      }
    }
    const start = (i0 * nz) * 18, end = ((i1 * nz) + nz) * 18;
    if (pos.addUpdateRange) { pos.clearUpdateRanges(); pos.addUpdateRange(start, end - start); }
    pos.needsUpdate = true;
    terrainGeo.computeBoundingSphere();
  }
  if (physHF) {
    const xi0 = Math.max(0, Math.floor((x - R - PH.minX) / PH.es)), xi1 = Math.min(PH.nx - 1, Math.ceil((x + R - PH.minX) / PH.es));
    const yi0 = Math.max(0, Math.floor((PH.maxZ - (z + R)) / PH.es)), yi1 = Math.min(PH.nz - 1, Math.ceil((PH.maxZ - (z - R)) / PH.es));
    for (let xi = xi0; xi <= xi1; xi++) {
      for (let yi = yi0; yi <= yi1; yi++) physHF.setHeightValueAtIndex(xi, yi, heightAt(PH.minX + xi * PH.es, PH.maxZ - yi * PH.es, true));
    }
    physHF.updateMinValue();
  }
}

// Blacken the ground around an explosion (vertex colours of nearby cells).
const scorchColor = new THREE.Color(0x221d17);
export function scorch(x, z, r) {
  if (!terrainGeo) return;
  const { minX, minZ, maxX, maxZ, es } = T;
  const nx = Math.round((maxX - minX) / es), nz = Math.round((maxZ - minZ) / es);
  const i0 = Math.max(0, Math.floor((x - r - minX) / es)), i1 = Math.min(nx - 1, Math.floor((x + r - minX) / es));
  const j0 = Math.max(0, Math.floor((z - r - minZ) / es)), j1 = Math.min(nz - 1, Math.floor((z + r - minZ) / es));
  if (i0 > i1 || j0 > j1) return;
  const col = terrainGeo.attributes.color, a = col.array;
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const cx = minX + (i + 0.5) * es, cz = minZ + (j + 0.5) * es;
      const d = Math.hypot(cx - x, cz - z) / r;
      if (d >= 1) continue;
      const k = (1 - d) * (0.55 + Math.random() * 0.3);
      const base = (i * nz + j) * 18;
      for (let v = 0; v < 18; v += 3) {
        a[base + v] += (scorchColor.r - a[base + v]) * k;
        a[base + v + 1] += (scorchColor.g - a[base + v + 1]) * k;
        a[base + v + 2] += (scorchColor.b - a[base + v + 2]) * k;
      }
    }
  }
  const start = (i0 * nz) * 18, end = ((i1 * nz) + nz) * 18;
  if (col.addUpdateRange) { col.clearUpdateRanges(); col.addUpdateRange(start, end - start); }
  col.needsUpdate = true;
}
