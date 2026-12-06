// Campaign: a run of missions on different maps. Each mission sets the map, how hard the
// enemy starts (`level` = the endless-mode wave it begins at) and the weather and time of day
// (`tod`: dawn, dusk; `night`) of every wave.

export const MISSIONS = [
  {
    id: 'hedgerows', map: 'fields', title: 'Hedgerow Fields', place: 'Normandy · June 1944', level: 1,
    brief: 'Hold the farm track behind the bocage. They attack at first light across the brook, then jeeps and snipers in the orchards.',
    waves: [{ w: 'clear', tod: 'dawn' }, { w: 'clear' }, { w: 'rain' }],
  },
  {
    id: 'ridge', map: 'desert', title: 'Desert Ridge', place: 'Tunisia · February 1943', level: 2,
    brief: 'A rocky ridge over open sand. Little cover for them, or you. A sandstorm is blowing in.',
    waves: [{ w: 'clear' }, { w: 'wind', tod: 'dusk' }, { w: 'sandstorm' }, { w: 'clear', night: true }],
  },
  {
    id: 'forest', map: 'forest', title: 'Frozen Forest', place: 'Ardennes · December 1944', level: 3,
    brief: 'Dug in among the pines above a frozen creek. Fire through the trees, or bring them down on the men behind them. Expect dogs.',
    waves: [{ w: 'snow' }, { w: 'fog', tod: 'dawn' }, { w: 'blizzard' }, { w: 'snow', night: true }],
  },
  {
    id: 'town', map: 'town', title: 'Ruined Town', place: 'Normandy · July 1944', level: 4,
    brief: 'Rubble, broken walls and a canal. Machine guns and mortars will try to dig in among the ruins, and the rain turns it all to mud.',
    waves: [{ w: 'rain' }, { w: 'storm' }, { w: 'fog', tod: 'dawn' }, { w: 'rain', night: true }, { w: 'clear', tod: 'dusk' }],
  },
  {
    id: 'hill', map: 'hill', title: 'Hill 112', place: 'Normandy · July 1944', level: 5,
    brief: 'A shell-torn hilltop everyone wants. Everything they have will come up that slope.',
    waves: [{ w: 'clear', tod: 'dawn' }, { w: 'wind' }, { w: 'rain' }, { w: 'storm', night: true }, { w: 'fog' }, { w: 'clear', tod: 'dusk' }],
  },
];

const KEY = 'mg_campaign';

export function loadProgress() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (p && typeof p.unlocked === 'number') return { unlocked: p.unlocked, best: p.best || {} };
  } catch { /* corrupt save */ }
  return { unlocked: 1, best: {} };
}

/** Record a completed mission; unlocks the next. Returns the updated progress. */
export function completeMission(idx, score) {
  const p = loadProgress();
  const m = MISSIONS[idx];
  p.unlocked = Math.max(p.unlocked, Math.min(MISSIONS.length, idx + 2));
  p.best[m.id] = Math.max(p.best[m.id] || 0, score);
  localStorage.setItem(KEY, JSON.stringify(p));
  return p;
}
