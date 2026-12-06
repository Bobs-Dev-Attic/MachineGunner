// Every attacker gets a personality: an archetype plus random variation.
//   aggression  0..1  how readily he keeps charging instead of stopping to shoot or taking cover
//   courage     0..1  resistance to suppression and fear; low courage soldiers break and run
//   agility     0..1  jumping, diving, getting back up, zig-zagging
//   speed       x     running speed multiplier
//   size        x     body scale (height and bulk); bigger soldiers take more punishment
//   accuracy    x     hit chance multiplier
//   voice       x     pitch multiplier for grunts and screams

const ARCHETYPES = {
  regular:   { w: 40, aggression: 0.5,  courage: 0.55, agility: 0.5,  speed: 1.0,  size: 1.0,  accuracy: 1.0 },
  recruit:   { w: 22, aggression: 0.3,  courage: 0.22, agility: 0.45, speed: 1.0,  size: 0.95, accuracy: 0.65 },
  veteran:   { w: 12, aggression: 0.45, courage: 0.85, agility: 0.6,  speed: 0.95, size: 1.0,  accuracy: 1.45 },
  runner:    { w: 10, aggression: 0.6,  courage: 0.5,  agility: 0.95, speed: 1.3,  size: 0.9,  accuracy: 0.85 },
  berserker: { w: 6,  aggression: 0.97, courage: 0.95, agility: 0.7,  speed: 1.22, size: 1.03, accuracy: 0.7 },
  brute:     { w: 8,  aggression: 0.7,  courage: 0.8,  agility: 0.2,  speed: 0.8,  size: 1.15, accuracy: 0.9 },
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
  const size = clamp(a.size * (1 + jitter(0.06)), 0.84, 1.24);
  return {
    archetype: name,
    aggression: clamp(a.aggression + jitter(0.15), 0, 1),
    courage: clamp(a.courage + jitter(0.15), 0, 1),
    agility: clamp(a.agility + jitter(0.15), 0, 1),
    speed: a.speed * (1 + jitter(0.1)),
    size,
    accuracy: a.accuracy * (1 + jitter(0.15)),
    voice: (1 / size) * (0.88 + Math.random() * 0.3),
  };
}
