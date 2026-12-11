import { getJSON, setJSON } from './storage.js';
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
// across the river. `heavyFlak`: a big night of it overhead, the sky full of anti-aircraft fire
// (skywar.js). `airborne`: our side wears British airborne kit; `soviet`: Red Army kit and
// names. `smocks: false` keeps snow smocks off the enemy in a winter mission. `crew`: names
// for nest crews (index -> [rank, surname]). `kit`: whose army holds the line (us, british,
// desert, aussie, indian, french, airborne, soviet); `foe` (mission or wave): whose army
// attacks (german, afrika, italian, vichy, iraqi). Campaigns are listed in the order fought.

export const CAMPAIGNS = {
  main: { title: 'CAMPAIGN' },
  france: {
    title: 'FRANCE', place: 'France · 1940 and 1944',
    intro: 'Two summers, four years apart. In May 1940 the armoured breakthrough at Sedan cuts the Allied armies in two, and French and British troops fight rearguard battles back to the sea. In August 1944 the Allies are back, and the enemy throws its armour at the Normandy breakout.',
    epilogue: 'Stonne, Calais and the Dunkirk perimeter bought time for more than 338,000 men to be carried off the beaches. Four years later Hill 317 held for six days, and the counterattack at Mortain broke against it.',
  },
  africa: {
    title: 'NORTH AFRICA', place: 'Libya and Tunisia · 1941–1943',
    intro: 'Two years of war along the coast road. The armoured columns swing back and forth across the desert, and every few months somebody has to stand and hold: a fortress port, a minefield box, a mountain road.',
    epilogue: 'On 13 May 1943 the last Axis forces in Tunisia surrendered, around a quarter of a million men. North Africa was clear, and the road to Sicily open.',
  },
  mideast: {
    title: 'MIDDLE EAST', place: 'Iraq and Syria · May–June 1941',
    intro: 'In the spring of 1941 a coup in Baghdad threatens the oil and the air route to India, and Vichy French Syria opens its airfields to the enemy. Scratch forces of British, Indian, Australian, Free French and Assyrian troops hold on until help arrives.',
    epilogue: 'The revolt in Iraq collapsed at the end of May, and Damascus fell on 21 June. The armistice signed at Acre on 14 July 1941 brought Syria and Lebanon under Allied control.',
  },
  russia: {
    title: 'RUSSIA', place: 'Soviet Union · 1941–1943',
    intro: 'On 22 June 1941 the largest invasion in history crosses the frontier. The Red Army reels back toward Leningrad and Moscow, holds, and two summers later meets the last great offensive in the east at Kursk.',
    epilogue: 'At Kursk the last great summer offensive in the east broke on the defence lines within a week. From then on the Red Army attacked, and did not stop until Berlin.',
  },
  alamein: {
    title: 'EL ALAMEIN', place: 'Egypt · July–November 1942',
    intro: 'Sixty miles from Alexandria the desert narrows between the sea and the Qattara Depression. Here the Eighth Army stops falling back. First it has to hold; then, in October, it attacks, and has to hold what it takes.',
    epilogue: 'On 4 November 1942 the Axis army broke and began a retreat that did not end until Tunisia. "Before Alamein we never had a victory," Churchill later wrote. "After Alamein we never had a defeat."',
  },
  pacific: {
    title: 'PACIFIC', place: 'Guadalcanal 1942 · Okinawa 1945',
    intro: 'August 1942: Marines have landed on Guadalcanal and taken the unfinished airfield. Around its edge they dig in among the palms and the jungle, and the counterattacks come at night, straight in, with the bayonet. Three years later, off Okinawa, the attacks come from the sky.',
    epilogue: 'Guadalcanal was given up by its defenders in February 1943, the first land offensive in the Pacific won. Off Okinawa the fleet stayed on station through nearly three months of air attack until the island was taken in June 1945.',
  },
  stalingrad: {
    title: 'STALINGRAD', place: 'Volga · September–November 1942',
    intro: 'By September 1942 the enemy has reached the Volga. The 62nd Army holds a strip of ruined city along the river, in places only a few hundred metres deep, supplied by boat across the water at night. The order is: not a step back.',
    epilogue: 'On 19 November the counteroffensive broke through north and south of the city, and four days later the pincers met at Kalach. The army that had come to take Stalingrad was trapped; the last of it surrendered on 2 February 1943.',
  },
  sicily: {
    title: 'SICILY', place: 'Sicily · July 1943',
    intro: 'On the night of 9 July 1943 the invasion of Sicily begins with gliders and paratroopers scattered by a gale. By dawn the bridges and landing beaches are under counterattack from tanks and infantry.',
    epilogue: 'Thirty-eight days after the landings the Allies entered Messina. Mussolini had fallen during the campaign, and in September the Allies landed on the mainland.',
  },
  italy: {
    title: 'ITALY', place: 'Italy · 1943–1944',
    intro: 'Up the length of Italy, river by river and mountain by mountain. Twice the Allies come ashore behind the line and have to hold a beachhead against everything thrown at it, and in the mountains the monastery hill at Cassino bars the road to Rome.',
    epilogue: 'The Anzio beachhead held, Cassino fell in May 1944, and on 4 June the Allies entered Rome. The fighting in Italy went on until the surrender of 2 May 1945.',
  },
  pegasus: {
    title: 'PEGASUS BRIDGE', place: 'Normandy · 6–12 June 1944',
    intro: 'Just after midnight on 6 June 1944, gliders brought a company of airborne infantry down beside the bridges over the Caen Canal and the Orne. The canal bridge was taken in ten minutes. Now it has to be held until relief comes up from the beaches, and then the high ground beyond it.',
    epilogue: 'The bridges held. The canal bridge was renamed Pegasus Bridge after the winged horse on the airborne forces\' badge, and the ridge east of the Orne was held until the advance in August.',
  },
  omaha: {
    title: 'OMAHA BEACH', place: 'Normandy · 6–8 June 1944',
    intro: 'D-Day. The first waves were pinned on the sand below the bluffs for hours; by mid-morning small groups had climbed between the strongpoints. Now they have to hold the crest, and the villages and hedgerows beyond it, against the counterattacks, with the navy behind them.',
    epilogue: 'By 8 June the beachhead was secure. Omaha had joined up with the British at Gold, the Rangers on Pointe du Hoc had been relieved, and the fight moved inland into the hedgerows.',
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
    brief: 'Hold the farm track behind the bocage. They attack at first light across the brook, then scout cars and snipers in the orchards.',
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
  {
    id: 'thebridge', map: 'canal', objective: 'bridge', title: 'The Bridge', place: 'Holland · September 1944', level: 4,
    brief: 'The road bridge over the canal is the only way forward for the armour coming up behind you. The enemy has no hope of holding it now, so they mean to drop it in the water: engineers with charges will come with every attack.',
    waves: [{ w: 'clear', tod: 'dawn' }, { w: 'wind' }, { w: 'rain', tod: 'dusk' }, { w: 'clear', night: true }],
  },
  {
    id: 'thepass', map: 'cassino', objective: 'pass', title: 'The Mountain Pass', place: 'Italy · October 1943', level: 5,
    brief: 'The road climbs between two walls of rock and over the saddle behind you, the only way through the mountains for miles. Hold the throat of the pass: they will try to slip men through it in the dark and the rain.',
    waves: [{ w: 'clear' }, { w: 'fog', tod: 'dawn' }, { w: 'rain' }, { w: 'storm', night: true }],
  },
  {
    id: 'airstrip', map: 'desert', objective: 'airfield', title: 'The Airstrip', place: 'Libya · June 1942', level: 5,
    brief: 'A forward landing ground in the desert, the fighters refuelled and rearmed between sorties a few hundred yards behind you. A raiding column is coming for it with sappers. Keep them off the planes and the petrol.',
    waves: [{ w: 'clear' }, { w: 'wind', tod: 'dusk' }, { w: 'clear', night: true }, { w: 'sandstorm' }],
  },
  {
    id: 'gunline', map: 'fields', objective: 'battery', title: 'The Gun Line', place: 'Normandy · August 1944', level: 6,
    brief: 'The field guns dug in on your flank have been breaking up every attack for a week, and the enemy knows exactly where they are. This time infantry are coming for the guns themselves. Every gun they reach is one less firing for you.',
    waves: [{ w: 'clear', tod: 'dawn' }, { w: 'clear' }, { w: 'rain' }, { w: 'fog', night: true }, { w: 'clear', tod: 'dusk' }],
  },
  {
    id: 'railhead', map: 'forest', objective: 'railway', winter: true, title: 'The Railhead', place: 'Belgium · January 1945', level: 6,
    brief: 'Every shell and ration for the front comes in by train to the railhead in the woods behind you. A battle group has slipped round in the snow to cut the line: the engine, the ammunition train and the points.',
    waves: [{ w: 'snow' }, { w: 'fog', tod: 'dawn' }, { w: 'blizzard' }, { w: 'snow', night: true }],
  },
  {
    id: 'dump', map: 'town', objective: 'depot', title: 'The Supply Dump', place: 'France · September 1944', level: 7,
    brief: 'The advance has outrun its supplies, and everything it has left is stacked under nets in the yards behind you: shells, small-arms ammunition, mortar bombs and petrol. Cut-off enemy troops are trying to fight their way back through the town. Keep them away from it.',
    waves: [{ w: 'rain' }, { w: 'clear', tod: 'dusk' }, { w: 'storm', night: true }, { w: 'fog', tod: 'dawn' }, { w: 'clear' }],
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
    id: 'formigny', nest: 'wall', camp: 'omaha', map: 'fields', title: 'The Hedgerows', place: 'Formigny · 7 June 1944', level: 3,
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
    id: 'pointeduhoc', heavyFlak: true, camp: 'omaha', map: 'bluffs', title: 'Pointe du Hoc', place: '6–8 June 1944', level: 4,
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
    id: 'hamandjam', heavyFlak: true, objective: 'bridge', camp: 'pegasus', map: 'canal', title: 'Ham and Jam', place: 'Caen Canal · 6 June 1944', level: 1,
    airborne: true, mods: { tanks: 0, jeeps: 0, planeGap: Infinity, dogPacks: 0, mortars: 0, snipers: 0, mgnests: 0 },
    brief: '00:16. Three gliders come down in the dark yards from the bridge, and ten minutes later it is yours: "Ham and Jam". Fewer than ninety men hold both ends. They will come down the road from the village and over the canal. Hold until the paratroopers get in from the drop zone.',
    waves: [
      { w: 'clear', night: true, note: '00:30, 6 June: the bridge is taken. The garrison falls back and comes again.' },
      { w: 'clear', night: true, note: '01:30: armour feeling down the road toward the bridge.', mods: { tanks: 1 } },
      { w: 'fog', night: true, note: '03:00: the paratroopers are in from the drop zone. One more attack before dawn.' },
    ],
  },
  {
    id: 'leport', heavyFlak: true, nest: 'hasty', camp: 'pegasus', map: 'town', title: 'Le Port', place: 'Bénouville · 6 June 1944', level: 2,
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
    id: 'piper', heavyFlak: true, objective: 'bridge', camp: 'pegasus', map: 'canal', title: 'The Piper', place: 'Caen Canal · 6 June 1944', level: 3,
    airborne: true, mods: { jeeps: 0, planeGap: Infinity, dogPacks: 0 },
    brief: 'Daylight, and the bridge is in full view. Snipers and mortars on the far bank range on everyone who crosses it, and the enemy wants it back before the seaborne troops arrive. Somewhere down the road from the beaches the commandos are coming, with a piper at their head.',
    waves: [
      { w: 'clear', note: 'Morning: snipers and mortars range on the bridge from the far bank.', mods: { mortars: 2, snipers: 2 } },
      { w: 'clear', note: 'An aircraft comes down the canal to bomb the bridge.', mods: { planeGap: 18 } },
      { w: 'wind', note: 'Early afternoon: one more attack. Listen: bagpipes on the road from the coast.', mods: { tanks: 1 } },
    ],
  },
  {
    id: 'orneridge', nest: 'hasty', camp: 'pegasus', map: 'hill', title: 'The Orne Ridge', place: 'Bréville–Le Mesnil · 7–12 June 1944', level: 4,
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
    id: 'lanzerath', nest: 'pit', camp: 'bulge', map: 'hill', title: 'Lanzerath Ridge', place: '16 December 1944', level: 3,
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
    id: 'stvith', objective: 'railway', nest: 'pit', camp: 'bulge', map: 'fields', title: 'St. Vith', place: '17–21 December 1944', level: 5,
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
    id: 'christmas', heavyFlak: true, nest: 'pit', camp: 'bulge', map: 'fields', title: 'Christmas Day', place: 'Bastogne · 24–26 December 1944', level: 6,
    winter: true, artyRation: true, mods: { tanks: 3, planeGap: 22, dogPacks: 0 },
    brief: 'Christmas Eve: bombers hit the town. Before dawn on Christmas Day tanks and grenadiers come over the open snow on the west side of the perimeter. Hold until the relief column breaks through.',
    waves: [
      { w: 'snow', night: true, note: '24 December: bombers over Bastogne.', mods: { tanks: 0, planeGap: 12 } },
      { w: 'clear', tod: 'dawn', note: '25 December, before dawn: tanks over the snow.' },
      { w: 'clear', supply: true, note: 'Christmas Day: more supplies fall from a clear sky. They keep coming.' },
      { w: 'snow', tod: 'dusk', note: '26 December: the armored relief column is close. Hold on.' },
    ],
  },

  // ---- France
  {
    id: 'stonne', camp: 'france', map: 'town', title: 'Stonne', place: '15–17 May 1940', level: 2,
    kit: 'french', mods: { jeeps: 0, dogPacks: 0, planeGap: 20 },
    brief: 'A hilltop village south of Sedan, the hinge of the breakthrough. French tanks and infantry and the panzers take it and lose it again, more than a dozen times in three days. Hold the village.',
    waves: [
      { w: 'clear', tod: 'dawn', note: '15 May: the village changes hands for the first time before breakfast.', mods: { tanks: 2 } },
      { w: 'clear', note: '16 May: French heavy tanks retake it. Now the counterattack.', mods: { tanks: 3 } },
      { w: 'wind', tod: 'dusk', note: 'Evening: it has changed hands again and again. One more time.' },
      { w: 'clear', night: true, note: '17 May: a last night attack on the hill.' },
    ],
  },
  {
    id: 'calais', camp: 'france', map: 'town', title: 'Calais', place: '23–26 May 1940', level: 3,
    kit: 'british', artyRation: true, mods: { jeeps: 0, dogPacks: 0, planeGap: 30 },
    brief: 'Two rifle battalions and a handful of tanks are ordered to hold Calais to the last. A panzer division closes round the old town walls, and the ships do not come. Every hour here is an hour for Dunkirk.',
    waves: [
      { w: 'clear', note: '23 May: tanks on the roads south of the town.', mods: { tanks: 2 } },
      { w: 'wind', note: '24 May: shelling all day, then infantry into the suburbs.', mods: { mortars: 3 } },
      { w: 'clear', tod: 'dusk', note: '25 May: the order comes. No evacuation: hold.' },
      { w: 'clear', note: '26 May: dive-bombers over the citadel. The last attack.', mods: { planeGap: 10, tanks: 2 } },
    ],
  },
  {
    id: 'dunkirk', camp: 'france', map: 'bluffs', title: 'Dunkirk', place: '28 May – 2 June 1940', level: 3,
    kit: 'british', naval: true, mods: { jeeps: 0, dogPacks: 0, planeGap: 25 },
    brief: 'Behind you the beaches are black with men waiting for the boats: destroyers, ferries, fishing boats, pleasure steamers. In front of you is the perimeter, canals and dykes held by a few battalions of British and French rearguard. Hold until the last boats are loaded.',
    waves: [
      { w: 'clear', note: '28 May: the perimeter closes. Hold the line of the canal.' },
      { w: 'wind', note: '30 May: smoke from the burning oil tanks drifts over the beaches.', mods: { smoke: 0.8 } },
      { w: 'clear', note: '1 June: dive-bombers over the ships behind you.', mods: { planeGap: 10 } },
      { w: 'clear', night: true, note: '2 June: the last British troops go aboard. The French rearguard holds on.' },
    ],
  },
  {
    id: 'mortain', camp: 'france', map: 'hill', title: 'Hill 317', place: 'Mortain · 7–12 August 1944', level: 5,
    kit: 'us', mods: { jeeps: 0, dogPacks: 0, planeGap: Infinity },
    brief: 'Four years later. A panzer counterattack strikes for the sea to cut the Normandy breakout off at Avranches. On Hill 317 above Mortain a battalion is surrounded, but its observers can see for miles. Call the guns and hold the hill.',
    waves: [
      { w: 'fog', tod: 'dawn', note: '7 August, before dawn: tanks out of the mist around Mortain.', mods: { tanks: 3 } },
      { w: 'clear', note: '9 August: surrounded. An officer comes up under a white flag to demand surrender. Refused.', mods: { tanks: 2 } },
      { w: 'clear', supply: true, note: '10 August: supplies are dropped by parachute, some of them onto the enemy.' },
      { w: 'clear', night: true, note: '11 August: medical supplies arrive packed inside smoke shells. One more night.' },
      { w: 'clear', tod: 'dawn', note: '12 August: relief is coming up the hill.' },
    ],
  },

  // ---- North Africa
  {
    id: 'tobruk', nest: 'deep', camp: 'africa', map: 'desert', title: 'Tobruk', place: '13–14 April 1941', level: 2,
    kit: 'aussie', foe: 'afrika', mods: { jeeps: 0, dogPacks: 0, planeGap: 30 },
    brief: 'The fortress port is surrounded. Australian infantry hold the perimeter posts in the sand. When the tanks come through the wire, they let them pass and fight the infantry behind, and leave the tanks to the guns.',
    waves: [
      { w: 'clear', night: true, note: '13 April, night: infantry cut a gap in the wire.' },
      { w: 'clear', tod: 'dawn', note: '14 April, Easter Monday, dawn: tanks through the gap. Stop the infantry behind them.', mods: { tanks: 3 } },
      { w: 'sandstorm', note: 'Morning: the tanks turn back. Another attack in the dust.' },
    ],
  },
  {
    id: 'birhakeim', nest: 'deep', camp: 'africa', map: 'desert', title: 'Bir Hakeim', place: '27 May – 10 June 1942', level: 3,
    kit: 'french', foe: 'italian', artyRation: true, mods: { jeeps: 0, dogPacks: 0, planeGap: 25 },
    brief: 'A minefield box at the southern end of the Gazala line, held by a Free French brigade. For two weeks it is shelled, bombed and assaulted, and it does not break. On the last night the garrison breaks out through the minefields.',
    waves: [
      { w: 'clear', tod: 'dawn', note: '27 May: Italian tanks charge straight at the minefields.', mods: { tanks: 3 } },
      { w: 'clear', note: '2–3 June: surrounded. A demand to surrender is refused.', foe: 'afrika' },
      { w: 'sandstorm', note: 'June: dive-bombers again and again.', foe: 'afrika', mods: { planeGap: 10 } },
      { w: 'clear', tod: 'dusk', note: '9 June: the final assault on the box.', foe: 'afrika', mods: { tanks: 2 } },
      { w: 'clear', night: true, note: '10 June, night: break out through the mines. Cover the column.', foe: 'afrika' },
    ],
  },
  {
    id: 'thala', objective: 'pass', camp: 'africa', map: 'hill', title: 'Thala', place: 'Tunisia · 21–22 February 1943', level: 4,
    kit: 'british', foe: 'afrika', mods: { jeeps: 0, dogPacks: 0, planeGap: 35 },
    brief: 'After Kasserine Pass the road north runs through Thala. A thin British force of infantry, a few tanks and every gun that can be found stands across it as the panzers come up from the pass.',
    waves: [
      { w: 'clear', tod: 'dusk', note: '21 February, dusk: tanks come up the road in the gloom, a captured tank leading them.', mods: { tanks: 3 } },
      { w: 'clear', night: true, note: 'Night: fighting among the guns.' },
      { w: 'clear', tod: 'dawn', note: '22 February: American artillery has arrived overnight and opens up. Hold.', mods: { tanks: 2 } },
    ],
  },
  {
    id: 'elguettar', camp: 'africa', map: 'hill', title: 'El Guettar', place: 'Tunisia · 23 March 1943', level: 5,
    kit: 'us', foe: 'afrika', mods: { jeeps: 0, dogPacks: 0, planeGap: 30 },
    brief: 'In the valley below, a panzer division rolls forward in the dawn mist. The infantry hold the hills on either side, and the tank destroyers and guns hold the valley floor. Hold the ridge.',
    waves: [
      { w: 'fog', tod: 'dawn', note: '23 March, dawn: tanks out of the mist in the valley.', mods: { tanks: 4 } },
      { w: 'clear', note: 'Morning: the tank destroyers fight it out below you.', mods: { tanks: 3 } },
      { w: 'clear', tod: 'dusk', note: 'Late afternoon: a second attack behind a bombardment.', mods: { tanks: 2, mortars: 3 } },
    ],
  },

  // ---- Middle East
  {
    id: 'habbaniya', objective: 'airfield', camp: 'mideast', map: 'desert', title: 'Habbaniya', place: 'Iraq · 2–6 May 1941', level: 1,
    kit: 'desert', foe: 'iraqi', mods: { tanks: 0, jeeps: 0, dogPacks: 0, planeGap: 40, mortars: 2 },
    brief: 'A flying school in the desert, its training aircraft fitted to carry bombs, its defenders a few companies of infantry, Assyrian levies and armoured cars. An army has dug in on the plateau above with its guns trained on the airfield. Hold the perimeter fence.',
    waves: [
      { w: 'clear', tod: 'dawn', note: '2 May, before dawn: the school\'s aircraft take off to bomb the plateau. The guns answer.' },
      { w: 'wind', note: '3 May: infantry probe the fence.' },
      { w: 'clear', night: true, note: '5 May: a night raid on the plateau. They come back at you in the dark.' },
      { w: 'clear', note: '6 May: they are pulling back from the plateau. Their reinforcements come up the road.', mods: { tanks: 1 } },
    ],
  },
  {
    id: 'fallujah', camp: 'mideast', map: 'town', title: 'Fallujah', place: 'Iraq · 22 May 1941', level: 2,
    kit: 'desert', foe: 'iraqi', mods: { jeeps: 0, dogPacks: 0, planeGap: Infinity },
    brief: 'The town and its bridge over the Euphrates were taken on the 19th. Before dawn on the 22nd a brigade with light tanks counterattacks from the east to take it back. Hold the streets until reinforcements come across the river.',
    waves: [
      { w: 'clear', night: true, note: '22 May, 02:30: infantry come in from the east in the dark.' },
      { w: 'clear', tod: 'dawn', note: 'Dawn: light tanks in the streets.', mods: { tanks: 2 } },
      { w: 'wind', note: 'Morning: reinforcements cross the river behind you. One more push.' },
    ],
  },
  {
    id: 'merdjayoun', camp: 'mideast', map: 'hill', title: 'Merdjayoun', place: 'Lebanon · 15–17 June 1941', level: 3,
    kit: 'aussie', foe: 'vichy', mods: { jeeps: 0, dogPacks: 0, planeGap: 35 },
    brief: 'In the hills of southern Lebanon the advance has stalled. Vichy French tanks and colonial infantry counterattack around the ridge at Merdjayoun. Hold the road south.',
    waves: [
      { w: 'clear', tod: 'dawn', note: '15 June: tanks come down the road from Merdjayoun.', mods: { tanks: 2 } },
      { w: 'clear', note: '16 June: colonial infantry work through the hills.' },
      { w: 'clear', night: true, note: '17 June: a night attack along the ridge.' },
    ],
  },
  {
    id: 'mezze', camp: 'mideast', map: 'town', title: 'Mezze', place: 'Damascus · 19–20 June 1941', level: 4,
    kit: 'indian', foe: 'vichy', artyRation: true, mods: { jeeps: 0, dogPacks: 0, planeGap: Infinity },
    brief: 'At the gates of Damascus, Indian infantry have taken the village of Mezze. Then they are cut off: tanks and infantry close round them and the ammunition runs low. Hold the houses as long as you can.',
    waves: [
      { w: 'clear', tod: 'dusk', note: '19 June: tanks behind you on the Damascus road.', mods: { tanks: 2 } },
      { w: 'clear', night: true, note: 'Night: cut off in the houses.' },
      { w: 'clear', tod: 'dawn', note: '20 June: the ammunition is nearly gone. Hold on.', mods: { tanks: 3 } },
    ],
  },

  // ---- Russia
  {
    id: 'brest', nest: 'deep', camp: 'russia', map: 'town', title: 'Brest Fortress', place: '22–29 June 1941', level: 1,
    kit: 'soviet', barrage: true, artyRation: true, mods: { jeeps: 0, dogPacks: 0, planeGap: 30 },
    brief: 'At dawn on the first day the guns open up on the old fortress on the frontier river. The garrison is caught in its barracks and cut off within hours, and fights on in the casemates and ruins long after the front has moved east.',
    waves: [
      { w: 'clear', tod: 'dawn', note: '22 June, before dawn: the barrage, then assault troops across the river.' },
      { w: 'clear', note: 'Midday: cut off. They come in through the gates.' },
      { w: 'clear', night: true, note: 'Night: no water, no relief. Hold the casemates.' },
      { w: 'clear', tod: 'dawn', note: '29 June: bombers drop the heaviest bombs they have on the fortress. Hold.', mods: { planeGap: 12 } },
    ],
  },
  {
    id: 'pulkovo', nest: 'deep', camp: 'russia', map: 'hill', title: 'Pulkovo Heights', place: 'Leningrad · September 1941', level: 3,
    kit: 'soviet', naval: true, mods: { jeeps: 0, dogPacks: 0, planeGap: 25 },
    brief: 'The last high ground before Leningrad: from the Pulkovo Heights you can see the city. Militia, sailors and the remnants of shattered divisions dig in on the slopes, and the guns of the fleet fire from the harbour. If the heights fall, the city is under the enemy\'s guns.',
    waves: [
      { w: 'clear', note: '12 September: tanks come up toward the observatory.', mods: { tanks: 3 } },
      { w: 'rain', note: '15 September: rain and shellfire. They come again.', mods: { mortars: 3 } },
      { w: 'clear', tod: 'dusk', note: '18 September: sailors from the fleet come up into the line.' },
      { w: 'fog', tod: 'dawn', note: 'Late September: the attacks die away. The siege begins.' },
    ],
  },
  {
    id: 'volokolamsk', camp: 'russia', map: 'forest', title: 'The Road to Moscow', place: 'Volokolamsk Highway · November 1941', level: 4,
    kit: 'soviet', winter: true, smocks: false, mods: { jeeps: 0, dogPacks: 0, planeGap: 30 },
    brief: 'Snow on the road to Moscow. Exhausted riflemen and fresh divisions from the east stand across the highway west of the capital, with anti-tank rifles, bottles of petrol and very little else, against the last push of the panzers.',
    waves: [
      { w: 'snow', note: '16 November: the last offensive on Moscow begins. Tanks on the highway.', mods: { tanks: 3 } },
      { w: 'blizzard', note: 'Late November: the cold is coming down. They come again.' },
      { w: 'snow', night: true, note: 'The thermometer falls through minus twenty.' },
      { w: 'clear', tod: 'dawn', note: '5 December: they are spent. Hold one more day: behind you the counteroffensive is ready.', mods: { tanks: 2 } },
    ],
  },
  {
    id: 'kursk', nest: 'wall', camp: 'russia', map: 'fields', title: 'Kursk', place: 'Ponyri · 5–12 July 1943', level: 5,
    kit: 'soviet', rockets: true, mods: { jeeps: 0, dogPacks: 0, planeGap: 20 },
    brief: 'A year of preparation for one week. On the northern face of the Kursk salient the defence is dug in line behind line: minefields, anti-tank strongpoints, trenches. At Ponyri station the heaviest tanks the enemy has come straight at it.',
    waves: [
      { w: 'clear', tod: 'dawn', note: '5 July: your guns fire first, before dawn. Then the offensive opens.', mods: { tanks: 4 } },
      { w: 'clear', note: '7 July: Ponyri station. Heavy tanks and assault guns.', mods: { tanks: 5 } },
      { w: 'wind', tod: 'dusk', note: '9 July: the school, the water tower and the station change hands.', mods: { tanks: 4 } },
      { w: 'rain', note: '12 July: the offensive has stalled. Hold.' },
    ],
  },

  // ---- El Alamein
  {
    id: 'ruweisat', camp: 'alamein', map: 'desert', title: 'Ruweisat Ridge', place: '1–3 July 1942', level: 2,
    kit: 'desert', foe: 'afrika', mods: { jeeps: 0, dogPacks: 0, planeGap: 30 },
    brief: 'The retreat from Gazala ends here. The line is a string of defended boxes and a low, stony ridge in the middle of nowhere. The panzer army arrives tired and short of fuel, and attacks at once.',
    waves: [
      { w: 'clear', note: '1 July: they come at the Deir el Shein box.', mods: { tanks: 2 } },
      { w: 'sandstorm', note: '2 July: tanks in a sandstorm.', mods: { tanks: 3 } },
      { w: 'clear', tod: 'dusk', note: '3 July: one more attack along the ridge. Then they stop.' },
    ],
  },
  {
    id: 'alamhalfa', camp: 'alamein', map: 'desert', title: 'Alam el Halfa', place: '30 August – 2 September 1942', level: 3,
    kit: 'desert', foe: 'afrika', mods: { jeeps: 0, dogPacks: 0, planeGap: 25 },
    brief: 'Rommel\'s last try for the Nile. His panzers swing round the south of the line by moonlight and turn north toward the Alam el Halfa ridge, where the tanks are dug in hull-down and the guns are waiting.',
    waves: [
      { w: 'clear', night: true, note: '30 August, night: they are caught in the minefields in the south, slower than planned.' },
      { w: 'sandstorm', note: '31 August: tanks turn north toward the ridge.', mods: { tanks: 4 } },
      { w: 'clear', note: '1 September: bombers over their columns all day. Another attack.', mods: { tanks: 3 } },
      { w: 'clear', tod: 'dusk', note: '2 September: short of fuel, they start to pull back.' },
    ],
  },
  {
    id: 'snipe', camp: 'alamein', map: 'desert', title: 'Outpost Snipe', place: '26–27 October 1942', level: 4,
    kit: 'desert', foe: 'afrika', artyRation: true, mods: { jeeps: 0, dogPacks: 0, planeGap: Infinity },
    brief: 'A night march to a hollow in the sand behind the enemy front: a battalion of riflemen and nineteen six-pounder anti-tank guns. At dawn the panzers find them there, and all day, cut off and short of everything, they fight off attack after attack.',
    waves: [
      { w: 'clear', night: true, note: '26 October, night: dig in at Snipe.' },
      { w: 'clear', tod: 'dawn', note: '27 October, dawn: tanks everywhere.', mods: { tanks: 4 } },
      { w: 'clear', note: 'Afternoon: Italian tanks attack from the south, then the panzers again.', foe: 'italian', mods: { tanks: 4 } },
      { w: 'clear', tod: 'dusk', note: 'Evening: the biggest attack of the day. Hold until dark.', mods: { tanks: 5 } },
    ],
  },
  {
    id: 'aqqaqir', camp: 'alamein', map: 'desert', title: 'Tel el Aqqaqir', place: '2 November 1942', level: 5,
    kit: 'desert', foe: 'afrika', mods: { jeeps: 0, dogPacks: 0, planeGap: 30 },
    brief: 'Operation Supercharge. The infantry have punched a corridor through the last minefields, and at dawn the panzer army counterattacks with everything it has left. A great tank battle around the low hill of Tel el Aqqaqir decides it.',
    waves: [
      { w: 'clear', night: true, note: '2 November, 01:05: the barrage, then the infantry go in. Dig in on the objective.' },
      { w: 'clear', tod: 'dawn', note: 'Dawn: the counterattack. Tanks across the whole front.', mods: { tanks: 5 } },
      { w: 'sandstorm', note: 'Midday: dust and burning tanks everywhere. They come again.', mods: { tanks: 4 } },
      { w: 'clear', tod: 'dusk', note: 'Evening: they are spent. Hold until the breakout.' },
    ],
  },

  // ---- Sicily
  {
    id: 'pontegrande', heavyFlak: true, objective: 'bridge', camp: 'sicily', map: 'canal', title: 'Ponte Grande', place: '10 July 1943', level: 1,
    kit: 'airborne', foe: 'italian', artyRation: true, mods: { tanks: 0, jeeps: 0, dogPacks: 0, planeGap: Infinity },
    brief: 'Most of the gliders came down in the sea. A few dozen airborne soldiers reach the bridge outside Syracuse and take it. Now they have to hold it until the troops from the beaches arrive.',
    waves: [
      { w: 'clear', night: true, note: '10 July, small hours: the bridge is taken and the charges cut away.' },
      { w: 'clear', tod: 'dawn', note: 'Morning: infantry and guns come up from the south.', mods: { mortars: 2 } },
      { w: 'clear', note: 'Afternoon: down to a handful and nearly out of ammunition. Hold a little longer.' },
    ],
  },
  {
    id: 'gela', camp: 'sicily', map: 'bluffs', title: 'Gela', place: '10–11 July 1943', level: 2,
    kit: 'us', foe: 'italian', naval: true, mods: { jeeps: 0, dogPacks: 0, planeGap: 25 },
    brief: 'The beachhead at Gela is a day old when the tanks come down from the hills: Italian light tanks into the town, then a panzer division toward the beaches. The infantry stand in the dunes and the navy\'s guns fire over their heads.',
    waves: [
      { w: 'clear', note: '10 July: Italian tanks into Gela.', mods: { tanks: 2 } },
      { w: 'clear', tod: 'dawn', note: '11 July, morning: the counterattack in strength, tanks toward the beaches.', foe: 'german', mods: { tanks: 4 } },
      { w: 'clear', note: 'Midday: tanks within a few hundred yards of the shore. Hold.', foe: 'german', mods: { tanks: 3 } },
    ],
  },
  {
    id: 'biazzo', nest: 'hasty', camp: 'sicily', map: 'hill', title: 'Biazzo Ridge', place: '11 July 1943', level: 3,
    kit: 'us', mods: { jeeps: 0, dogPacks: 0, planeGap: Infinity },
    brief: 'A few hundred paratroopers, scattered by the wind and gathered up by their colonel on the way to the coast, meet a battlegroup with Tiger tanks on a low ridge among the olive trees. They have bazookas, a few pack howitzers and orders to hold.',
    waves: [
      { w: 'clear', tod: 'dawn', note: '11 July, morning: Tigers among the olive trees.', mods: { tanks: 3 } },
      { w: 'clear', note: 'Afternoon: everyone who can fight is sent up the ridge.', mods: { tanks: 3 } },
      { w: 'clear', tod: 'dusk', note: 'Evening: Sherman tanks come up from the beach. One more push and the ridge is held.' },
    ],
  },
  {
    id: 'primosole', heavyFlak: true, objective: 'bridge', camp: 'sicily', map: 'canal', title: 'Primosole Bridge', place: '13–16 July 1943', level: 4,
    kit: 'airborne', mods: { jeeps: 0, dogPacks: 0, planeGap: Infinity },
    brief: 'A steel girder bridge over the Simeto, the gateway to the plain of Catania. British paratroopers take it in the night; German paratroopers, dropped nearby only hours before, come at them at dawn.',
    waves: [
      { w: 'clear', night: true, note: '14 July, small hours: the bridge is taken and the demolition charges removed.' },
      { w: 'clear', tod: 'dawn', note: 'Dawn: paratroopers from the south.', mods: { mortars: 2 } },
      { w: 'clear', note: 'Afternoon: guns firing over open sights at the bridge.', mods: { tanks: 1 } },
      { w: 'clear', tod: 'dusk', note: 'Evening: forced back to the north bank. Hold until the tanks come up.' },
    ],
  },

  // ---- Italy
  {
    id: 'salerno', camp: 'italy', map: 'bluffs', title: 'Salerno', place: '13–14 September 1943', level: 2,
    kit: 'us', naval: true, mods: { jeeps: 0, dogPacks: 0, planeGap: 30 },
    brief: 'Four days after the landings the beachhead is still shallow, and panzer battlegroups attack down the corridor between the Sele and Calore rivers toward the sea. Cooks, clerks and gunners join the line, and the warships come in close.',
    waves: [
      { w: 'clear', tod: 'dusk', note: '13 September, afternoon: tanks down the corridor between the rivers.', mods: { tanks: 3 } },
      { w: 'clear', night: true, note: 'Night: paratroopers are dropped into the beachhead behind you.' },
      { w: 'clear', tod: 'dawn', note: '14 September: the cruisers and destroyers fire all day. They come again.', mods: { tanks: 3 } },
    ],
  },
  {
    id: 'castellone', camp: 'italy', map: 'cassino', title: 'Monte Castellone', place: 'Cassino · 12 February 1944', level: 3,
    kit: 'us', mods: { jeeps: 0, dogPacks: 0, planeGap: Infinity, tanks: 0 },
    brief: 'Above Cassino, American infantry have fought their way onto the ridges toward the monastery and are worn out. On Monte Castellone they dig in among the rocks, and before dawn on the 12th the counterattack comes up the slopes.',
    waves: [
      { w: 'clear', night: true, note: '12 February, 04:00: mountain troops and infantry come up the slopes in the dark.' },
      { w: 'snow', tod: 'dawn', note: 'Dawn: sleet and snow on the mountain. They come again.', mods: { mortars: 3 } },
      { w: 'clear', note: 'The counterattack breaks on the ridge. Hold until relieved.' },
    ],
  },
  {
    id: 'anzio', camp: 'italy', map: 'fields', title: 'Anzio: The Flyover', place: '16–19 February 1944', level: 4,
    kit: 'us', naval: true, mods: { jeeps: 0, dogPacks: 0, planeGap: 25 },
    brief: 'The landing at Anzio was meant to open the road to Rome. Instead the beachhead is sealed in, and in February the counteroffensive comes straight down the road from Albano toward the sea. The last line is the embankment of an unfinished overpass: the Flyover.',
    waves: [
      { w: 'clear', tod: 'dawn', note: '16 February: the counteroffensive. Infantry and tanks down the Albano road.', mods: { tanks: 3 } },
      { w: 'rain', note: '17 February: they break through toward the Flyover.', mods: { tanks: 3 } },
      { w: 'clear', night: true, note: 'Night: every gun in the beachhead fires on the road.' },
      { w: 'fog', tod: 'dawn', note: '19 February: the counterattack stops them at the Flyover. Hold.' },
    ],
  },
  {
    id: 'castlehill', camp: 'italy', map: 'cassino', title: 'Castle Hill', place: 'Cassino · 15–19 March 1944', level: 5,
    kit: 'indian', mods: { jeeps: 0, dogPacks: 0, planeGap: Infinity, tanks: 0 },
    brief: 'Below the monastery, a ruined castle on a rock above Cassino town. Indian and British troops hold it while the fighting goes on in the rubble below, and German paratroopers come down the monastery slopes again and again.',
    waves: [
      { w: 'clear', note: '15 March: the town is bombed flat. Take over the castle.' },
      { w: 'rain', night: true, note: 'Night: rain floods the craters. Paratroopers in the rubble.' },
      { w: 'clear', tod: 'dawn', note: '19 March, dawn: they storm the castle walls.', mods: { rush: 0.6 } },
      { w: 'clear', tod: 'dusk', note: 'Evening: the attack has failed. Hold on.' },
    ],
  },

  // ---- Pacific
  {
    id: 'tenaru', camp: 'pacific', map: 'island', title: 'Alligator Creek', place: 'Guadalcanal · 21 August 1942', level: 1,
    kit: 'us', foe: 'japanese', banzai: true, mods: { tanks: 0, jeeps: 0, dogPacks: 0, mortars: 1, planeGap: Infinity },
    brief: 'Marines hold the east side of the airfield perimeter along a tidal creek. In the small hours a column of veteran infantry tries to rush across the sandbar at its mouth. They will not fall back: every attack comes on until the last man.',
    waves: [
      { w: 'clear', night: true, note: '21 August, 0130: shouting in the dark across the creek, then the rush over the sandbar.' },
      { w: 'clear', night: true, note: '0300: a second attack, wading the surf round the mouth of the creek.' },
      { w: 'clear', tod: 'dawn', note: 'Dawn: what is left of them is pinned in the coconut grove across the creek.' },
    ],
  },
  {
    id: 'bloodyridge', camp: 'pacific', map: 'island', title: 'Edson\'s Ridge', place: 'Guadalcanal · 12–14 September 1942', level: 2,
    kit: 'us', foe: 'japanese', banzai: true, mods: { tanks: 0, jeeps: 0, dogPacks: 0, planeGap: 30 },
    brief: 'A grassy ridge south of the airfield, the last ground between the jungle and Henderson Field. Raiders and paratroopers dig in along its spine. By day bombers come over; at night the attacks come up the slopes.',
    waves: [
      { w: 'clear', tod: 'dusk', note: '12 September: bombers over the ridge in the afternoon, and an attack at nightfall.' },
      { w: 'rain', night: true, note: '13 September, night: wave after wave up the slopes. The line bends back to the last knoll.' },
      { w: 'clear', night: true, note: 'Before dawn: the final rush toward the airfield. Hold the knoll.' },
    ],
  },
  {
    id: 'henderson', camp: 'pacific', map: 'island', title: 'Henderson Field', place: 'Guadalcanal · 24–26 October 1942', level: 3,
    kit: 'us', foe: 'japanese', banzai: true, mods: { jeeps: 0, dogPacks: 0, tanks: 0, planeGap: 26, kamikaze: 0 },
    brief: 'The heaviest attack yet comes out of the jungle south of the airfield in the rain. Soldiers and marines hold a line of wire and foxholes, and in the daytime the aircraft come back again and again.',
    waves: [
      { w: 'rain', night: true, note: '24 October: torrential rain, then the attack out of the jungle.' },
      { w: 'rain', night: true, note: '25 October, small hours: they come on again through the wire.' },
      { w: 'clear', note: '25 October, "Dugout Sunday": air raids all day over the field.', mods: { planeGap: 18 } },
      { w: 'clear', night: true, note: 'That night: the last attack. Hold until morning.' },
    ],
  },
  {
    id: 'okinawa', heavyFlak: true, camp: 'pacific', map: 'battleship', title: 'Off Okinawa', place: 'Okinawa · April 1945', level: 4,
    kit: 'us', foe: 'japanese', mods: { men: 0, menCap: 0, tanks: 0, jeeps: 0, mortars: 0, snipers: 0, mgnests: 0, dogPacks: 0, planeGap: Infinity },
    brief: 'A battleship off the invasion beaches. The gunners on her anti-aircraft mounts face the mass air attacks: fighter-bombers, and pilots who mean to fly their aircraft into the ship. Shoot them down before they reach her.',
    waves: [
      { w: 'clear', note: '6 April, afternoon: the first mass attack. General quarters.', mods: { raid: 6, raidGap: 9, kamikaze: 0.4 } },
      { w: 'wind', note: '12 April: they come in from every quarter.', mods: { raid: 9, raidGap: 7, kamikaze: 0.6 } },
      { w: 'clear', tod: 'dusk', note: '16 April, evening: the biggest attack. Keep firing.', mods: { raid: 13, raidGap: 5.5, kamikaze: 0.75 } },
    ],
  },
];

/** Missions of one campaign, with their index in MISSIONS. */
export const missionsOf = (camp) => MISSIONS.map((m, idx) => ({ m, idx })).filter((x) => (x.m.camp || 'main') === camp);

const KEY = 'mg_campaign';

/**
 * Campaign progress: { v: 2, won: Set of mission ids, best: { id: score } }. A mission is open
 * when it's the first of its campaign or the one before it has been won, so missions can be
 * added or reordered without shifting anyone's unlocks. (Version 1 stored a count of open
 * missions per campaign, by position; it's converted once on load.)
 */
export function loadProgress() {
  const p = getJSON(KEY);
  const best = p && typeof p.best === 'object' && p.best ? p.best : {};
  if (p && p.v === 2 && Array.isArray(p.won)) return { v: 2, won: new Set(p.won.filter((id) => typeof id === 'string')), best };
  const won = new Set();
  if (p && typeof p.unlocked === 'number') {
    // Version 1: the first `unlocked - 1` missions of a campaign had been won.
    const mark = (camp, n) => missionsOf(camp).slice(0, Math.max(0, n - 1)).forEach(({ m }) => won.add(m.id));
    mark('main', p.unlocked);
    for (const [camp, n] of Object.entries(p.camps || {})) if (typeof n === 'number') mark(camp, n);
  }
  // A best score is only ever set by winning.
  for (const id of Object.keys(best)) if (MISSIONS.some((m) => m.id === id)) won.add(id);
  const out = { v: 2, won, best };
  if (p) saveProgress(out);
  return out;
}
function saveProgress(p) { setJSON(KEY, { v: 2, won: [...p.won], best: p.best }); }

/** Whether mission `idx` can be played. */
export function isOpen(p, idx) {
  const m = MISSIONS[idx], list = missionsOf(m.camp || 'main');
  const pos = list.findIndex((x) => x.idx === idx);
  return pos <= 0 || p.won.has(m.id) || p.won.has(list[pos - 1].m.id);
}

/** The mission after `idx` in the same campaign, or -1 at its end. */
export function nextMission(idx) {
  const list = missionsOf(MISSIONS[idx].camp || 'main');
  const i = list.findIndex((x) => x.idx === idx);
  return i >= 0 && i + 1 < list.length ? list[i + 1].idx : -1;
}

/** Record a won mission (which opens the next in its campaign). Returns the updated progress. */
export function completeMission(idx, score) {
  const p = loadProgress(), m = MISSIONS[idx];
  p.won.add(m.id);
  p.best[m.id] = Math.max(p.best[m.id] || 0, score);
  saveProgress(p);
  return p;
}
