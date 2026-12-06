import * as THREE from 'three';
import * as CANNON from 'cannon-es';

// ---------- shared low-poly assets ----------
const M = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
const MAT = {
  tunic: M(0x535a5e), trousers: M(0x43484a), skin: M(0xc99a74), helmet: M(0x3e4441),
  boot: M(0x26201b), wood: M(0x5a3c22), metal: M(0x2b2b2b), satchel: M(0x6b5a3a),
  tunicOfficer: M(0x6d6a60),
  // Our side: olive drab with a flatter, wide-brimmed helmet.
  allyTunic: M(0x5f6236), allyTrousers: M(0x55573a), allyHelmet: M(0x4b5130),
  armband: M(0xe8e4d8),
};
const brimGeo = new THREE.CylinderGeometry(0.21, 0.23, 0.025, 8);
const bandGeo = new THREE.BoxGeometry(0.125, 0.08, 0.125);
const medBagGeo = new THREE.BoxGeometry(0.2, 0.16, 0.1);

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
const bootGeo = new THREE.BoxGeometry(0.14, 0.09, 0.24);
const rifleStockGeo = new THREE.BoxGeometry(0.05, 0.08, 0.7);
const rifleBarrelGeo = new THREE.BoxGeometry(0.025, 0.025, 0.45);
const satchelGeo = new THREE.BoxGeometry(0.26, 0.22, 0.12);
const packGeo = new THREE.BoxGeometry(0.3, 0.3, 0.12);
const smgGeo = new THREE.BoxGeometry(0.045, 0.07, 0.42);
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
export function buildSoldier({ grenadier = false, officer = false, weapon = 'rifle', scale = 1, ally = false, medic = false, build = 1, lean = 0.28 } = {}) {
  const root = new THREE.Group();
  root.scale.setScalar(scale);
  const hips = new THREE.Group(); hips.position.y = 0.92; root.add(hips);
  const spine = new THREE.Group(); hips.add(spine);
  const tunic = ally ? MAT.allyTunic : officer ? MAT.tunicOfficer : MAT.tunic;
  const trousers = ally ? MAT.allyTrousers : MAT.trousers;
  const torso = part('torso', GEO.torso, tunic, spine, 0.3);
  // Bulk: a broad chest and shoulders, or a narrow, wiry frame.
  torso.scale.set(build, 1, 0.75 + build * 0.25);

  const neck = new THREE.Group(); neck.position.y = 0.6; spine.add(neck);
  const head = part('head', GEO.head, MAT.skin, neck, 0.13);
  const helmet = new THREE.Mesh(helmetGeo, ally ? MAT.allyHelmet : MAT.helmet); helmet.position.y = 0.04; head.add(helmet);
  if (ally) { helmet.scale.y = 0.6; const brim = new THREE.Mesh(brimGeo, MAT.allyHelmet); brim.position.y = 0.045; head.add(brim); }
  else { const rim = new THREE.Mesh(rimGeo, MAT.helmet); rim.position.y = 0.035; head.add(rim); }

  if (medic) {
    // Aid bag on the hip instead of a pack.
    const bag = new THREE.Mesh(medBagGeo, MAT.satchel); bag.position.set(-0.2, -0.22, 0.05); torso.add(bag);
  } else if (weapon === 'flamer') {
    // Twin fuel tanks on the back.
    for (const sx of [-0.09, 0.09]) {
      const t = new THREE.Mesh(tankGeo, MAT.metal); t.position.set(sx, 0.02, -0.2); torso.add(t);
    }
  } else {
    const back = new THREE.Mesh(packGeo, MAT.satchel); back.position.set(0, 0.05, -0.17); torso.add(back);
  }

  const arm = (side) => {
    const sh = new THREE.Group(); sh.position.set(side * (0.27 + (build - 1) * 0.15), 0.55, 0); spine.add(sh);
    const ua = part(side < 0 ? 'uArmL' : 'uArmR', GEO.uArm, tunic, sh, -0.16);
    ua.scale.set(0.8 + build * 0.2, 1, 0.8 + build * 0.2);
    // Medics wear a plain white armband on the left arm.
    if (medic && side < 0) { const b = new THREE.Mesh(bandGeo, MAT.armband); b.position.y = 0.05; ua.add(b); }
    const el = new THREE.Group(); el.position.y = -0.32; sh.add(el);
    const fa = part(side < 0 ? 'fArmL' : 'fArmR', GEO.fArm, ally ? MAT.allyTunic : MAT.tunic, el, -0.15);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), MAT.skin);
    hand.position.y = -0.17; fa.add(hand);
    return { sh, ua, el, fa };
  };
  const leg = (side) => {
    const hp = new THREE.Group(); hp.position.set(side * (0.11 + (build - 1) * 0.05), 0, 0); hips.add(hp);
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
  }
  rifle.add(muzzle);
  spine.add(rifle);

  let satchel = null;
  if (grenadier) {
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
  return { root, hips, spine, neck, L, R, LL, RL, rifle, muzzle, parts, hitMeshes, satchel, pilot, weapon, scale, build, lean, rifleDropped: weapon === 'none' };
}

const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Procedural animation. pose: 'run' | 'aim' | 'kneel' | 'crouch' | 'throw' | 'jump' |
 * 'prone' | 'crawl' | 'proneAim' | 'flame' | 'spin' | 'stagger' | 'writhe'.
 * `inj` ({ armL, armR, legL, legR, disarmed }) layers wounds on top: dangling arms, limping.
 */
export function animateSoldier(rig, pose, phase, blend, throwT = 0, inj = null) {
  const s = Math.sin(phase), c = Math.cos(phase);
  const P = {
    hipsY: 0.92, hipsRX: 0, spineX: 0.05, spineZ: 0, neckX: 0,
    lTh: 0, rTh: 0, lKn: 0, rKn: 0,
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
    P.lTh = 0.05; P.rTh = 0.05; P.lKn = 0.1; P.rKn = 0.1;
    P.lSh = [-2.5, 0, 0.3]; P.rSh = [-2.3, 0, -0.3]; P.lEl = -0.9; P.rEl = -1.1;
    P.rifle = [0.12, 0.75, 0.12, -1.5, 0, 0];
    if (pose === 'crawl') {
      // Alternate elbow pulls and knee pushes.
      P.lSh = [-2.4 - s * 0.5, 0, 0.35]; P.rSh = [-2.4 + s * 0.5, 0, -0.35];
      P.lEl = -1.0 - Math.max(0, s) * 0.8; P.rEl = -1.0 - Math.max(0, -s) * 0.8;
      P.lTh = 0.1 + Math.max(0, -s) * 0.6; P.rTh = 0.1 + Math.max(0, s) * 0.6;
      P.lKn = 0.3 + Math.max(0, -s) * 1.2; P.rKn = 0.3 + Math.max(0, s) * 1.2;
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
    if ((inj.disarmed || (rig.weapon === 'none' && (pose === 'run' || pose === 'jump' || pose === 'creep'))) && upright && pose !== 'drag' && pose !== 'treat' && pose !== 'push') {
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
      if (off) mesh.position.add(off.clone().applyQuaternion(mesh.quaternion));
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
    for (const [name, c] of Object.entries(this.joint)) if (!this.severed.has(name)) this.world.removeConstraint(c);
    for (const b of this.bodies) this.world.removeBody(b);
    for (const m of this.meshes) if (m.userData) m.userData.body = null;
  }

  dispose() {
    this.freeze();
    for (const [mesh] of this.links) this.scene.remove(mesh);
  }
}
