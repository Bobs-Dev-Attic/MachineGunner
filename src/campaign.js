// Campaign: a run of missions on different maps. Each mission sets the map, how hard the
// enemy starts (`level` = the endless-mode wave it begins at) and the weather of every wave.

export const MISSIONS = [
  {
    id: 'hedgerows', map: 'fields', title: 'Hedgerow Fields', place: 'Normandy · June 1944', level: 1,
    brief: 'Hold the farm track behind the bocage. Infantry first, then jeeps and snipers in the orchards.',
    waves: [{ w: 'clear' }, { w: 'clear' }, { w: 'rain' }],
  },
  {
    id: 'ridge', map: 'desert', title: 'Desert Ridge', place: 'Tunisia · February 1943', level: 2,
    brief: 'A rocky ridge over open sand. Little cover for them, or you. A sandstorm is blowing in.',
    waves: [{ w: 'clear' }, { w: 'wind' }, { w: 'sandstorm' }, { w: 'clear', night: true }],
  },
  {
    id: 'forest', map: 'forest', title: 'Frozen Forest', place: 'Ardennes · December 1944', level: 3,
    brief: 'Dug in among the pines. Fire through the trees, or bring them down on the men behind them.',
    waves: [{ w: 'snow' }, { w: 'fog' }, { w: 'blizzard' }, { w: 'snow', night: true }],
  },
  {
    id: 'town', map: 'town', title: 'Ruined Town', place: 'Normandy · July 1944', level: 4,
    brief: 'Rubble and broken walls. Machine guns and mortars will try to dig in among the ruins.',
    waves: [{ w: 'rain' }, { w: 'storm' }, { w: 'fog' }, { w: 'rain', night: true }, { w: 'clear' }],
  },
  {
    id: 'hill', map: 'hill', title: 'Hill 112', place: 'Normandy · July 1944', level: 5,
    brief: 'A shell-torn hilltop everyone wants. Everything they have will come up that slope.',
    waves: [{ w: 'clear' }, { w: 'wind' }, { w: 'rain' }, { w: 'storm', night: true }, { w: 'fog' }, { w: 'clear', night: true }],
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
