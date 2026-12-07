// Campaign: a run of missions on different maps. Each mission sets the map, how hard the
// enemy starts (`level` = the endless-mode wave it begins at) and the weather and time of day
// (`tod`: dawn, dusk; `night`) of every wave.
//
// Historical campaigns (`camp`) are separate runs with their own unlocks. Their missions can also
// set: `winter` (snow smocks and winter kit), `barrage` (an opening bombardment of our line),
// `artyRation` (no new artillery each wave: it comes only with a supply drop), `mods` (fixed
// enemy numbers that override the usual per-wave ramp, see Game.difficulty), and per wave a
// `note` (the date and what happened), `mods`, and `supply` (an airdrop: artillery, flares, care;
// 'sea' brings the same by landing craft). `naval` (mission or wave): destroyers offshore fire
// salvos on enemies and tanks out in the field; `rockets` likewise brings Katyusha salvos from
// across the river. `airborne`: our side wears British airborne kit; `soviet`: Red Army kit and
// names. `smocks: false` keeps snow smocks off the enemy in a winter mission. `crew`: names
// for nest crews (index -> [rank, surname]).

export const CAMPAIGNS = {
  main: { title: 'CAMPAIGN' },
  omaha: {
    title: 'OMAHA BEACH', place: 'Normandy · 6–8 June 1944',
    intro: 'D-Day. The first waves were pinned on the sand below the bluffs for hours; by mid-morning small groups had climbed between the strongpoints. Now they have to hold the crest, and the villages and hedgerows beyond it, against the counterattacks, with the navy behind them.',
    epilogue: 'By 8 June the beachhead was secure. Omaha had joined up with the British at Gold, the Rangers on Pointe du Hoc had been relieved, and the fight moved inland into the hedgerows.',
  },
  stalingrad: {
    title: 'STALINGRAD', place: 'Volga · September–November 1942',
    intro: 'By September 1942 the enemy has reached the Volga. The 62nd Army holds a strip of ruined city along the river, in places only a few hundred metres deep, supplied by boat across the water at night. The order is: not a step back.',
    epilogue: 'On 19 November the counteroffensive broke through north and south of the city, and four days later the pincers met at Kalach. The army that had come to take Stalingrad was trapped; the last of it surrendered on 2 February 1943.',
  },
  pegasus: {
    title: 'PEGASUS BRIDGE', place: 'Normandy · 6–12 June 1944',
    intro: 'Just after midnight on 6 June 1944, gliders brought a company of airborne infantry down beside the bridges over the Caen Canal and the Orne. The canal bridge was taken in ten minutes. Now it has to be held until relief comes up from the beaches, and then the high ground beyond it.',
    epilogue: 'The bridges held. The canal bridge was renamed Pegasus Bridge after the winged horse on the airborne forces\' badge, and the ridge east of the Orne was held until the advance in August.',
  },
  bulge: {
    title: 'BATTLE OF THE BULGE', place: 'Ardennes · 16–26 December 1944',
    intro: 'Before dawn on 16 December 1944 a surprise offensive breaks over the thinly held, snowbound Ardennes. Hold the line from the first barrage to the relief of Bastogne.',
    epilogue: 'On 26 December an armored column broke through from the south and Bastogne was relieved. The offensive had stalled short of the Meuse; by late January 1945 the bulge was gone.',
  },
};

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

  // ---- Omaha Beach
  {
    id: 'easyred', camp: 'omaha', map: 'bluffs', title: 'Easy Red: The Crest', place: '6 June 1944', level: 1,
    mods: { tanks: 0, jeeps: 0, planeGap: Infinity, dogPacks: 0, mgnests: 1 },
    brief: 'The first wave hit the beach at 06:30. By nine a handful of men had climbed the bluff between two strongpoints. You hold the crest above Easy Red, with the beach and the burning landing craft behind you. Keep the way up open for everyone still below.',
    waves: [
      { w: 'wind', note: '09:00, 6 June: on top of the bluff at last. Grenadiers counterattack out of the hedgerows.' },
      { w: 'clear', naval: true, note: '10:30: destroyers come in close to the beach and fire over your heads.' },
      { w: 'clear', naval: true, note: '13:00: the draw below is open and men pour up it. Hold the crest.', mods: { mortars: 2 } },
    ],
  },
  {
    id: 'colleville', camp: 'omaha', map: 'town', title: 'Colleville', place: 'Colleville-sur-Mer · 6 June 1944', level: 2,
    naval: true, mods: { tanks: 0, jeeps: 0, planeGap: Infinity, dogPacks: 0 },
    brief: 'A church tower and a cluster of stone houses a mile inland. A company has fought its way into the village; the defenders come back street by street, with mortars ranged on every crossroads. Hold until dark.',
    waves: [
      { w: 'clear', note: 'Noon, 6 June: into the village. Grenadiers in the houses beyond the church.' },
      { w: 'wind', note: 'Afternoon: a counterattack from the south.', mods: { mortars: 2 } },
      { w: 'clear', tod: 'dusk', note: 'Evening: they try to cut the road back to the beach.', mods: { mgnests: 2 } },
      { w: 'clear', night: true, naval: false, note: 'Night: infiltrators in the dark. Flares up.' },
    ],
  },
  {
    id: 'formigny', camp: 'omaha', map: 'fields', title: 'The Hedgerows', place: 'Formigny · 7 June 1944', level: 3,
    mods: { jeeps: 0, planeGap: Infinity, dogPacks: 0, tanks: 1 },
    brief: 'D+1. Out of the beachhead and into the bocage: small fields boxed in by earth banks and thick hedges, where every lane can hide a gun. Assault guns come down the lanes with the infantry.',
    waves: [
      { w: 'fog', tod: 'dawn', note: 'Dawn, 7 June: mist over the hedgerows. Movement in the next field.' },
      { w: 'clear', note: 'Morning: assault guns on the lane.', mods: { tanks: 2 } },
      { w: 'rain', note: 'Afternoon: rain, and a counterattack from the south.' },
      { w: 'clear', tod: 'dusk', note: 'Evening: one more push before dark.', mods: { tanks: 2, mortars: 3 } },
    ],
  },
  {
    id: 'pointeduhoc', camp: 'omaha', map: 'bluffs', title: 'Pointe du Hoc', place: '6–8 June 1944', level: 4,
    naval: true, artyRation: true, mods: { tanks: 0, jeeps: 0, planeGap: Infinity, dogPacks: 0, rush: 0.5, smg: 0.4 },
    brief: 'West of Omaha, Rangers climbed a hundred-foot cliff on ropes and ladders and found the guns moved inland. Now they are cut off on the headland, short of ammunition, with the sea at their backs. The destroyers offshore are their artillery. Hold until relieved.',
    waves: [
      { w: 'clear', tod: 'dusk', note: 'Evening, 6 June: the first counterattack hits the perimeter.' },
      { w: 'clear', night: true, note: 'Night: they come in the dark, again and again before dawn.' },
      { w: 'fog', tod: 'dawn', supply: 'sea', note: '7 June: a landing craft gets in under the cliff with food, ammunition and reinforcements.' },
      { w: 'clear', night: true, note: 'Night, 7 June: another night on the point.' },
      { w: 'clear', tod: 'dawn', note: '8 June: the relief force is coming along the coast road. Hold on.' },
    ],
  },

  // ---- Stalingrad
  {
    id: 'mamayev', camp: 'stalingrad', map: 'hill', title: 'Mamayev Kurgan', place: '13–16 September 1942', level: 2,
    soviet: true, mods: { dogPacks: 0, planeGap: 25 },
    brief: 'An ancient burial mound above the city, the highest ground in Stalingrad: whoever holds it sees the river crossings. In the first days of the assault it changes hands again and again, and guardsmen are sent up the slope straight off the boats.',
    waves: [
      { w: 'clear', note: '13 September: the assault on the city begins. Bombers overhead.', mods: { planeGap: 16 } },
      { w: 'wind', tod: 'dusk', note: '14 September: they are on the summit. Hold the slope below it.' },
      { w: 'clear', night: true, note: 'Night: a guards division crosses the Volga under fire behind you.' },
      { w: 'fog', tod: 'dawn', note: '16 September: the guards retake the crest. Now hold it.', mods: { tanks: 2 } },
    ],
  },
  {
    id: 'elevator', camp: 'stalingrad', map: 'ruins', title: 'The Grain Elevator', place: '17–21 September 1942', level: 3,
    soviet: true, artyRation: true, mods: { dogPacks: 0, jeeps: 0, planeGap: 30 },
    brief: 'A concrete grain elevator towers over the south of the city. A few dozen guardsmen and naval infantry hold it against tanks and infantry for days, in heat, dust and burning grain, until the ammunition and water run out.',
    waves: [
      { w: 'clear', note: '17 September: they come at the elevator with tanks.', mods: { tanks: 2 } },
      { w: 'wind', note: '18 September: the grain is burning. Smoke everywhere.', mods: { smoke: 0.9 } },
      { w: 'clear', tod: 'dusk', note: '20 September: water and ammunition are running short.' },
      { w: 'clear', night: true, note: '21 September: one more night, then break out toward the river.' },
    ],
  },
  {
    id: 'pavlov', camp: 'stalingrad', map: 'ruins', title: 'Pavlov\'s House', place: '27 September – 25 November 1942', level: 4,
    soviet: true, rockets: true, crew: { 1: ['Sgt.', 'Pavlov'] }, mods: { dogPacks: 0, jeeps: 0, planeGap: 35, mortars: 2 },
    brief: 'A four-storey block of flats on a square near the river. A sergeant and a handful of men take it at the end of September and turn it into a fortress: mines and wire outside, machine guns in the windows, a trench back to the mill. For two months nothing gets across the square.',
    waves: [
      { w: 'clear', tod: 'dusk', note: '27 September: the house is yours. They come across the square at once.' },
      { w: 'rain', note: 'October: autumn rain, and attack after attack.', mods: { tanks: 2 } },
      { w: 'clear', night: true, supply: 'river', note: 'Night: ammunition and food come over the river and up the trench.' },
      { w: 'fog', tod: 'dawn', note: 'November: the first frosts. They try again.' },
      { w: 'snow', note: '25 November: hold until relieved.', mods: { tanks: 2 } },
    ],
  },
  {
    id: 'tractor', camp: 'stalingrad', map: 'ruins', title: 'The Tractor Factory', place: '14 October 1942', level: 5,
    soviet: true, rockets: true, mods: { dogPacks: 0, mortars: 3, planeGap: 14 },
    brief: 'The heaviest assault of the battle: five divisions, hundreds of tanks and wave after wave of dive-bombers against the factory district in the north of the city. Hold the workshops among the twisted girders. The guns and rocket launchers across the Volga are all the help you will get.',
    waves: [
      { w: 'clear', tod: 'dawn', note: '14 October, morning: the bombers come over in their hundreds.', mods: { planeGap: 9 } },
      { w: 'wind', note: 'Mid-morning: tanks into the factory yards.', mods: { tanks: 3 } },
      { w: 'clear', note: 'Afternoon: they have broken through to the river on your flank. Hold.', mods: { tanks: 4 } },
      { w: 'clear', night: true, note: 'Night: what is left of the division holds the last workshops.' },
    ],
  },
  {
    id: 'uranus', camp: 'stalingrad', map: 'ruins', title: 'Uranus', place: '19–23 November 1942', level: 6,
    soviet: true, rockets: true, winter: true, smocks: false, mods: { dogPacks: 0, planeGap: 40 },
    brief: 'Snow on the ruins. The 62nd Army is down to a few pockets along the bank, and ice floes on the Volga have all but cut it off. But on 19 November the guns open up north of the city: the counteroffensive. Pin the enemy in the city while the pincers close.',
    waves: [
      { w: 'fog', tod: 'dawn', note: '19 November: thunder to the north. The counteroffensive has begun.' },
      { w: 'snow', note: '20 November: they throw everything at the riverbank to finish it.', mods: { tanks: 3 } },
      { w: 'snow', night: true, supply: 'river', note: '21 November: a boat gets through the ice floes with ammunition.' },
      { w: 'clear', tod: 'dusk', note: '23 November: the pincers meet at Kalach. They are trapped now. Hold.' },
    ],
  },

  // ---- Pegasus Bridge
  {
    id: 'hamandjam', camp: 'pegasus', map: 'canal', title: 'Ham and Jam', place: 'Caen Canal · 6 June 1944', level: 1,
    airborne: true, mods: { tanks: 0, jeeps: 0, planeGap: Infinity, dogPacks: 0, mortars: 0, snipers: 0, mgnests: 0 },
    brief: '00:16. Three gliders come down in the dark yards from the bridge, and ten minutes later it is yours: "Ham and Jam". Fewer than ninety men hold both ends. They will come down the road from the village and over the canal. Hold until the paratroopers get in from the drop zone.',
    waves: [
      { w: 'clear', night: true, note: '00:30, 6 June: the bridge is taken. The garrison falls back and comes again.' },
      { w: 'clear', night: true, note: '01:30: armour feeling down the road toward the bridge.', mods: { tanks: 1 } },
      { w: 'fog', night: true, note: '03:00: the paratroopers are in from the drop zone. One more attack before dawn.' },
    ],
  },
  {
    id: 'leport', camp: 'pegasus', map: 'town', title: 'Le Port', place: 'Bénouville · 6 June 1944', level: 2,
    airborne: true, mods: { jeeps: 0, planeGap: Infinity, dogPacks: 0, snipers: 2 },
    brief: 'At dawn a parachute battalion holds the villages west of the bridge. Panzer grenadiers attack from the south; snipers work from the church tower and the rooftops. Hold the houses until the troops from the beaches get through.',
    waves: [
      { w: 'clear', tod: 'dawn', note: 'Dawn, 6 June: the fleet opens up on the coast behind you. Grenadiers in the streets.' },
      { w: 'clear', note: 'Morning: a sniper in the church tower.', mods: { snipers: 3 } },
      { w: 'wind', note: 'Late morning: half-tracks and assault guns from the south.', mods: { tanks: 2 } },
      { w: 'clear', note: 'Midday: the hardest attack of the morning. Hold until the commandos come.', mods: { mortars: 2 } },
    ],
  },
  {
    id: 'piper', camp: 'pegasus', map: 'canal', title: 'The Piper', place: 'Caen Canal · 6 June 1944', level: 3,
    airborne: true, mods: { jeeps: 0, planeGap: Infinity, dogPacks: 0 },
    brief: 'Daylight, and the bridge is in full view. Snipers and mortars on the far bank range on everyone who crosses it, and the enemy wants it back before the seaborne troops arrive. Somewhere down the road from the beaches the commandos are coming, with a piper at their head.',
    waves: [
      { w: 'clear', note: 'Morning: snipers and mortars range on the bridge from the far bank.', mods: { mortars: 2, snipers: 2 } },
      { w: 'clear', note: 'An aircraft comes down the canal to bomb the bridge.', mods: { planeGap: 18 } },
      { w: 'wind', note: 'Early afternoon: one more attack. Listen: bagpipes on the road from the coast.', mods: { tanks: 1 } },
    ],
  },
  {
    id: 'orneridge', camp: 'pegasus', map: 'hill', title: 'The Orne Ridge', place: 'Bréville–Le Mesnil · 7–12 June 1944', level: 4,
    airborne: true, mods: { jeeps: 0, planeGap: Infinity, dogPacks: 0 },
    brief: 'The bridges are held; the high ground east of the Orne must be too. Paratroopers and commandos dig in along the wooded ridge between Bréville and Le Mesnil, and for a week the enemy throws everything at it.',
    waves: [
      { w: 'clear', tod: 'dawn', note: '7 June: the first attacks on the ridge.' },
      { w: 'rain', note: '8 June: mortars and shellfire all day, then infantry.', mods: { mortars: 3 } },
      { w: 'clear', night: true, note: '10 June: a night attack out of Bréville.' },
      { w: 'fog', tod: 'dawn', note: '11 June: tanks come with the infantry.', mods: { tanks: 2 } },
      { w: 'clear', tod: 'dusk', note: '12 June: the last great attack. Tonight the gap at Bréville is closed.', mods: { tanks: 3 } },
    ],
  },

  // ---- Battle of the Bulge
  {
    id: 'losheim', camp: 'bulge', map: 'forest', title: 'The Losheim Gap', place: '16 December 1944', level: 2,
    winter: true, barrage: true, mods: { tanks: 0, jeeps: 0, planeGap: Infinity, dogPacks: 0 },
    brief: '05:30. The quietest sector of the front erupts: a barrage along eighty miles of the Ardennes, then infantry out of the fog and the snow-laden pines. Your division is new to the line. Hold.',
    waves: [
      { w: 'fog', tod: 'dawn', note: '05:30, 16 December: the barrage lifts. Infantry in the fog.' },
      { w: 'snow', note: 'Morning: they are feeling for gaps between the companies.' },
      { w: 'snow', tod: 'dusk', note: 'Afternoon: a last push before dark, with mortars.', mods: { mortars: 2 } },
    ],
  },
  {
    id: 'lanzerath', camp: 'bulge', map: 'hill', title: 'Lanzerath Ridge', place: '16 December 1944', level: 3,
    winter: true, mods: { tanks: 0, jeeps: 0, dogPacks: 0, planeGap: Infinity, smg: 0.5, rush: 0.5, mgnests: 1 },
    brief: 'An eighteen-man reconnaissance platoon dug in on a ridge above a village on the road the armoured spearhead needs. Paratroopers come up the open, snowy slope again and again. Hold until dark: every hour you hold costs the offensive.',
    waves: [
      { w: 'snow', tod: 'dawn', note: 'Morning: a column of paratroopers comes marching up the road below.' },
      { w: 'clear', note: 'Midday: they come straight up the open slope.' },
      { w: 'snow', tod: 'dusk', note: 'Afternoon: a third attack, from the flanks as well.' },
      { w: 'snow', night: true, note: 'Dusk: they work round in the dark. Make them pay for the ridge.' },
    ],
  },
  {
    id: 'twinvillages', camp: 'bulge', map: 'town', title: 'The Twin Villages', place: 'Krinkelt-Rocherath · 17–18 December 1944', level: 4,
    winter: true, mods: { tanks: 2, dogPacks: 0 },
    brief: 'Two villages astride the road to Elsenborn Ridge. Tanks and panzer grenadiers push into the streets in fog and darkness. Stop the infantry, call the guns down on the armour, and buy time for the line behind you to form.',
    waves: [
      { w: 'fog', note: '17 December: armour in the fog.' },
      { w: 'snow', night: true, note: 'Night: tanks in the streets, grenadiers among the houses.', mods: { tanks: 3 } },
      { w: 'fog', tod: 'dawn', note: '18 December, dawn: they come again.' },
      { w: 'snow', tod: 'dusk', note: 'Dusk: one more attack, then you pull back to the ridge.' },
    ],
  },
  {
    id: 'stvith', camp: 'bulge', map: 'fields', title: 'St. Vith', place: '17–21 December 1944', level: 5,
    winter: true, mods: { mortars: 3, mgnests: 2, dogPacks: 0 },
    brief: 'A road junction the offensive cannot do without. An armoured division holds a horseshoe of snowy hills east of the town for five days against assault guns, mortars and wave after wave of infantry.',
    waves: [
      { w: 'snow', note: '17 December: the first attacks hit the horseshoe.' },
      { w: 'fog', tod: 'dawn', note: '19 December: probing in the morning mist.' },
      { w: 'snow', night: true, note: '20 December: a night assault with flares and armour.', mods: { tanks: 2 } },
      { w: 'blizzard', note: '21 December: the heaviest attack yet comes out of a blizzard.', mods: { tanks: 3 } },
      { w: 'clear', tod: 'dusk', note: 'Dusk, 21 December: hold while the division is ordered back.' },
    ],
  },
  {
    id: 'bastogne', camp: 'bulge', map: 'forest', title: 'Bastogne: The Perimeter', place: '19–23 December 1944', level: 5,
    winter: true, artyRation: true, mods: { planeGap: Infinity, dogPacks: 1 },
    brief: 'Encircled. Airborne troops and tankers hold a ring of foxholes in the woods around the town, short of ammunition, winter clothing and medics. Artillery is rationed. On the 22nd the enemy demands surrender; the answer is one word.',
    waves: [
      { w: 'fog', note: '20 December: the ring closes around Bastogne.' },
      { w: 'snow', night: true, note: '21 December: attacks probe the perimeter at night.' },
      { w: 'blizzard', note: '22 December: a surrender demand comes in under a white flag. The reply: "Nuts!"' },
      { w: 'clear', supply: true, note: '23 December: the skies clear. Supplies come down by parachute.', mods: { tanks: 2 } },
    ],
  },
  {
    id: 'christmas', camp: 'bulge', map: 'fields', title: 'Christmas Day', place: 'Bastogne · 24–26 December 1944', level: 6,
    winter: true, artyRation: true, mods: { tanks: 3, planeGap: 22, dogPacks: 0 },
    brief: 'Christmas Eve: bombers hit the town. Before dawn on Christmas Day tanks and grenadiers come over the open snow on the west side of the perimeter. Hold until the relief column breaks through.',
    waves: [
      { w: 'snow', night: true, note: '24 December: bombers over Bastogne.', mods: { tanks: 0, planeGap: 12 } },
      { w: 'clear', tod: 'dawn', note: '25 December, before dawn: tanks over the snow.' },
      { w: 'clear', supply: true, note: 'Christmas Day: more supplies fall from a clear sky. They keep coming.' },
      { w: 'snow', tod: 'dusk', note: '26 December: the armored relief column is close. Hold on.' },
    ],
  },
];

/** Missions of one campaign, with their index in MISSIONS. */
export const missionsOf = (camp) => MISSIONS.map((m, idx) => ({ m, idx })).filter((x) => (x.m.camp || 'main') === camp);

const KEY = 'mg_campaign';

export function loadProgress() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (p && typeof p.unlocked === 'number') return { unlocked: p.unlocked, best: p.best || {}, camps: p.camps || {} };
  } catch { /* corrupt save */ }
  return { unlocked: 1, best: {}, camps: {} };
}

/** How many missions of `camp` are open (the main campaign keeps its old save field). */
export function unlockedIn(p, camp) { return camp === 'main' ? p.unlocked : p.camps[camp] || 1; }

/** The mission after `idx` in the same campaign, or -1 at its end. */
export function nextMission(idx) {
  const list = missionsOf(MISSIONS[idx].camp || 'main');
  const i = list.findIndex((x) => x.idx === idx);
  return i >= 0 && i + 1 < list.length ? list[i + 1].idx : -1;
}

/** Record a completed mission; unlocks the next in its campaign. Returns the updated progress. */
export function completeMission(idx, score) {
  const p = loadProgress();
  const m = MISSIONS[idx], camp = m.camp || 'main';
  const list = missionsOf(camp), pos = list.findIndex((x) => x.idx === idx);
  const open = Math.min(list.length, pos + 2);
  if (camp === 'main') p.unlocked = Math.max(p.unlocked, open);
  else p.camps[camp] = Math.max(p.camps[camp] || 1, open);
  p.best[m.id] = Math.max(p.best[m.id] || 0, score);
  localStorage.setItem(KEY, JSON.stringify(p));
  return p;
}
