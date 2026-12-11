import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ---------- shared low-poly assets ----------
const M = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
const MAT = {
  tunic: M(0x535a5e), trousers: M(0x43484a), skin: M(0xc99a74), helmet: M(0x3e4441),
  boot: M(0x26201b), wood: M(0x5a3c22), metal: M(0x2b2b2b), satchel: M(0x6b5a3a),
  tunicOfficer: M(0x6d6a60),
  // Our side: olive drab with a flatter, wide-brimmed helmet.
  allyTunic: M(0x5f6236), allyTrousers: M(0x55573a), allyHelmet: M(0x4b5130),
  armband: M(0xe8e4d8), blade: M(0x8a8f94),
};
const brimGeo = new THREE.CylinderGeometry(0.21, 0.23, 0.025, 8);
const bandGeo = new THREE.BoxGeometry(0.125, 0.08, 0.125);
const medBagGeo = new THREE.BoxGeometry(0.2, 0.16, 0.1);

// ---------- faces and kit: every man looks a little different ----------
const matCache = new Map();
const MC = (hex) => { let m = matCache.get(hex); if (!m) { m = M(hex); matCache.set(hex, m); } return m; };
const pick = (a) => a[(Math.random() * a.length) | 0];
const BOX = new Map();
// Sizes are rounded to 2 mm so the cache stays small: some parts (noses, mouths, camouflage
// patches) are sized at random, and every new size was a new geometry kept for good.
const q2 = (v) => Math.max(0.002, Math.round(v * 500) / 500);
const box = (w, h, d) => { w = q2(w); h = q2(h); d = q2(d); const k = w + ',' + h + ',' + d; let g = BOX.get(k); if (!g) { g = new THREE.BoxGeometry(w, h, d); BOX.set(k, g); } return g; };
const SKIN = [0xe6c3a4, 0xe0b896, 0xd4a57f, 0xc99a74, 0xbf8f68, 0xb8865f, 0xa8774f, 0x93653f];
const HAIR = [0x1c1712, 0x2a1d14, 0x3e2b1b, 0x5a4026, 0x7a5a32, 0xa8844a, 0xc4a466, 0x8a4a28, 0x6e6a64];
const TUNICS = [0x535a5e, 0x5a5f55, 0x4f565c, 0x60645e, 0x575249, 0x4b5257, 0x5d5c50];
const TROUSERS = [0x43484a, 0x4a4b44, 0x3d4245, 0x55534a, 0x484540];
const LEATHER = [0x2e2620, 0x3a2d22, 0x241e19];
const shade = (hex, f) => { const c = new THREE.Color(hex).multiplyScalar(f); return c.getHex(); };
const helmetCoverGeo = new THREE.SphereGeometry(0.16, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2);
const capTopGeo = new THREE.CylinderGeometry(0.135, 0.11, 0.06, 8);
const bedrollGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.38, 7);
const canisterGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.24, 7);

/** Kit for the season: in a winter battle many attackers wear white snow smocks and helmet
 *  covers, and our men bundle up in greatcoats, scarves and knitted caps. */
/** The red star on Soviet caps and helmets: shown unless turned off in Options (off by default
 *  where it's a restricted symbol, see options.js). */
export const INSIGNIA = { stars: true };

export const LOOK = { winter: false, airborne: false, soviet: false, smocks: true, kit: 'us', foe: 'german', desert: false };
const SMOCKS = [0xd8dad4, 0xcfd1c9, 0xe2e2dc, 0xc9cbc2];

/** Roll how a man looks. Veterans run older and scruffier; recruits younger and cleaner. */
export function rollLook({ ally = false, officer = false, archetype = 'regular' } = {}) {
  const old = archetype === 'veteran' ? 0.6 : archetype === 'recruit' ? 0 : 0.2;
  const r = Math.random;
  const hair = r() < old * 0.5 ? pick([0x6e6a64, 0x8c8780]) : pick(HAIR);
  const look = {
    skin: pick(SKIN), hair,
    headW: 0.9 + r() * 0.2, headH: 0.94 + r() * 0.14, jaw: r(),
    brow: (r() - 0.5) * 0.5, eyeGap: 0.038 + r() * 0.016, eyeY: 0.01 + r() * 0.025, nose: 0.6 + r() * 0.9,
    mouthW: 0.04 + r() * 0.035,
    moustache: r() < (officer ? 0.45 : 0.18 + old * 0.3),
    beard: archetype === 'recruit' ? r() < 0.05 : r() < 0.18 + old * 0.4,
    scar: r() < 0.08 + old * 0.2, glasses: r() < (archetype === 'marksman' ? 0.05 : 0.07),
    ...(ally ? allyKit(r, LOOK.winter) : foeKit(r, officer)),
    leather: pick(LEATHER),
  };
  // Indian troops: darker skin and black hair; most men under a turban are bearded Sikhs.
  if (ally && LOOK.kit === 'indian') {
    look.skin = pick([0xa8774f, 0x93653f, 0x8a5c38, 0x7a5232, 0xb8865f]); look.hair = pick([0x1c1712, 0x2a1d14]);
    if (look.headgear === 'pagri' && r() < 0.7) look.beard = true;
  }
  return look;
}

/** The enemy's kit: LOOK.foe picks the army (German by default; tropical khaki in Africa,
 *  Italian, Vichy French or Iraqi elsewhere). */
function foeKit(r, officer) {
  const base = { rolled: r() < 0.16, greatcoat: false, scarf: r() < 0.08, webbing: r() < 0.85, pouches: 1 + ((r() * 3) | 0), pack: pick(['pack', 'bedroll', 'bread', 'none']), canister: r() < 0.5 };
  switch (LOOK.foe) {
    // Imperial Japanese Army: khaki-green tropical uniform, a round helmet often netted with
    // leaves, or the peaked field cap with its neck flap; puttees on the legs.
    case 'japanese': return { ...base, tunic: pick([0x7e7a50, 0x86804f, 0x75704a, 0x8a8558]), trousers: pick([0x77724c, 0x807a50]), rolled: r() < 0.5,
      greatcoat: false, pack: pick(['pack', 'bread', 'none', 'none']),
      headgear: officer ? pick(['cap', 'cap', 'peaked']) : pick(['m33', 'm33', 'm33', 'cap', 'cap']), foeHelmet: pick([0x5c5a3a, 0x66633f, 0x55543a]) };
    case 'afrika': return { ...base, tunic: pick([0x9c8f62, 0xa39570, 0x8f8458, 0x958a60]), trousers: pick([0x948860, 0x8a7f58]), rolled: r() < 0.4,
      headgear: officer ? pick(['peaked', 'cap']) : pick(['helmet', 'helmet', 'cap', 'cap', 'cap']), foeHelmet: pick([0x8e8160, 0x7f7656]) };
    case 'italian': return { ...base, tunic: LOOK.desert ? pick([0xa8956a, 0x9e8c62, 0xaf9c70]) : pick([0x6e6c55, 0x75725a, 0x9a8a62]), trousers: LOOK.desert ? pick([0x9a885f, 0xa08e64]) : pick([0x666450, 0x6e6a55]),
      headgear: officer ? pick(['peaked', 'sidecap']) : pick(['m33', 'm33', 'm33', 'sidecap', 'sidecap']), foeHelmet: LOOK.desert ? 0x8f8562 : pick([0x5f6150, 0x67685a]) };
    case 'vichy': return { ...base, tunic: pick([0x8d7f5b, 0x958562, 0x86795a]), trousers: pick([0x857857, 0x8d7f5c]),
      headgear: officer ? pick(['peaked', 'sidecap']) : pick(['adrian', 'adrian', 'adrian', 'sidecap']), foeHelmet: pick([0x6b6650, 0x5f5c48]) };
    case 'iraqi': return { ...base, tunic: pick([0x9b8a62, 0xa29169, 0x92825b]), trousers: pick([0x948460, 0x8b7c58]), rolled: r() < 0.5,
      headgear: officer ? 'peaked' : pick(['brodie', 'brodie', 'sidecap', 'sidecap', 'sidecap']), foeHelmet: pick([0x6b6a52, 0x75735a]) };
  }
  if (LOOK.winter && LOOK.smocks && !officer && r() < 0.6) {
    // Snow smock over the uniform, a white cover on the helmet.
    return { ...base, tunic: pick(SMOCKS), trousers: r() < 0.45 ? pick(SMOCKS) : pick(TROUSERS),
      headgear: r() < 0.8 ? 'cover' : 'helmet', coverColor: pick(SMOCKS), rolled: false, scarf: r() < 0.15,
      webbing: r() < 0.7, pack: pick(['pack', 'bread', 'none']), helmetColor: 0x3e4441 };
  }
  return {
    ...base,
    tunic: officer ? pick([0x6d6a60, 0x666557, 0x726e62]) : pick(TUNICS),
    trousers: pick(TROUSERS),
    headgear: officer ? pick(['helmet', 'peaked', 'peaked', 'cap']) : pick(['helmet', 'helmet', 'helmet', 'helmet', 'cover', 'foliage', 'net', 'cap']),
    greatcoat: !officer && r() < 0.14, scarf: r() < 0.12,
    pack: pick(['pack', 'pack', 'bedroll', 'bread', 'none']), canister: r() < 0.6, helmetColor: 0x3e4441,
  };
}

// Our side: olive drab in faded and fresh shades, pale canvas webbing, a flat-brimmed helmet.
const ALLY_TUNICS = [0x5f6236, 0x66673b, 0x585b33, 0x6b6640, 0x545a38, 0x63603a];
const ALLY_TROUSERS = [0x55573a, 0x5c5a3e, 0x4f5236, 0x615c44];
const ALLY_HELMETS = [0x4b5130, 0x545a36, 0x474b2e, 0x51533a];
const SOVIET_TUNICS = [0x8f8c60, 0x979265, 0x84825a, 0x8e865c];
const SOVIET_TROUSERS = [0x6f6c4a, 0x77724f, 0x66634a];
const TELOGREIKA = [0x55553f, 0x5c5a44, 0x4e4f3c];
const DENISON = [0x8b7d58, 0x847654, 0x93855e, 0x7e7350];
const CAMO = [0x5a5a35, 0x6b4c31, 0x4f5530, 0x704f36];
const KD = [0xb59f72, 0xae9a6c, 0xbca878, 0xa99567];   // khaki drill
function allyKit(r, winter = false) {
  const common = { webbing: r() < 0.85, pouches: 1, canister: r() < 0.3, webColor: pick([0x8f845e, 0x9a8f68, 0xa39a74]), greatcoat: false, scarf: false, jerkin: false };
  switch (LOOK.kit) {
    case 'british': return { ...common, tunic: pick([0x76684a, 0x6f6245, 0x7d6f50]), trousers: pick([0x6f6245, 0x76684a]), helmetColor: pick([0x58583f, 0x5f5d43, 0x535239]),
      headgear: pick(['brodie', 'brodie', 'brodie', 'brodie', 'brodienet', 'brodienet', 'sidecap', 'wool']), rolled: false, greatcoat: winter && r() < 0.4, scarf: winter && r() < 0.3, pack: pick(['pack', 'pack', 'bedroll', 'none']) };
    case 'desert': case 'aussie': case 'indian': {
      const hats = LOOK.kit === 'aussie' ? ['slouch', 'slouch', 'slouch', 'brodie', 'brodie', 'brodienet'] : LOOK.kit === 'indian' ? ['pagri', 'pagri', 'pagri', 'brodie', 'brodie', 'sidecap'] : ['brodie', 'brodie', 'brodie', 'brodienet', 'sidecap', 'sidecap'];
      return { ...common, tunic: pick(KD), trousers: pick([0xa8946a, 0xb09c70, 0x9f8c63]), helmetColor: pick([0x8c7f5c, 0x7d7454, 0x6e6a4e]), headgear: pick(hats),
        rolled: r() < 0.6, pack: pick(['pack', 'bedroll', 'none', 'none']), canister: r() < 0.5 };
    }
    case 'french': return { ...common, tunic: LOOK.desert ? pick(KD) : pick([0x8e7d55, 0x9a8960, 0x857652]), trousers: pick([0x857652, 0x8e7d55]), helmetColor: pick([0x6b6650, 0x5f5c48, 0x6f6a52]),
      headgear: pick(['adrian', 'adrian', 'adrian', 'adrian', 'brodie', 'sidecap']), rolled: r() < 0.3, greatcoat: !LOOK.desert && r() < 0.3, pack: pick(['pack', 'bedroll', 'bread']) };
  }
  if (LOOK.soviet) {
    // Red Army: a pale khaki gymnastyorka, the deep SSh-40 helmet or a pilotka side cap; in the
    // cold a quilted jacket or a greatcoat and the fur ushanka.
    return {
      tunic: winter && r() < 0.55 ? pick(TELOGREIKA) : pick(SOVIET_TUNICS), trousers: pick(SOVIET_TROUSERS),
      helmetColor: pick([0x4a5634, 0x55603a, 0x4f5a37]), star: r() < 0.3, quilted: false,
      headgear: winter ? pick(['ssh', 'ssh', 'ushanka', 'ushanka', 'ushanka']) : pick(['ssh', 'ssh', 'ssh', 'pilotka', 'pilotka']),
      rolled: !winter && r() < 0.3, greatcoat: winter ? r() < 0.4 : r() < 0.05, scarf: winter && r() < 0.2, jerkin: false,
      webbing: r() < 0.6, pouches: 1, pack: pick(['bedroll', 'bedroll', 'bread', 'none']),
      canister: r() < 0.15, webColor: pick([0x7d7452, 0x6f6748, 0x8a7f5a]),
    };
  }
  if (LOOK.airborne) {
    // British airborne: a camouflaged Denison smock, a rimless para helmet or the maroon beret.
    return {
      tunic: pick(DENISON), trousers: pick([0x6c6247, 0x66603f, 0x726849]), helmetColor: pick([0x4e4f36, 0x55553a, 0x494a33]),
      headgear: pick(['para', 'para', 'para', 'para', 'paranet', 'paranet', 'beret', 'beret']),
      camo: true, rolled: false, greatcoat: false, scarf: r() < 0.2, jerkin: false,
      webbing: r() < 0.9, pouches: 1, pack: pick(['pack', 'pack', 'bedroll', 'none']),
      canister: r() < 0.2, webColor: pick([0x8f845e, 0x9a8f68, 0xa39a74]),
    };
  }
  if (winter) {
    return {
      tunic: pick(ALLY_TUNICS), trousers: pick(ALLY_TROUSERS), helmetColor: pick(ALLY_HELMETS),
      headgear: pick(['helmet', 'helmet', 'helmet', 'net', 'wool', 'wool', 'wool']),
      rolled: false, greatcoat: r() < 0.5, scarf: r() < 0.5, jerkin: r() < 0.1,
      webbing: r() < 0.85, pouches: 1, pack: pick(['pack', 'bedroll', 'bedroll', 'none']),
      canister: r() < 0.3, webColor: pick([0x8f845e, 0x7d7452, 0x9a8f68]),
    };
  }
  return {
    tunic: pick(ALLY_TUNICS), trousers: pick(ALLY_TROUSERS), helmetColor: pick(ALLY_HELMETS),
    headgear: pick(['helmet', 'helmet', 'helmet', 'helmet', 'net', 'net', 'scrim', 'scrim', 'wool', 'cap']),
    rolled: r() < 0.25, greatcoat: r() < 0.07, scarf: r() < 0.14, jerkin: r() < 0.16,
    webbing: r() < 0.85, pouches: 1, pack: pick(['pack', 'pack', 'bedroll', 'bread', 'none']),
    canister: r() < 0.45, webColor: pick([0x8f845e, 0x7d7452, 0x9a8f68]),
  };
}

function addFace(head, look) {
  const skin = MC(look.skin), dark = MC(0x1b1714), hair = MC(look.hair), lip = MC(shade(look.skin, 0.72));
  const add = (geo, mat, x, y, z, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.z = rz; head.add(m); return m; };
  head.scale.set(look.headW, look.headH, 1);
  const F = 0.111;
  for (const sx of [-1, 1]) {
    add(box(0.026, 0.02, 0.01), dark, sx * look.eyeGap, look.eyeY, F);                       // eyes
    add(box(0.048, 0.013, 0.012), hair, sx * (look.eyeGap + 0.004), look.eyeY + 0.028, F, sx * look.brow * 0.6); // brows
    add(box(0.022, 0.05, 0.04), skin, sx * 0.104, 0.0, -0.005);                               // ears
  }
  add(box(0.028, 0.05, 0.03 * look.nose), MC(shade(look.skin, 0.93)), 0, -0.006, F + 0.012 * look.nose); // nose
  add(box(look.mouthW, 0.012, 0.01), lip, 0, -0.062, F);                                     // mouth
  if (look.jaw > 0.6) add(box(0.17, 0.05, 0.03), skin, 0, -0.09, 0.09);                        // heavy jaw
  if (look.moustache) add(box(0.07, 0.02, 0.014), hair, 0, -0.042, F + 0.004);
  if (look.beard) add(box(0.204, 0.075, 0.214), MC(shade(look.hair, 1.15)), 0, -0.082, 0.004);  // stubble or beard round the jaw
  if (look.scar) add(box(0.008, 0.06, 0.006), MC(0xb05a4e), (Math.random() < 0.5 ? -1 : 1) * 0.06, -0.025, F, 0.35);
  if (look.glasses) {
    const frame = MC(0x26231f);
    for (const sx of [-1, 1]) add(box(0.044, 0.034, 0.006), MC(0x8fa3ad), sx * look.eyeGap, look.eyeY, F + 0.008);
    add(box(0.17, 0.008, 0.006), frame, 0, look.eyeY + 0.017, F + 0.009);
  }
}

// Part dimensions (w, h, d). Meshes are centred so the physics box matches.
export const DIM = {
  torso: [0.42, 0.6, 0.24], head: [0.2, 0.23, 0.22],
  uArm: [0.11, 0.32, 0.11], fArm: [0.1, 0.3, 0.1],
  thigh: [0.15, 0.44, 0.16], shin: [0.13, 0.46, 0.14],
};
const GEO = {};
for (const k in DIM) GEO[k] = new THREE.BoxGeometry(...DIM[k]);
const helmetGeo = new THREE.SphereGeometry(0.155, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2);
const rimGeo = new THREE.CylinderGeometry(0.17, 0.19, 0.035, 7);
const brimDishGeo = new THREE.CylinderGeometry(0.25, 0.265, 0.02, 10);
const bootGeo = new THREE.BoxGeometry(0.14, 0.09, 0.24);
const rifleStockGeo = new THREE.BoxGeometry(0.05, 0.08, 0.7);
const rifleBarrelGeo = new THREE.BoxGeometry(0.025, 0.025, 0.45);
const satchelGeo = new THREE.BoxGeometry(0.26, 0.22, 0.12);
const packGeo = new THREE.BoxGeometry(0.3, 0.3, 0.12);
const smgGeo = new THREE.BoxGeometry(0.045, 0.07, 0.42);
const bayonetGeo = new THREE.BoxGeometry(0.012, 0.03, 0.3);
const knifeGeo = new THREE.BoxGeometry(0.014, 0.028, 0.2);
const smgBarrelGeo = new THREE.BoxGeometry(0.02, 0.02, 0.22);
const smgMagGeo = new THREE.BoxGeometry(0.03, 0.17, 0.035);
const tankGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.5, 7);
const wandGeo = new THREE.BoxGeometry(0.04, 0.04, 0.65);
const pilotMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
const pilotGeo = new THREE.IcosahedronGeometry(0.035, 0);

export const MASS = { torso: 20, head: 5, uArm: 2.5, fArm: 2, thigh: 7, shin: 4.5 };

function part(name, geo, mat, parent, y) {
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y;
  m.userData.part = name;
  parent.add(m);
  return m;
}

/**
 * Build a soldier. Local +Z is forward. Returns rig with pivots for animation
 * and `parts` (hit meshes that become ragdoll bodies).
 */
export function buildSoldier({ grenadier = false, officer = false, weapon = 'rifle', scale = 1, ally = false, medic = false, build = 1, lean = 0.28, look = null, stripes = 0, sapper = false, bayonet = false } = {}) {
  look = look || rollLook({ ally, officer });
  const root = new THREE.Group();
  root.scale.setScalar(scale);
  const hips = new THREE.Group(); hips.position.y = 0.92; root.add(hips);
  const spine = new THREE.Group(); hips.add(spine);
  const tunic = MC(look.tunic);
  const trousers = MC(look.trousers);
  const skinMat = MC(look.skin);
  const torso = part('torso', GEO.torso, tunic, spine, 0.3);
  // Bulk: a broad chest and shoulders, or a narrow, wiry frame.
  torso.scale.set(build, 1, 0.75 + build * 0.25);
  if (look.camo) {
    // Brush-stroke camouflage on the smock, front and back.
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(box(0.06 + Math.random() * 0.1, 0.03 + Math.random() * 0.05, 0.004), MC(CAMO[i % CAMO.length]));
      m.position.set((Math.random() - 0.5) * 0.34, (Math.random() - 0.5) * 0.5, (i % 2 ? 1 : -1) * 0.122);
      m.rotation.z = (Math.random() - 0.5) * 0.8;
      torso.add(m);
    }
  }

  const neck = new THREE.Group(); neck.position.y = 0.6; spine.add(neck);
  const head = part('head', GEO.head, skinMat, neck, 0.13);
  addFace(head, look);
  const hg = look.headgear;
  const hAdd = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); head.add(m); return m; };
  if (hg === 'brodie' || hg === 'brodienet') {
    // British "tin hat": a shallow dish with a wide flat brim.
    const hm = MC(ally ? look.helmetColor : look.foeHelmet || look.helmetColor);
    hAdd(helmetGeo, hm, 0, 0.08, 0).scale.set(1.12, 0.6, 1.12);
    hAdd(box(0.215, 0.06, 0.235), hm, 0, 0.09, 0);
    hAdd(brimDishGeo, hm, 0, 0.085, 0);
    if (hg === 'brodienet') {
      const strap = MC(0x35352a);
      for (const a of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) { const b = hAdd(box(0.34, 0.012, 0.012), strap, 0, 0.13, 0); b.rotation.y = a; }
    }
  } else if (hg === 'adrian') {
    // French helmet: a rounded bowl with a crest along the top and short peaks fore and aft.
    const hm = MC(ally ? look.helmetColor : look.foeHelmet || look.helmetColor);
    hAdd(helmetGeo, hm, 0, 0.04, 0).scale.set(1.16, 1, 1.16);
    hAdd(box(0.025, 0.05, 0.24), hm, 0, 0.19, 0);
    hAdd(box(0.19, 0.015, 0.08), hm, 0, 0.045, 0.16).rotation.x = -0.25;
    hAdd(box(0.19, 0.015, 0.07), hm, 0, 0.05, -0.16).rotation.x = 0.3;
  } else if (hg === 'm33') {
    // Italian helmet: a round, close-fitting bowl with a short flare.
    const hm = MC(look.foeHelmet || look.helmetColor);
    hAdd(helmetGeo, hm, 0, 0.035, 0).scale.set(1.16, 1.02, 1.18);
    hAdd(rimGeo, hm, 0, 0.03, 0.01).scale.set(1.02, 1, 1.06);
  } else if (hg === 'slouch') {
    // Australian slouch hat, the left brim pinned up.
    const felt = MC(pick([0x8a7356, 0x7f6a4f, 0x947c5c]));
    hAdd(box(0.21, 0.07, 0.16), MC(look.hair), 0, 0.06, -0.035);
    hAdd(brimDishGeo, felt, 0, 0.1, 0).scale.set(1.05, 1, 1.05);
    hAdd(box(0.2, 0.1, 0.22), felt, 0, 0.16, 0);
    hAdd(box(0.205, 0.03, 0.225), MC(0x5a4a36), 0, 0.125, 0);                     // puggaree band
    const up = hAdd(box(0.02, 0.13, 0.22), felt, 0.2, 0.17, 0); up.rotation.z = -0.25;
  } else if (hg === 'pagri') {
    // Turban, wound high, the fan of the end standing up at the top.
    const cloth = MC(pick([0xb5a27a, 0xa89670, 0xc0ae86]));
    hAdd(box(0.235, 0.12, 0.25), cloth, 0, 0.12, -0.005);
    hAdd(box(0.2, 0.06, 0.2), cloth, 0, 0.2, -0.01).rotation.y = 0.4;
    hAdd(box(0.08, 0.07, 0.03), cloth, 0.03, 0.25, 0.04).rotation.z = 0.3;
  } else if (hg === 'sidecap') {
    // Side cap, any army: a narrow wedge on top of the head.
    hAdd(box(0.21, 0.07, 0.16), MC(look.hair), 0, 0.06, -0.035);
    hAdd(box(0.15, 0.065, 0.25), tunic, 0.015, 0.14, 0).rotation.z = 0.12;
  } else if (ally && hg === 'wool') {
    // Knitted cap pulled down over the ears.
    hAdd(box(0.21, 0.07, 0.16), MC(look.hair), 0, 0.05, -0.04);
    hAdd(box(0.215, 0.09, 0.23), MC(pick([0x3f3a30, 0x4a4436, 0x585244])), 0, 0.105, 0);
  } else if (ally && hg === 'pilotka') {
    // Soviet side cap: a narrow wedge on top of the head, a small red star at the front.
    hAdd(box(0.21, 0.07, 0.16), MC(look.hair), 0, 0.06, -0.035);
    hAdd(box(0.15, 0.065, 0.25), tunic, 0.01, 0.14, 0);
    if (INSIGNIA.stars) hAdd(box(0.025, 0.025, 0.01), MC(0xa8231d), 0.01, 0.135, 0.126);
  } else if (ally && hg === 'ushanka') {
    // Fur hat with the flaps down over the ears.
    const fur = MC(pick([0x5a4d3e, 0x4b4236, 0x66594a])), cloth = MC(0x4f4b3c);
    hAdd(box(0.235, 0.1, 0.25), cloth, 0, 0.12, 0);
    hAdd(box(0.245, 0.05, 0.03), fur, 0, 0.1, 0.125);                           // turned-up front
    for (const sx of [-1, 1]) hAdd(box(0.03, 0.12, 0.13), fur, sx * 0.118, 0.02, -0.01); // ear flaps
    if (INSIGNIA.stars) hAdd(box(0.025, 0.025, 0.01), MC(0xa8231d), 0, 0.105, 0.142);
  } else if (ally && hg === 'ssh') {
    // SSh-40: a deep bowl with a slight flare, sometimes a painted star.
    const hm = MC(look.helmetColor);
    const helmet = hAdd(helmetGeo, hm, 0, 0.035, 0); helmet.scale.set(1.16, 1.05, 1.16);
    hAdd(rimGeo, hm, 0, 0.035, 0).scale.set(1.05, 1, 1.05);
    if (look.star && INSIGNIA.stars) hAdd(box(0.04, 0.04, 0.01), MC(0xa8231d), 0, 0.1, 0.175);
  } else if (ally && hg === 'beret') {
    // The maroon beret, pulled down over the right ear.
    hAdd(box(0.21, 0.07, 0.16), MC(look.hair), 0, 0.06, -0.035);
    const b = hAdd(box(0.235, 0.05, 0.25), MC(0x6e1e2a), -0.012, 0.125, 0.0); b.rotation.z = 0.2;
    hAdd(box(0.04, 0.04, 0.012), MC(0xb9a15a), 0.06, 0.12, 0.125);            // cap badge
  } else if (ally && (hg === 'para' || hg === 'paranet')) {
    // Rimless para helmet: a deep bowl, no brim, a chin strap.
    const hm = MC(look.helmetColor);
    const helmet = hAdd(helmetGeo, hm, 0, 0.035, 0); helmet.scale.set(1.16, 1, 1.16); // big enough to cover the head's corners
    if (hg === 'paranet') {
      const strap = MC(0x3a3a2c);
      for (const a of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) { const b = hAdd(box(0.32, 0.012, 0.012), strap, 0, 0.12, 0); b.rotation.y = a; }
    }
    hAdd(box(0.012, 0.11, 0.02), MAT.boot, -0.105, -0.03, 0.02); hAdd(box(0.012, 0.11, 0.02), MAT.boot, 0.105, -0.03, 0.02);
  } else if (ally && hg !== 'cap') {
    const hm = MC(look.helmetColor);
    const helmet = hAdd(helmetGeo, hm, 0, 0.04, 0); helmet.scale.set(1.1, 0.6, 1.1);
    hAdd(brimGeo, hm, 0, 0.045, 0);
    hAdd(box(0.215, 0.07, 0.235), hm, 0, 0.085, 0);   // crown, so the corners of the head stay under the shallow bowl
    if (hg === 'net' || hg === 'scrim') {
      const strap = MC(0x35352a);
      for (const a of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) { const b = hAdd(box(0.3, 0.012, 0.012), strap, 0, 0.1, 0); b.rotation.y = a; }
    }
    if (hg === 'scrim') {
      // Strips of hessian tucked into the net.
      const hes = MC(pick([0x7a6a48, 0x6a6040, 0x5c5a38]));
      for (let i = 0; i < 5; i++) { const t = hAdd(box(0.06, 0.05, 0.03), hes, (Math.random() - 0.5) * 0.24, 0.11, (Math.random() - 0.5) * 0.24); t.rotation.set(Math.random(), Math.random() * 3, (Math.random() - 0.5)); }
    }
  } else if (hg === 'cap' || hg === 'peaked') {
    // No helmet: hair shows at the back and sides under a soft field cap or a peaked cap.
    hAdd(box(0.21, 0.07, 0.16), MC(look.hair), 0, 0.06, -0.035);
    if (hg === 'cap') {
      hAdd(box(0.21, 0.07, 0.23), tunic, 0, 0.13, 0);
      hAdd(box(0.15, 0.015, 0.07), MC(shade(look.tunic, 0.8)), 0, 0.1, 0.13);   // short visor
    } else {
      hAdd(box(0.2, 0.04, 0.21), MC(shade(look.tunic, 0.9)), 0, 0.12, 0);        // band
      const top = hAdd(capTopGeo, tunic, 0, 0.165, 0.01); top.scale.z = 1.15;
      hAdd(box(0.16, 0.012, 0.08), MAT.boot, 0, 0.1, 0.13);                      // leather peak
    }
  } else {
    const hm = hg === 'cover' ? MC(look.coverColor || pick([0x6b6a4e, 0x5e6047, 0x726a55])) : look.foeHelmet ? MC(look.foeHelmet) : MAT.helmet;
    hAdd(hg === 'cover' ? helmetCoverGeo : helmetGeo, hm, 0, 0.04, 0).scale.set(1.13, 1, 1.13); // wide enough that the head's corners stay inside
    hAdd(rimGeo, hm, 0, 0.035, 0);
    if (hg === 'net' || hg === 'foliage') {
      const strap = MC(0x2b2a24);
      for (const a of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) { const b = hAdd(box(0.33, 0.012, 0.012), strap, 0, 0.13, 0); b.rotation.y = a; b.scale.y = 1.5; }
    }
    if (hg === 'foliage') {
      const leaf = MC(pick([0x4c5a2e, 0x56632f, 0x3f4d27]));
      for (let i = 0; i < 4; i++) { const t = hAdd(box(0.05, 0.08, 0.02), leaf, (Math.random() - 0.5) * 0.2, 0.17, (Math.random() - 0.5) * 0.2); t.rotation.set(Math.random(), Math.random() * 3, (Math.random() - 0.5) * 0.8); }
    }
  }
  if (ally) {
    const tAdd = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); torso.add(m); return m; };
    const web = MC(look.webColor);
    if (look.jerkin) tAdd(box(0.44, 0.46, 0.265), MC(0x5a3e26), 0, 0.04, 0);            // leather jerkin
    if (look.webbing) {
      tAdd(box(0.44, 0.06, 0.26), web, 0, -0.26, 0);                                // canvas belt
      for (const sx of [-1, 1]) {
        tAdd(box(0.04, 0.4, 0.01), web, sx * 0.1, 0.1, 0.123);                       // braces
        tAdd(box(0.1, 0.11, 0.05), web, sx * 0.1, -0.13, 0.14);                      // big chest pouches
      }
    }
    if (look.greatcoat) tAdd(box(0.45, 0.34, 0.27), MC(shade(look.tunic, 0.85)), 0, -0.43, 0);
    if (look.scarf) tAdd(box(0.24, 0.06, 0.2), MC(pick([0x6b5f48, 0x7a5a3a, 0x8a8170])), 0, 0.29, 0.01);
    if (look.canister && !medic) tAdd(box(0.16, 0.15, 0.07), MC(0x6f6a48), 0, -0.05, 0.16);  // respirator haversack on the chest
    if (look.pack === 'bread') tAdd(box(0.17, 0.14, 0.08), web, -0.2, -0.3, 0.02);
  } else {
    const tAdd = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); torso.add(m); return m; };
    const lea = MC(look.leather);
    if (look.webbing) {
      tAdd(box(0.44, 0.05, 0.26), lea, 0, -0.26, 0);                               // belt
      for (const sx of [-1, 1]) { const st = tAdd(box(0.035, 0.52, 0.01), lea, sx * 0.09, 0.03, 0.123); st.rotation.z = sx * 0.12; }
      for (let i = 0; i < look.pouches; i++) for (const sx of [-1, 1]) tAdd(box(0.06, 0.06, 0.04), lea, sx * (0.07 + i * 0.065), -0.21, 0.135);
    }
    if (look.greatcoat) tAdd(box(0.45, 0.34, 0.27), MC(shade(look.tunic, 0.88)), 0, -0.43, 0); // coat skirts
    if (look.scarf) tAdd(box(0.24, 0.06, 0.2), MC(pick([0x7a7062, 0x5b5348, 0x8a8170])), 0, 0.29, 0.01);
    if (look.canister && !medic && weapon !== 'flamer') { const c = tAdd(canisterGeo, MC(0x4f5546), 0.17, -0.2, -0.13); c.rotation.x = 0.15; }
    if (look.pack === 'bread') tAdd(box(0.17, 0.14, 0.08), MC(0x6b6550), -0.2, -0.3, 0.02);
  }

  if (medic) {
    // Aid bag on the hip instead of a pack.
    const bag = new THREE.Mesh(medBagGeo, MAT.satchel); bag.position.set(-0.2, -0.22, 0.05); torso.add(bag);
  } else if (weapon === 'flamer') {
    // Twin fuel tanks on the back.
    for (const sx of [-0.09, 0.09]) {
      const t = new THREE.Mesh(tankGeo, MAT.metal); t.position.set(sx, 0.02, -0.2); torso.add(t);
    }
  } else if (look.pack === 'pack' || look.pack === 'bedroll') {
    const back = new THREE.Mesh(packGeo, MAT.satchel); back.position.set(0, 0.05, -0.17); torso.add(back);
    if (look.pack === 'bedroll') {
      const roll = new THREE.Mesh(bedrollGeo, MC(0x5e5747)); roll.rotation.z = Math.PI / 2; roll.position.set(0, 0.24, -0.17); torso.add(roll);
    }
  }

  const arm = (side) => {
    const sh = new THREE.Group(); sh.position.set(side * (0.27 + (build - 1) * 0.15), 0.55, 0); spine.add(sh);
    const ua = part(side < 0 ? 'uArmL' : 'uArmR', GEO.uArm, tunic, sh, -0.16);
    ua.scale.set(0.8 + build * 0.2, 1, 0.8 + build * 0.2);
    // Medics wear a plain white armband on the left arm.
    if (medic && side < 0) { const b = new THREE.Mesh(bandGeo, MAT.armband); b.position.y = 0.05; ua.add(b); }
    // Corporals and sergeants: pale chevrons on both sleeves.
    for (let i = 0; i < stripes; i++) {
      for (const sz of [-1, 1]) {
        const c = new THREE.Mesh(box(0.012, 0.05, 0.012), MC(0xcfc6a6));
        c.position.set(side * 0.056, 0.08 - i * 0.028, sz * 0.022); c.rotation.x = sz * 0.9; ua.add(c);
      }
    }
    const el = new THREE.Group(); el.position.y = -0.32; sh.add(el);
    // Sleeves rolled to the elbow on a hot day, or by a man who doesn't care.
    const fa = part(side < 0 ? 'fArmL' : 'fArmR', GEO.fArm, look.rolled ? skinMat : tunic, el, -0.15);
    if (look.rolled) { const cuff = new THREE.Mesh(box(0.125, 0.06, 0.125), tunic); cuff.position.y = -0.13; ua.add(cuff); }
    const hand = new THREE.Mesh(box(0.08, 0.08, 0.08), skinMat);
    hand.position.y = -0.17; fa.add(hand);
    return { sh, ua, el, fa };
  };
  const leg = (side) => {
    const hp = new THREE.Group(); hp.position.set(side * (0.11 + (build - 1) * 0.05), 0, 0); hips.add(hp);
    // Swing out first, then twist about the thigh, then bend: lets a man lying flat draw a knee up
    // along the ground beside him (the crawl) instead of only lifting his leg.
    hp.rotation.order = 'ZYX';
    const th = part(side < 0 ? 'thighL' : 'thighR', GEO.thigh, trousers, hp, -0.22);
    th.scale.set(0.82 + build * 0.18, 1, 0.82 + build * 0.18);
    const kn = new THREE.Group(); kn.position.y = -0.44; hp.add(kn);
    const sh = part(side < 0 ? 'shinL' : 'shinR', GEO.shin, trousers, kn, -0.23);
    const boot = new THREE.Mesh(bootGeo, MAT.boot); boot.position.set(0, -0.2, 0.04); sh.add(boot);
    return { hp, th, kn, sh };
  };
  const L = arm(-1), R = arm(1), LL = leg(-1), RL = leg(1);

  // Rifle carried in front of the chest.
  // Weapon carried in front of the chest (the group is called `rifle` for all types).
  const rifle = new THREE.Group();
  const muzzle = new THREE.Object3D();
  let pilot = null;
  if (weapon === 'smg') {
    rifle.add(new THREE.Mesh(smgGeo, MAT.metal));
    const b = new THREE.Mesh(smgBarrelGeo, MAT.metal); b.position.set(0, 0.015, 0.3); rifle.add(b);
    const mag = new THREE.Mesh(smgMagGeo, MAT.metal); mag.position.set(0, -0.11, 0.08); rifle.add(mag);
    muzzle.position.set(0, 0.015, 0.42);
  } else if (weapon === 'flamer') {
    const w = new THREE.Mesh(wandGeo, MAT.metal); w.position.z = 0.15; rifle.add(w);
    pilot = new THREE.Mesh(pilotGeo, pilotMat); pilot.position.set(0, 0, 0.5); rifle.add(pilot);
    muzzle.position.set(0, 0, 0.5);
  } else if (weapon !== 'none') {
    rifle.add(new THREE.Mesh(rifleStockGeo, MAT.wood));
    const barrel = new THREE.Mesh(rifleBarrelGeo, MAT.metal); barrel.position.set(0, 0.03, 0.5); rifle.add(barrel);
    muzzle.position.set(0, 0.03, 0.75);
    // A fixed bayonet, merged into the rifle with the rest (no extra draw).
    if (bayonet) { const b = new THREE.Mesh(bayonetGeo, MAT.blade); b.position.set(0, 0.012, 0.86); rifle.add(b); }
  }
  rifle.add(muzzle);
  spine.add(rifle);

  let satchel = null;
  if (grenadier || sapper) {
    satchel = new THREE.Mesh(satchelGeo, MAT.satchel);
    satchel.position.set(0.12, -0.18, 0.15);
    satchel.userData.part = 'satchel';
    torso.add(satchel);
  }

  const parts = {
    torso, head, uArmL: L.ua, uArmR: R.ua, fArmL: L.fa, fArmR: R.fa,
    thighL: LL.th, thighR: RL.th, shinL: LL.sh, shinR: RL.sh,
  };
  const hitMeshes = Object.values(parts);
  if (satchel) hitMeshes.push(satchel);
  bake(root, parts, rifle, pilot, satchel);
  // A trench knife in the right fist, out only for a fight at the sandbags (its own small draw
  // then, none the rest of the time).
  const knife = new THREE.Mesh(knifeGeo, MAT.blade);
  knife.position.set(0, -0.2, 0.08); knife.rotation.x = 0.35; knife.visible = false;
  R.fa.add(knife);
  return { root, hips, spine, neck, L, R, LL, RL, rifle, muzzle, parts, hitMeshes, satchel, pilot, weapon, scale, build, lean, rifleDropped: weapon === 'none', look, bayonet: bayonet && weapon === 'rifle', knife };
}

// ---------- baking: one draw per body part instead of one per button ----------
// A soldier is built from 35-40 little boxes (face, helmet, webbing, kit). Drawn one by one
// that was 1,700-3,100 draw calls a frame in a big attack. Once built, each body part's kit
// is merged into the part itself, coloured per vertex, so a man is about a dozen draws. The
// part keeps its plain box for bullets to hit (`raycast` below), so the kit isn't a target.
const bakedMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const _m4 = new THREE.Matrix4();
const _inv = new THREE.Matrix4();
function hitRaycast(raycaster, out) {
  const g = this.geometry;
  this.geometry = this.userData.hitGeo;
  THREE.Mesh.prototype.raycast.call(this, raycaster, out);
  this.geometry = g;
}
/** A copy of `geo` moved by `matrix`, with flat colour `color` and only position + normal. */
function piece(geo, matrix, color) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', geo.attributes.position.clone());
  g.setAttribute('normal', geo.attributes.normal.clone());
  const n = g.attributes.position.count;
  // mergeGeometries wants all indexed or none: give an unindexed shape a plain index.
  g.setIndex(geo.index ? geo.index.clone() : [...Array(n).keys()]);
  g.applyMatrix4(matrix);
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = color.r; c[i * 3 + 1] = color.g; c[i * 3 + 2] = color.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
/** Merge every plain mesh under `owner` (and `owner` itself if it is a mesh) into one geometry. */
function gather(owner, skip) {
  owner.updateMatrixWorld(true);
  _inv.copy(owner.matrixWorld).invert();
  const geos = [];
  if (owner.isMesh) geos.push(piece(owner.geometry, _m4.identity(), owner.material.color));
  const dead = [];
  owner.traverse((o) => {
    if (o === owner || !o.isMesh || skip.has(o)) return;
    // Only meshes hanging straight off the owner through plain meshes: never another part.
    for (let p = o.parent; p !== owner; p = p.parent) if (skip.has(p) || !p.isMesh) return;
    geos.push(piece(o.geometry, _m4.multiplyMatrices(_inv, o.matrixWorld), o.material.color));
    dead.push(o);
  });
  for (const o of dead) o.removeFromParent();
  if (!geos.length) return null;
  const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos);
  if (geos.length > 1) for (const g of geos) g.dispose();
  return merged;
}
/** Free the baked geometry of `meshes` once they have left the scene. Checked after the
 *  current task, so a part moved from the rig into the scene (a ragdoll) keeps its geometry.
 *  Drawing a disposed geometry again just uploads it again, so an early call is harmless. */
const inScene = (o) => { while (o.parent) o = o.parent; return o.isScene; };
function releaseWhenGone(obj, meshes) {
  obj.addEventListener('removed', () => queueMicrotask(() => {
    for (const m of meshes) if (!inScene(m)) m.userData.baked.dispose();
  }));
}
function bake(root, parts, rifle, pilot, satchel) {
  const skip = new Set([...Object.values(parts), pilot, satchel].filter(Boolean));
  const all = [];
  for (const name in parts) {
    const m = parts[name];
    const g = gather(m, skip);
    m.userData.hitGeo = m.geometry;
    m.userData.baked = g;
    m.geometry = g; m.material = bakedMat;
    m.raycast = hitRaycast;
    all.push(m);
    releaseWhenGone(m, [m]); // ragdoll parts leave the rig one by one
  }
  const g = gather(rifle, skip);
  if (g) {
    const w = new THREE.Mesh(g, bakedMat);
    w.userData.baked = g;
    rifle.add(w);
    all.push(w);
    releaseWhenGone(rifle, [w]);
  }
  releaseWhenGone(root, all);
}

const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Procedural animation. pose: 'run' | 'aim' | 'kneel' | 'crouch' | 'throw' | 'jump' |
 * 'prone' | 'crawl' | 'proneAim' | 'flame' | 'spin' | 'stagger' | 'writhe', and the fight at the
 * sandbags: 'lunge' (bayonet), 'knife', 'smash' (rifle butt on a gun), 'aimDown'.
 * `inj` ({ armL, armR, legL, legR, disarmed }) layers wounds on top: dangling arms, limping.
 */
export function animateSoldier(rig, pose, phase, blend, throwT = 0, inj = null) {
  const s = Math.sin(phase), c = Math.cos(phase);
  const P = {
    hipsY: 0.92, hipsRX: 0, spineX: 0.05, spineZ: 0, neckX: 0,
    lTh: 0, rTh: 0, lKn: 0, rKn: 0, lThY: 0, rThY: 0, lThZ: 0, rThZ: 0,
    lSh: [-0.9, 0.0, 0.35], rSh: [-0.5, 0, -0.2], lEl: -1.1, rEl: -1.3,
    rifle: [0.05, 0.28, 0.28, -0.7, 0.4, 0.6],
  };
  if (pose === 'run') {
    P.hipsY = 0.9 + Math.abs(c) * 0.06;
    P.spineX = rig.lean ?? 0.28;
    P.neckX = -0.2;
    P.lTh = -s * 0.85; P.rTh = s * 0.85;
    P.lKn = Math.max(0, c) * 1.3 + 0.15; P.rKn = Math.max(0, -c) * 1.3 + 0.15;
    P.lSh = [-0.9 + s * 0.15, 0, 0.35]; P.rSh = [-0.4 - s * 0.15, 0, -0.25];
  } else if (pose === 'creep') {
    // Bent double, knees deep, rifle held low: a small target scuttling forward.
    P.hipsY = 0.66 + Math.abs(c) * 0.03;
    P.spineX = 0.85; P.neckX = -0.75;
    P.lTh = -0.7 - s * 0.55; P.rTh = -0.7 + s * 0.55;
    P.lKn = 1.25 + Math.max(0, c) * 0.6; P.rKn = 1.25 + Math.max(0, -c) * 0.6;
    P.lSh = [-1.1, 0, 0.3]; P.rSh = [-0.8, 0, -0.25]; P.lEl = -0.9; P.rEl = -1.1;
    P.rifle = [0.05, 0.22, 0.3, -0.35, 0.3, 0.4];
  } else if (pose === 'aim') {
    P.spineX = 0.08; P.neckX = 0.05;
    P.lTh = -0.25; P.rTh = 0.3; P.lKn = 0.35; P.rKn = 0.15;
    P.lSh = [-1.45, 0, 0.45]; P.rSh = [-1.2, 0, -0.55]; P.lEl = -0.25; P.rEl = -1.0;
    P.rifle = [0.08, 0.5, 0.32, 0, 0, 0];
  } else if (pose === 'crouch') {
    P.hipsY = 0.5; P.spineX = 0.55; P.neckX = -0.4;
    P.lTh = -1.5; P.rTh = -0.1; P.lKn = 1.7; P.rKn = 1.9;
    P.lSh = [-1.0, 0, 0.4]; P.rSh = [-0.6, 0, -0.2];
  } else if (pose === 'kneel') {
    // Right knee on the ground, left foot planted forward.
    P.hipsY = 0.56; P.spineX = 0.1; P.neckX = 0.05;
    P.lTh = -1.45; P.lKn = 1.45; P.rTh = 0.15; P.rKn = 1.55;
    P.lSh = [-1.45, 0, 0.45]; P.rSh = [-1.2, 0, -0.55]; P.lEl = -0.25; P.rEl = -1.0;
    P.rifle = [0.08, 0.5, 0.32, 0, 0, 0];
  } else if (pose === 'jump') {
    P.hipsY = 0.95; P.spineX = 0.35; P.neckX = -0.2;
    P.lTh = -1.1; P.rTh = -0.2; P.lKn = 1.5; P.rKn = 1.2;
    P.lSh = [-1.4, 0, 0.6]; P.rSh = [-0.2, 0, -0.6];
  } else if (pose === 'prone' || pose === 'crawl' || pose === 'proneAim') {
    // Body rotated forward onto the ground, face down; head raised.
    P.hipsY = 0.17; P.hipsRX = 1.5; P.spineX = 0; P.neckX = -0.9;
    // Legs flat on the ground, a little apart, heels down.
    P.lTh = 0.02; P.rTh = 0.02; P.lKn = 0.05; P.rKn = 0.05; P.lThZ = -0.14; P.rThZ = 0.14;
    P.lSh = [-2.5, 0, 0.3]; P.rSh = [-2.3, 0, -0.3]; P.lEl = -0.9; P.rEl = -1.1;
    P.rifle = [0.12, 0.75, 0.12, -1.5, 0, 0];
    if (pose === 'crawl') {
      // The low crawl: one knee drawn up along the ground beside him while the opposite elbow
      // reaches forward, then he pulls on the elbow and pushes off the knee, and changes sides.
      // The hips roll a little toward the drawn-up leg; the rifle rides across the forearms.
      const a = Math.max(0, -s), b = Math.max(0, s);   // left knee up, right knee up
      P.lThY = -1.57; P.rThY = 1.57;                   // knees turned out, so they bend along the ground
      P.lThZ = -0.12 - a * 0.85; P.rThZ = 0.12 + b * 0.85;
      P.lKn = 0.08 + a * 1.55; P.rKn = 0.08 + b * 1.55;
      P.lTh = 0.02; P.rTh = 0.02;
      P.spineZ = (a - b) * 0.1;
      P.lSh = [-2.3 - b * 0.55, 0, 0.45]; P.rSh = [-2.3 - a * 0.55, 0, -0.45];
      P.lEl = -1.25 + b * 0.55; P.rEl = -1.25 + a * 0.55;
      P.rifle = [0.22, 0.45, 0.1, -1.5, 0, 0.3];
    } else if (pose === 'proneAim') {
      P.neckX = -1.1;
      P.lSh = [-2.85, 0, 0.35]; P.rSh = [-2.65, 0, -0.45]; P.lEl = -0.2; P.rEl = -0.9;
      P.rifle = [0.08, 0.82, 0.18, -1.5, 0, 0];
    }
  } else if (pose === 'flame') {
    P.spineX = 0.12; P.neckX = 0.05;
    P.lTh = -0.35; P.rTh = 0.35; P.lKn = 0.35; P.rKn = 0.15;
    P.lSh = [-1.0, 0, 0.5]; P.rSh = [-0.4, 0, -0.35]; P.lEl = -0.7; P.rEl = -1.2;
    P.rifle = [0.08, 0.15, 0.32, -0.12, 0, 0];
  } else if (pose === 'spin') {
    // Spun round by an arm hit: arms flung out, knees buckling.
    P.hipsY = 0.8; P.spineX = 0.3; P.spineZ = 0.35; P.neckX = 0.3;
    P.lTh = -0.5; P.rTh = 0.2; P.lKn = 0.8; P.rKn = 0.5;
    P.lSh = [-0.3, 0, 1.4]; P.rSh = [-0.2, 0, -1.2]; P.lEl = -0.3; P.rEl = -0.4;
    P.rifle = [0.3, 0.1, 0.2, -1.2, 0.8, 0.9];
  } else if (pose === 'stagger') {
    // Knocked back by a body hit.
    P.hipsY = 0.86; P.spineX = -0.35; P.neckX = 0.35;
    P.lTh = 0.35; P.rTh = -0.3; P.lKn = 0.6; P.rKn = 0.3;
    P.lSh = [-0.6, 0, 0.7]; P.rSh = [-0.3, 0, -0.6]; P.lEl = -0.9; P.rEl = -0.5;
    P.rifle = [0.12, 0.2, 0.3, -0.3, 0.5, 0.6];
  } else if (pose === 'writhe') {
    // On his back, knees drawing up, clutching the wound.
    P.hipsY = 0.16; P.hipsRX = -1.48; P.spineX = 0.15 + Math.sin(phase * 0.7) * 0.1; P.neckX = 0.5;
    P.lTh = -0.6 - Math.max(0, s) * 0.6; P.rTh = -0.3 - Math.max(0, -s) * 0.7;
    P.lKn = 0.9 + Math.max(0, s) * 0.6; P.rKn = 0.6 + Math.max(0, -s) * 0.8;
    P.lSh = [-1.3 + s * 0.2, 0, 0.7]; P.rSh = [-1.5 - s * 0.2, 0, -0.6]; P.lEl = -1.8; P.rEl = -1.7;
    P.rifle = [0.35, 0.1, 0.1, -1.4, 0.6, 1.2];
  } else if (pose === 'drag') {
    // Walking backwards, bent over, hauling a man by his collar.
    P.hipsY = 0.8 + Math.abs(c) * 0.03; P.spineX = 0.85; P.neckX = -0.6;
    P.lTh = -0.5 + s * 0.35; P.rTh = -0.5 - s * 0.35; P.lKn = 0.7 + Math.max(0, -c) * 0.5; P.rKn = 0.7 + Math.max(0, c) * 0.5;
    P.lSh = [-1.15, 0, 0.15]; P.rSh = [-1.15, 0, -0.15]; P.lEl = -0.2; P.rEl = -0.2;
  } else if (pose === 'treat') {
    // Kneeling over a wounded man, working on him.
    P.hipsY = 0.5; P.spineX = 0.75; P.neckX = -0.3;
    P.lTh = -1.6; P.lKn = 2.0; P.rTh = 0.2; P.rKn = 1.9;
    P.lSh = [-1.1 + s * 0.25, 0, 0.25]; P.rSh = [-1.0 - s * 0.25, 0, -0.25]; P.lEl = -0.9; P.rEl = -0.7;
  } else if (pose === 'sit') {
    // Seated in a vehicle: thighs forward, knees bent, hands in the lap.
    P.hipsY = 0.48; P.spineX = -0.05; P.neckX = 0.05;
    P.lTh = -1.45; P.rTh = -1.45; P.lKn = 1.45; P.rKn = 1.45;
    P.lSh = [-0.8, 0, 0.15]; P.rSh = [-0.8, 0, -0.15]; P.lEl = -0.7; P.rEl = -0.7;
    P.rifle = [0.15, 0.25, 0.3, -1.1, 0, 0.3];
  } else if (pose === 'push') {
    // Shoulder down against the back of a stuck vehicle, legs driving; heaves in rhythm.
    const h = Math.max(0, s);
    P.hipsY = 0.78 - h * 0.05; P.spineX = 0.85 + h * 0.12; P.neckX = -0.75;
    P.lTh = -0.75 - h * 0.15; P.lKn = 1.0; P.rTh = 0.55 + h * 0.2; P.rKn = 0.2 + h * 0.15;
    P.lSh = [-2.05 - h * 0.1, 0, 0.25]; P.rSh = [-2.05 - h * 0.1, 0, -0.25]; P.lEl = -0.55 + h * 0.3; P.rEl = -0.55 + h * 0.3;
    P.rifle = [0.15, 0.3, -0.2, -1.4, 0, 0.4]; // slung
  } else if (pose === 'mg') {
    // Kneeling behind a machine gun, both hands on the grips.
    P.hipsY = 0.56; P.spineX = 0.25; P.neckX = -0.15;
    P.lTh = -1.45; P.lKn = 1.45; P.rTh = 0.15; P.rKn = 1.55;
    P.lSh = [-1.35, 0, 0.2]; P.rSh = [-1.35, 0, -0.2]; P.lEl = -0.35; P.rEl = -0.35;
  } else if (pose === 'lunge') {
    // Bayonet thrust at a man in the pit: drawn back to the hip (throwT 0-0.45), driven
    // forward and down with the weight on the front foot (0.45-0.6), then pulled back.
    const wind = Math.min(1, throwT / 0.45), out = throwT < 0.45 ? 0 : throwT < 0.6 ? (throwT - 0.45) / 0.15 : Math.max(0, 1 - (throwT - 0.6) / 0.4);
    P.hipsY = 0.86 - out * 0.12; P.spineX = 0.15 + out * 0.45 - wind * (1 - out) * 0.1; P.neckX = -0.1 - out * 0.25;
    P.lTh = -0.35 - out * 0.65; P.lKn = 0.35 + out * 0.55; P.rTh = 0.3 + out * 0.35; P.rKn = 0.15;
    P.lSh = [lerp(-1.2, -1.5, out), 0, 0.45]; P.lEl = lerp(-0.6, -0.1, out);
    P.rSh = [lerp(-0.5, -1.2, out), 0, -0.55]; P.rEl = lerp(-1.4, -0.5, out);
    P.rifle = [0.08, lerp(0.28, 0.4, out), lerp(0.05, 0.6, out) - wind * (1 - out) * 0.1, lerp(-0.1, 0.35, out), 0, 0];
  } else if (pose === 'knife') {
    // Overhand stab with the trench knife: fist raised (throwT 0-0.5), brought down hard.
    const up = Math.min(1, throwT / 0.5), down = throwT < 0.5 ? 0 : throwT < 0.65 ? (throwT - 0.5) / 0.15 : Math.max(0, 1 - (throwT - 0.65) / 0.35);
    P.hipsY = 0.88 - down * 0.1; P.spineX = 0.1 + down * 0.5; P.neckX = -0.15 - down * 0.3;
    P.lTh = -0.45 - down * 0.4; P.lKn = 0.4 + down * 0.4; P.rTh = 0.35; P.rKn = 0.2;
    P.rSh = [lerp(-0.6, -2.9, up * (1 - down)) + down * -0.9, 0, -0.25]; P.rEl = lerp(-0.3, -1.3, up * (1 - down)) - down * 0.2;
    P.lSh = [-1.3, 0, 0.35]; P.lEl = -0.4; // the other hand grabbing at him
    P.rifle = [0.15, 0.3, -0.2, -1.4, 0, 0.4]; // slung on his back
  } else if (pose === 'smash') {
    // Rifle reversed, butt down, raised and brought down on the gun again and again.
    const h = Math.max(0, Math.sin(phase)) ** 0.6;
    P.hipsY = 0.84; P.spineX = 0.15 + (1 - h) * 0.55; P.neckX = -0.35;
    P.lTh = -0.5; P.lKn = 0.5; P.rTh = 0.35; P.rKn = 0.25;
    P.lSh = [lerp(-1.2, -2.7, h), 0, 0.2]; P.rSh = [lerp(-1.0, -2.6, h), 0, -0.2]; P.lEl = -0.3; P.rEl = -0.45;
    P.rifle = [0.03, lerp(0.15, 0.85, h), 0.38, -1.5, 0, 0];
  } else if (pose === 'aimDown') {
    // Standing on the parapet, firing down into the pit.
    P.spineX = 0.55; P.neckX = 0.15;
    P.lTh = -0.35; P.rTh = 0.3; P.lKn = 0.45; P.rKn = 0.2;
    P.lSh = [-1.45, 0, 0.45]; P.rSh = [-1.2, 0, -0.55]; P.lEl = -0.25; P.rEl = -1.0;
    P.rifle = [0.08, 0.5, 0.32, 0.25, 0, 0];
  } else if (pose === 'throw') {
    P.spineX = 0.1 - Math.sin(throwT * Math.PI) * 0.3;
    P.lTh = -0.4; P.rTh = 0.35; P.lKn = 0.3; P.rKn = 0.2;
    P.rSh = [lerp(2.6, -1.8, throwT), 0, -0.2]; P.rEl = lerp(-1.4, -0.1, throwT);
    P.lSh = [-1.3, 0, 0.2]; P.lEl = -0.3;
    P.rifle = [-0.25, -0.05, 0.15, -1.3, 0, 0.2];
  }
  // ---- wounds layered over upright poses
  if (inj && P.hipsRX === 0 && pose !== 'spin') {
    const upright = pose !== 'stagger';
    if ((inj.disarmed || (rig.weapon === 'none' && (pose === 'run' || pose === 'jump' || pose === 'creep'))) && upright && pose !== 'drag' && pose !== 'treat' && pose !== 'push' && pose !== 'knife') {
      // Empty-handed: pump the arms while running, hands up otherwise.
      if (pose === 'run' || pose === 'jump') { P.lSh = [s * 0.9, 0, 0.15]; P.rSh = [-s * 0.9, 0, -0.15]; P.lEl = -1.3; P.rEl = -1.3; }
      else { P.lSh = [-1.2, 0, 0.3]; P.rSh = [-1.2, 0, -0.3]; P.lEl = -1.4; P.rEl = -1.4; }
    }
    if (inj.armL) { P.lSh = [0.15 + s * 0.15, 0, 0.12]; P.lEl = -0.15; }
    if (inj.armR) {
      P.rSh = [0.15 - s * 0.15, 0, -0.12]; P.rEl = -0.15;
      if (!inj.disarmed) P.rifle = [-0.05, 0.05, 0.25, -0.9, 0.2, 0.3]; // one-handed, muzzle drooping
    }
    if (pose === 'run' && (inj.legL || inj.legR)) {
      // Limp: the hurt leg barely swings or bends, the body dips and leans onto the good one.
      const hurtL = !!inj.legL;
      if (inj.legL) { P.lTh *= 0.35; P.lKn = 0.12; }
      if (inj.legR) { P.rTh *= 0.35; P.rKn = 0.12; }
      const onHurt = hurtL ? Math.max(0, -s) : Math.max(0, s);
      P.hipsY -= onHurt * 0.09;
      P.spineZ = (hurtL ? -1 : 1) * (0.06 + onHurt * 0.16);
    }
  }
  const k = blend;
  rig.spine.rotation.z = lerp(rig.spine.rotation.z, P.spineZ, k);
  rig.hips.position.y = lerp(rig.hips.position.y, P.hipsY, k);
  rig.hips.rotation.x = lerp(rig.hips.rotation.x, P.hipsRX, k);
  rig.spine.rotation.x = lerp(rig.spine.rotation.x, P.spineX, k);
  rig.neck.rotation.x = lerp(rig.neck.rotation.x, P.neckX, k);
  rig.LL.hp.rotation.x = lerp(rig.LL.hp.rotation.x, P.lTh, k);
  rig.RL.hp.rotation.x = lerp(rig.RL.hp.rotation.x, P.rTh, k);
  rig.LL.hp.rotation.y = lerp(rig.LL.hp.rotation.y, P.lThY, k);
  rig.RL.hp.rotation.y = lerp(rig.RL.hp.rotation.y, P.rThY, k);
  rig.LL.hp.rotation.z = lerp(rig.LL.hp.rotation.z, P.lThZ, k);
  rig.RL.hp.rotation.z = lerp(rig.RL.hp.rotation.z, P.rThZ, k);
  rig.LL.kn.rotation.x = lerp(rig.LL.kn.rotation.x, P.lKn, k);
  rig.RL.kn.rotation.x = lerp(rig.RL.kn.rotation.x, P.rKn, k);
  for (const [arm, sh, el] of [[rig.L, P.lSh, P.lEl], [rig.R, P.rSh, P.rEl]]) {
    arm.sh.rotation.x = lerp(arm.sh.rotation.x, sh[0], k);
    arm.sh.rotation.y = lerp(arm.sh.rotation.y, sh[1], k);
    arm.sh.rotation.z = lerp(arm.sh.rotation.z, sh[2], k);
    arm.el.rotation.x = lerp(arm.el.rotation.x, el, k);
  }
  const r = P.rifle;
  rig.rifle.position.set(lerp(rig.rifle.position.x, r[0], k), lerp(rig.rifle.position.y, r[1], k), lerp(rig.rifle.position.z, r[2], k));
  rig.rifle.rotation.set(lerp(rig.rifle.rotation.x, r[3], k), lerp(rig.rifle.rotation.y, r[4], k), lerp(rig.rifle.rotation.z, r[5], k));
}

// ---------- ragdoll ----------
export const GROUP = { GROUND: 1, RAGDOLL: 2, DEBRIS: 4 };

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

/** A dropped weapon tumbling as loose debris. */
export class LooseWeapon {
  constructor(rig, world, scene, material, velocity) {
    this.world = world; this.scene = scene; this.age = 0; this.frozen = false;
    const s = rig.scale || 1;
    rig.rifle.updateMatrixWorld(true);
    rig.rifle.matrixWorld.decompose(_p, _q, _s);
    const off = new THREE.Vector3(0, 0, 0.19 * s).applyQuaternion(_q);
    this.body = new CANNON.Body({
      mass: 4, material,
      shape: new CANNON.Box(new CANNON.Vec3(0.04 * s, 0.05 * s, 0.45 * s)),
      position: new CANNON.Vec3(_p.x + off.x, _p.y + off.y, _p.z + off.z),
      quaternion: new CANNON.Quaternion(_q.x, _q.y, _q.z, _q.w),
      collisionFilterGroup: GROUP.DEBRIS, collisionFilterMask: GROUP.GROUND | GROUP.RAGDOLL,
      linearDamping: 0.1, angularDamping: 0.4, allowSleep: true, sleepSpeedLimit: 0.25, sleepTimeLimit: 0.8,
    });
    this.body.velocity.set(velocity.x * 0.8 + (Math.random() - 0.5), 1.5, velocity.z * 0.8 + (Math.random() - 0.5));
    this.body.angularVelocity.set(Math.random() * 4, Math.random() * 4, Math.random() * 4);
    scene.attach(rig.rifle);
    world.addBody(this.body);
    this.mesh = rig.rifle;
    this.offset = new THREE.Vector3(0, 0, -0.19 * s);
    rig.rifleDropped = true;
  }
  update(dt) {
    this.age += dt;
    if (this.frozen) return;
    const b = this.body;
    this.mesh.position.set(b.position.x, b.position.y, b.position.z);
    this.mesh.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    this.mesh.position.add(_a.copy(this.offset).applyQuaternion(this.mesh.quaternion));
    if (this.age > 8 || (this.age > 1.5 && b.sleepState === CANNON.Body.SLEEPING)) { this.frozen = true; this.world.removeBody(b); }
  }
  dispose() { if (!this.frozen) this.world.removeBody(this.body); this.frozen = true; this.scene.remove(this.mesh); }
}

function bodyFromMesh(mesh, dims, mass, material, group, mask) {
  mesh.updateMatrixWorld(true);
  mesh.matrixWorld.decompose(_p, _q, _s);
  const body = new CANNON.Body({
    mass, material,
    shape: new CANNON.Box(new CANNON.Vec3(dims[0] / 2, dims[1] / 2, dims[2] / 2)),
    position: new CANNON.Vec3(_p.x, _p.y, _p.z),
    quaternion: new CANNON.Quaternion(_q.x, _q.y, _q.z, _q.w),
    linearDamping: 0.08, angularDamping: 0.45,
    collisionFilterGroup: group, collisionFilterMask: mask,
    allowSleep: true, sleepSpeedLimit: 0.25, sleepTimeLimit: 0.8,
  });
  return body;
}

export class Ragdoll {
  /**
   * Converts an animated soldier into physics bodies in place.
   * `velocity` is the soldier's movement velocity, carried into the ragdoll.
   */
  constructor(rig, world, scene, material, velocity) {
    this.world = world; this.scene = scene;
    this.bodies = []; this.constraints = []; this.links = []; this.joint = {}; this.severed = new Set();
    this.age = 0; this.frozen = false; this.stillTime = 0;
    rig.root.updateMatrixWorld(true);

    const mask = GROUP.GROUND | GROUP.DEBRIS;
    const dims = {
      torso: DIM.torso, head: DIM.head, uArmL: DIM.uArm, uArmR: DIM.uArm, fArmL: DIM.fArm, fArmR: DIM.fArm,
      thighL: DIM.thigh, thighR: DIM.thigh, shinL: DIM.shin, shinR: DIM.shin,
    };
    const B = {};
    const sc = rig.scale || 1;
    for (const name in rig.parts) {
      const mass = MASS[name.replace(/[LR]$/, '')] * sc * sc * sc;
      const b = bodyFromMesh(rig.parts[name], dims[name].map((d) => d * sc), mass, material, GROUP.RAGDOLL, mask);
      b.velocity.set(velocity.x, velocity.y, velocity.z);
      B[name] = b;
      this.bodies.push(b);
      world.addBody(b);
      const mesh = rig.parts[name];
      scene.attach(mesh); // keep world transform, detach from rig
      mesh.userData.body = b;
      mesh.userData.ragdoll = this;
      this.links.push([mesh, b]);
    }
    this.B = B;
    this.meshes = this.links.map((l) => l[0]);

    // The weapon falls as loose debris (unless it was already dropped).
    if (!rig.rifleDropped) {
      const w = new LooseWeapon(rig, world, scene, material, velocity);
      this.bodies.push(w.body);
      this.links.push([w.mesh, w.body, w.offset]);
      this.meshes.push(...w.mesh.children.filter((c) => c.isMesh));
    }

    // Joints. Positions come from the rig's pivots, axis from joint toward child.
    const J = (a, b, pivotObj, childName, angle, twist) => {
      pivotObj.getWorldPosition(_a);
      rig.parts[childName].getWorldPosition(_b);
      const axis = _b.clone().sub(_a).normalize();
      const wp = new CANNON.Vec3(_a.x, _a.y, _a.z), wa = new CANNON.Vec3(axis.x, axis.y, axis.z);
      const c = new CANNON.ConeTwistConstraint(B[a], B[b], {
        pivotA: B[a].pointToLocalFrame(wp), pivotB: B[b].pointToLocalFrame(wp),
        axisA: B[a].vectorToLocalFrame(wa), axisB: B[b].vectorToLocalFrame(wa),
        angle, twistAngle: twist, collideConnected: false,
      });
      world.addConstraint(c);
      this.constraints.push(c);
      this.joint[childName] = c;
    };
    J('torso', 'head', rig.neck, 'head', 0.6, 0.6);
    J('torso', 'uArmL', rig.L.sh, 'uArmL', 1.6, 0.8);
    J('torso', 'uArmR', rig.R.sh, 'uArmR', 1.6, 0.8);
    J('uArmL', 'fArmL', rig.L.el, 'fArmL', 1.2, 0.3);
    J('uArmR', 'fArmR', rig.R.el, 'fArmR', 1.2, 0.3);
    J('torso', 'thighL', rig.LL.hp, 'thighL', 1.0, 0.4);
    J('torso', 'thighR', rig.RL.hp, 'thighR', 1.0, 0.4);
    J('thighL', 'shinL', rig.LL.kn, 'shinL', 1.1, 0.2);
    J('thighR', 'shinR', rig.RL.kn, 'shinR', 1.1, 0.2);

    // Leftover rig pieces (helmet etc are children of parts, so they came along).
    scene.remove(rig.root);
  }

  applyImpulseAt(body, impulse, worldPoint) {
    body.wakeUp();
    const rel = new CANNON.Vec3(worldPoint.x - body.position.x, worldPoint.y - body.position.y, worldPoint.z - body.position.z);
    body.applyImpulse(new CANNON.Vec3(impulse.x, impulse.y, impulse.z), rel);
  }

  explode(center, power) {
    for (const b of this.bodies) {
      if (this.frozen) return;
      b.wakeUp();
      const d = new THREE.Vector3(b.position.x - center.x, b.position.y - center.y, b.position.z - center.z);
      const dist = Math.max(0.6, d.length());
      d.normalize(); d.y += 0.9; d.normalize();
      const f = (power / (dist * 0.6 + 0.6)) * b.mass * (0.7 + Math.random() * 0.6);
      b.applyImpulse(new CANNON.Vec3(d.x * f, d.y * f, d.z * f),
        new CANNON.Vec3((Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.2));
    }
  }

  /**
   * Blast trauma: tear limbs off at the joint. Returns the bodies that came free
   * (the part and whatever hangs from it) so the caller can fling them.
   */
  sever(names) {
    const out = [];
    for (const n of names) {
      const c = this.joint[n];
      if (!c || this.severed.has(n)) continue;
      this.severed.add(n);
      if (!this.frozen) this.world.removeConstraint(c);
      out.push(this.B[n]);
    }
    return out;
  }

  /** A settled corpse caught by a fresh blast comes back to life as physics. */
  unfreeze() {
    if (!this.frozen) return;
    this.frozen = false; this.age = 0; this.stillTime = 0;
    for (const [mesh, b, off] of this.links) {
      mesh.matrixAutoUpdate = true;
      _p.copy(mesh.position);
      if (off) _p.sub(_a.copy(off).applyQuaternion(mesh.quaternion));
      b.position.set(_p.x, _p.y, _p.z);
      b.quaternion.set(mesh.quaternion.x, mesh.quaternion.y, mesh.quaternion.z, mesh.quaternion.w);
      b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0);
      this.world.addBody(b);
      b.wakeUp();
    }
    for (const [name, c] of Object.entries(this.joint)) if (!this.severed.has(name)) this.world.addConstraint(c);
    for (const m of this.meshes) if (m.userData && m.userData.ragdoll === this) m.userData.body = this.links.find((l) => l[0] === m)?.[1] || null;
  }

  update(dt) {
    this.age += dt;
    if (this.frozen) return;
    for (const [mesh, b, off] of this.links) {
      mesh.position.set(b.position.x, b.position.y, b.position.z);
      mesh.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
      if (off) mesh.position.add(_p.copy(off).applyQuaternion(mesh.quaternion));
    }
    let moving = false;
    for (const b of this.bodies) if (b.sleepState !== CANNON.Body.SLEEPING && b.velocity.lengthSquared() > 0.04) { moving = true; break; }
    this.stillTime = moving ? 0 : this.stillTime + dt;
    // Freeze settled corpses: drop their physics to keep the simulation cheap.
    if ((this.stillTime > 1.5 && this.age > 2.5) || this.age > 14) this.freeze();
  }

  freeze() {
    if (this.frozen) return;
    this.frozen = true;
    // A settled body stops moving: work its matrices out once and stop recomputing them.
    for (const [mesh] of this.links) { mesh.updateMatrix(); mesh.matrixAutoUpdate = false; mesh.updateMatrixWorld(true); }
    for (const [name, c] of Object.entries(this.joint)) if (!this.severed.has(name)) this.world.removeConstraint(c);
    for (const b of this.bodies) this.world.removeBody(b);
    for (const m of this.meshes) if (m.userData) m.userData.body = null;
  }

  dispose() {
    this.freeze();
    for (const [mesh] of this.links) this.scene.remove(mesh);
  }
}
