// How hard each wave hits. Pure: no game state, so it can be tested (test/difficulty.test.js).

// Arcade difficulty: how the waves are scaled on each level.
export const ARCADE_LEVELS = {
  easy: { name: 'RECRUIT', men: 0.5, alive: 0.6, hp: 0.8, aim: 0.65, speed: 0.92, gap: 1.5, armour: -1, extra: -1, air: 1.6, breakT: 1.4,
    note: 'Half the men, slower and worse shots, less armour, longer breathers' },
  normal: { name: 'REGULAR', men: 1, alive: 1, hp: 1, aim: 1, speed: 1, gap: 1, armour: 0, extra: 0, air: 1, breakT: 1,
    note: 'Arcade as it comes: up to 160 men a wave' },
  hard: { name: 'VETERAN', men: 1.25, alive: 1.15, hp: 1.2, aim: 1.25, speed: 1.05, gap: 0.8, armour: 1, extra: 0, air: 0.8, breakT: 0.85,
    note: 'More men, tougher and better shots, an extra tank and scout car, shorter breathers' },
  insane: { name: 'HELL', men: 1.5, alive: 1.25, hp: 1.4, aim: 1.5, speed: 1.1, gap: 0.6, armour: 2, extra: 1, air: 0.6, breakT: 0.7,
    note: 'Everything they have: up to 240 men a wave, two more tanks, more mortars, snipers and planes' },
};

/** How hard wave `w` hits. Everything ramps a little every wave; our line has guns, a rifle
 *  squad, replacements and artillery to answer it.
 *  `arcade`: arcade rules on; `level`: its ARCADE_LEVELS entry; `ship`: an air-raid-only map
 *  (at sea); `island`: the Pacific island map. */
export function waveDifficulty(w, { arcade = false, level = ARCADE_LEVELS.normal, ship = false, island = false } = {}) {
  const k = Math.max(0, w - 1);
  const tiers = ['Probing attack', 'Probing attack', 'Assault', 'Assault', 'Heavy assault', 'Heavy assault', 'Heavy assault', 'All-out assault', 'All-out assault', 'All-out assault'];
  const D = {
    tier: tiers[Math.min(k, tiers.length - 1)] + (w > 10 ? ` +${w - 10}` : ''),
    // How many come on foot: 30 in the first wave, up to 90; Arcade throws in everything it can.
    men: arcade ? Math.min(160, Math.round(50 + k * 14)) : Math.min(90, Math.round(30 + k * 8)),
    menCap: arcade ? 160 : 90,
    maxAlive: arcade ? Math.min(Math.round(50 + w * 4), 80) : Math.min(Math.round(36 + w * 3), 64), // out there at once
    groupMin: 10, groupMax: 15,                              // they come on in groups of 10-15
    groupGap: Math.max(arcade ? 3 : 4.5, (14 - w * 0.9) * (arcade ? 0.6 : 1)), // seconds between groups
    gap: Math.max(0.22, 1.5 - w * 0.13),                     // seconds between men joining
    hp: Math.min(1.7, 1 + k * 0.04),                         // better kit, more determined men
    speed: Math.min(1.3, 1 + k * 0.02),
    aim: Math.min(2.6, 1.1 + k * 0.14),                      // their riflemen shoot straighter
    grenadier: Math.min(0.45, 0.12 + w * 0.028),
    flamer: Math.min(0.3, 0.06 + (w - 2) * 0.04),
    rush: w >= 2 ? Math.min(0.65, 0.18 + (w - 2) * 0.07) : 0, // chance a spawn is a whole group together
    group: Math.min(12, 4 + Math.floor(w * 0.8)),             // the most men in one group
    smoke: Math.min(0.85, 0.4 + w * 0.04),
    smg: 0.32,                                               // share of submachine gunners
    jeeps: Math.min(1 + Math.floor((w - 2) / 2), 4),
    tanks: w >= 4 ? Math.min(1 + Math.floor((w - 4) / 3), 3) : 0,
    mortars: w >= 3 ? Math.min(1 + Math.floor((w - 3) / 2), 4) : 0,
    snipers: w >= 2 ? Math.min(1 + Math.floor((w - 2) / 3), 3) : 0,
    mgnests: w >= 4 ? Math.min(1 + Math.floor((w - 4) / 3), 3) : 0,
    dogPacks: w >= 3 ? Math.min(1 + Math.floor((w - 3) / 2), 4) : 0,
    planeGap: Math.max(16, 42 - w * 2.2),
    breakT: Math.max(6, 10 - w * 0.3),
  };
  if (arcade) {
    // The arcade difficulty level scales the whole wave.
    const L = level;
    D.men = Math.round(D.men * L.men); D.menCap = Math.round(D.menCap * L.men);
    D.maxAlive = Math.min(100, Math.round(D.maxAlive * L.alive));
    D.hp *= L.hp; D.aim *= L.aim; D.speed *= L.speed;
    D.groupGap *= L.gap; D.planeGap *= L.air; D.breakT *= L.breakT;
    if (w >= 4) D.tanks = Math.max(0, D.tanks + L.armour);
    if (w >= 2) D.jeeps = Math.max(0, D.jeeps + L.armour);
    if (w >= 3) { D.mortars = Math.max(0, D.mortars + L.extra); D.snipers = Math.max(0, D.snipers + L.extra); }
  }
  // At sea there is nobody to come across the field: every wave is an air raid, more aircraft
  // each time and more of them kamikazes. On a Pacific island some of the aircraft are too.
  if (ship) {
    const L = arcade ? level : null;
    Object.assign(D, { men: 0, menCap: 0, jeeps: 0, tanks: 0, mortars: 0, snipers: 0, mgnests: 0, dogPacks: 0, planeGap: Infinity,
      raid: Math.round((3 + w * 2) * (L ? L.men : 1)), raidGap: Math.max(3.5, 10 - w * 0.6) * (L ? L.air : 1), kamikaze: Math.min(0.85, 0.25 + w * 0.07) });
  } else if (island) {
    D.kamikaze = w >= 3 ? 0.2 : 0; D.dogPacks = 0; D.tanks = Math.min(D.tanks, 1);
  }
  return D;
}
