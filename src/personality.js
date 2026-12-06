// Every attacker gets a personality: an archetype plus random variation.
//   aggression  0..1  how readily he keeps charging instead of stopping to shoot or taking cover
//   courage     0..1  resistance to suppression and fear; low courage soldiers break and run
//   agility     0..1  jumping, diving, getting back up, zig-zagging
//   speed       x     running speed multiplier
//   size        x     body scale (height and bulk); bigger soldiers take more punishment
//   accuracy    x     hit chance multiplier
//   voice       x     pitch multiplier for grunts and screams
//   build       x     bulk: shoulder and chest width (wiry 0.8 .. barrel-chested 1.3)
//   tough       x     extra hit points on top of what size and build give
//   gait              how he crosses the ground:
//                       straight  head down, straight at the nest
//                       weave     wide, quick zig-zags
//                       bound     sprint a few seconds, drop and fire, sprint again
//                       creep     bent double, slower, low to the ground
//                       hopper    dashes from shell hole to shell hole, pausing in each
//   cadence     x     stride rate;  lean  forward lean of the body when running

const ARCHETYPES = {
  regular:   { w: 36, aggression: 0.5,  courage: 0.55, agility: 0.5,  speed: 1.0,  size: 1.0,  build: 1.0,  accuracy: 1.0,  tough: 1.0,
    gaits: { straight: 2, weave: 2, bound: 3, creep: 1, hopper: 2 } },
  recruit:   { w: 20, aggression: 0.3,  courage: 0.22, agility: 0.45, speed: 1.0,  size: 0.94, build: 0.92, accuracy: 0.65, tough: 0.9,
    gaits: { straight: 3, weave: 1, bound: 1, creep: 3, hopper: 2 } },
  veteran:   { w: 11, aggression: 0.45, courage: 0.85, agility: 0.6,  speed: 0.95, size: 1.0,  build: 1.05, accuracy: 1.45, tough: 1.1,
    gaits: { straight: 0, weave: 1, bound: 4, creep: 2, hopper: 3 } },
  runner:    { w: 9,  aggression: 0.6,  courage: 0.5,  agility: 0.95, speed: 1.32, size: 0.88, build: 0.86, accuracy: 0.85, tough: 0.9,
    gaits: { straight: 1, weave: 5, bound: 1, creep: 0, hopper: 2 } },
  scout:     { w: 6,  aggression: 0.4,  courage: 0.4,  agility: 0.9,  speed: 1.2,  size: 0.84, build: 0.82, accuracy: 1.1,  tough: 0.85,
    gaits: { straight: 0, weave: 2, bound: 1, creep: 2, hopper: 4 } },
  marksman:  { w: 6,  aggression: 0.22, courage: 0.7,  agility: 0.45, speed: 0.9,  size: 0.98, build: 0.95, accuracy: 1.85, tough: 1.0,
    gaits: { straight: 0, weave: 0, bound: 4, creep: 3, hopper: 2 } },
  berserker: { w: 5,  aggression: 0.97, courage: 0.95, agility: 0.7,  speed: 1.22, size: 1.05, build: 1.12, accuracy: 0.7,  tough: 1.15,
    gaits: { straight: 6, weave: 1, bound: 0, creep: 0, hopper: 0 } },
  brute:     { w: 7,  aggression: 0.7,  courage: 0.8,  agility: 0.2,  speed: 0.8,  size: 1.18, build: 1.25, accuracy: 0.9,  tough: 1.3,
    gaits: { straight: 5, weave: 0, bound: 1, creep: 0, hopper: 0 } },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const jitter = (a) => (Math.random() - 0.5) * 2 * a;

export function rollPersonality(wave, forced) {
  // Later waves bring more veterans and berserkers, fewer green recruits.
  const weights = Object.entries(ARCHETYPES).map(([name, a]) => {
    let w = a.w;
    if (name === 'recruit') w *= Math.max(0.3, 1 - wave * 0.08);
    if (name === 'veteran' || name === 'berserker') w *= 1 + wave * 0.12;
    return [name, w];
  });
  let name = forced;
  if (!name) {
    let r = Math.random() * weights.reduce((s, [, w]) => s + w, 0);
    for (const [n, w] of weights) { if ((r -= w) <= 0) { name = n; break; } }
    name = name || 'regular';
  }
  const a = ARCHETYPES[name];
  // Height and bulk vary a lot from man to man, around his type.
  const size = clamp(a.size * (1 + jitter(0.11)), 0.8, 1.32);
  const build = clamp(a.build * (1 + jitter(0.1)), 0.78, 1.34);
  const agility = clamp(a.agility + jitter(0.18) - (build - 1) * 0.3, 0, 1);
  let gait = 'straight';
  let r = Math.random() * Object.values(a.gaits).reduce((t, w) => t + w, 0);
  for (const [gname, w] of Object.entries(a.gaits)) { if ((r -= w) <= 0) { gait = gname; break; } }
  return {
    archetype: name,
    aggression: clamp(a.aggression + jitter(0.15), 0, 1),
    courage: clamp(a.courage + jitter(0.15), 0, 1),
    agility,
    // Long legs and a light frame are quick; heavy men are slower.
    speed: a.speed * (1 + jitter(0.18)) * (1 + (size - 1) * 0.35) * (1 - (build - 1) * 0.4),
    size, build,
    tough: a.tough * (1 + jitter(0.1)),
    accuracy: a.accuracy * (1 + jitter(0.15)),
    voice: (1 / size) * (0.88 + Math.random() * 0.3),
    gait,
    cadence: 0.86 + Math.random() * 0.3,
    lean: clamp(0.18 + Math.random() * 0.28 + (gait === 'straight' ? 0.1 : 0) + (name === 'brute' ? 0.08 : 0), 0.12, 0.6),
  };
}

/** Friendly gunner's body: height and bulk, for the crew of a nest or a replacement. */
export function rollBody() {
  return { size: clamp(1 + jitter(0.12), 0.84, 1.2), build: clamp(1 + jitter(0.13), 0.8, 1.28) };
}
