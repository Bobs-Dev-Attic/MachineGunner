# Machine Gunner: Hold the Line

A low-poly, first-person WWII defense shooter for Android. You man one of three belt-fed
machine-gun nests and hold the line against waves of infantry, scout cars, tanks and aircraft. Killed soldiers become
physics ragdolls that tumble, slide into craters and get thrown by explosions.

Built with **Three.js** (rendering), **cannon-es** (ragdoll physics) and **Vite**, packaged
for Android with **Capacitor**. No image files: the models are built from code. The sounds
are almost all recordings made for the game (in `public/sfx/`), played and mixed with WebAudio;
a few are synthesized.

## Gameplay
- **Drag** anywhere to aim. Dragging the FIRE button aims while you shoot.
- **Hold FIRE** to shoot (14 rounds/s). The longer you hold it, the harder the gun is to
  control: the muzzle climbs, the aim wanders, spread grows and steering gets sluggish.
  Short bursts are more accurate.
- **Barrel heat**: sustained fire heats the barrel. It glows, starts smoking (and keeps
  smoking as it cools), and locks up if it overheats. Even after a short burst thin wisps
  of smoke curl from the muzzle and jacket for a few seconds. The more a gun has fired the
  more heat soaks into it: a soaked barrel heats up faster with every shot and cools more
  slowly, and takes a couple of minutes' rest to recover (the label shows WARM, then SOAKED).
  Each of the three guns heats and cools on its own: the card for each nest at the top of
  the screen has a small heat bar for its gun, blinking red when it has overheated. The
  weather matters: barrels cool off faster in rain and faster still in snow, while in the
  desert they heat up faster and cool more slowly.
- **Sound**: almost everything you hear is a recording made for the game, placed where it
  happens, delayed and muffled with distance, and pitched a little differently each time.
  - **Guns**: your gun round by round, with the report rolling away when you stop (the other
    nests fire the same gun); the enemy's machine guns, SMGs and fighters' guns (four others);
    rifles and snipers; tank guns, our battery and the enemy's guns; anti-aircraft guns while
    enemy aircraft are overhead, and flak bursting over the enemy side.
  - **Explosions** sound their size: small (grenades, small charges), medium (shells, satchels,
    bombs, most vehicles) and large (heavy shells, fuel-laden wrecks, a glider crashing);
    mortar launches, falling whistles, mortar rounds landing close, shell fragments whining past,
    star shells bursting overhead.
  - **Bullets**: rounds whizzing past, impacts on the ground, brick and stone, water and your
    sandbags, ricochets, brass dropping from your gun, the belt change, the barrel hissing until
    it cools after it overheats, your flare popping.
  - **The field**: the battle rumbling on along the rest of the front (louder while an attack is
    on, with flare-ups, distant rifle shots and firefights off to either side), aircraft and
    tank engines, scout cars, flamethrowers and fires, trees falling and branches snapping, spades
    digging in, and guard dogs barking, growling, snarling and yelping.
  - **Men**: attackers' footfalls closing in, grunting as they vault and dive, crawling and
    wading; their cries and yours (see **Voices**); and the shouts: "Reloading!", "Incoming!",
    "I'm hit!" (or "I've been shot!", "I've been wounded, medic!", "I'm wounded, medic!", "I'm hit, help!", "Help!", "Ahh, I'm hit!", "Medic! I need a medic!", "I need a medic!"; badly hurt, "I don't want to die!" or "I'm dying, help!"), "Low ammo!" (a nest's last belt), "Get more ammo!" (out of belts), "Barrel overheating!" or "Hot barrel!" (your loader, as your barrel nears overheating, or a nest whose gun has), "Reload!" (your loader, 25 rounds left), "Short controlled bursts!" (your loader, when you hold the trigger down and the barrel climbs), "Watch the line!" (between waves, before the next one), "Here they come!" (the first of a wave in sight), the spotter at your nest calling the range every hundred yards as they close, from 1,000 down to 50 (where the radio has a call for the range too, it's a toss-up which you hear; on the French missions, or with the device set to French, the spotter is French and calls it in metres), "Hold the line!" (a wave going in), "Get 'em!" (the enemy rushing a nest), "They're close!", "Push them back!" (the attack breaking), "We're getting killed out here!" (our men falling fast), "Fall back!" or "Retreat!" (a nest overrun, or the position lost), your loader's prompts "Call in artillery!" (a big attack and the battery ready) and "Call in an airstrike!" (a tank up and fighters to hand), "Fire!", "Fire at will!", "Enemy armor!" and "Enemy tank!", and the
    attackers' in their own languages: German "Angriff!", "Angreifen!" and "Rückzug!", Japanese
    "Kougekida!", "Banzai!" and "Tettai!", Italian "Attacca!", "Avanti!" and "Ritirata!", Vichy
    French "Attaque!", "Charge!" and "Retraite!", from wherever they are on the line.
  - **Weather**: rain, wind, thunder and streams, each a seamless loop (thunder a roll after
    each lightning flash).
  - **The radio**: spoken exchanges with the static and key clicks in them (see **Field radio**).
  - **Still synthesized**: the crack of a round passing close overhead, a man landing after a
    vault and a glider touching down, a glider crashing through trees, the ship's alarm, the
    ringing in your ears after a close blast, and the hit-marker tick. Every recorded sound has
    a synthesized fallback in case its file doesn't load.

  Which recording plays when is listed in the cue sheets `public/sfx/cues_effects.csv` / `.json`
  and `cues_radio.csv` / `.json`; where each came from, in `public/sfx/CREDITS.txt`. All the
  recordings, sounds and voices, were made for the game.
- **250-round belts** feed visibly from the ammo box; RELOAD swaps in a fresh belt (3.2 s,
  or 1.9 s while the nest's crewman is alive to load for you). The feed cover on top of the
  gun pops up while the new belt is laid in and slams shut before it fires again.
- **Wide traverse**: every gun swings about 100° either side of straight ahead, so a nest
  can fire across the front of its neighbours. AI gunners turn on attackers closing on
  another nest, and hold fire when one of our own nests is in the line of fire.
- **SIGHTS** zooms in for long-range shots, and your rounds group about a third tighter through them. Past about 100 m a hit does less, and an unhurt man is usually wounded rather than killed outright. **ARTY** calls an 8-shell barrage onto the
  spot your gun is aimed at (never closer than about 20 m in front of our line); one charge
  per wave cleared.
- **AIR** (or C) calls in a pair of our fighters. They come in low from behind our line,
  dive over the trenches and strafe a strip about 80 m long, running out along the line
  your gun is aiming. Two streams of rounds walk across the ground, cutting down the men in
  their path and pinning the rest; scout cars get shot up, but rounds only spark off tanks. The
  strafe always starts well out in front of our trenches. You earn one strike every second
  wave won, and the squadron sends another pair a set time after (1 to 3 minutes, set on the
  Options page; 2 minutes by default; the AIR button counts down). You can hold up to 3.
  Arcade starts with 2 and adds one every 45 s.
- **Enemies** run, vault the wire, hop shell holes, trip, kneel or stand to shoot, dive
  flat under fire, crawl (a low crawl: a knee drawn up along the ground, the other elbow
  reaching out, then a pull and a push, side to side, at the pace he's moving), and fire from prone. A leg hit can drop a soldier, who then
  keeps crawling forward.
  - Riflemen: accurate at range. SMG gunners: fire bursts, deadly only up close.
  - **Flamethrowers** (from wave 2): close to about 15 m and hose the nest, setting the
    sandbags alight. They carry about ten seconds of fuel; once it's gone they head back.
    Hit one anywhere while his tanks still hold fuel and they go up like a bomb (the fuller,
    the bigger), killing the men round him. He lives through it for a few seconds, a
    running torch: screaming, flailing, veering blindly across the field and setting
    anyone he blunders into alight, until he falls, still burning. Any hit puts him down.
  - **Grenadiers** throw grenades; shoot the satchel to set it off. **Officers** take more hits.
- **Wounds depend on where you hit them.**
  - Leg: he goes down. Tough soldiers get straight back up and limp on, slower; a second leg
    hit, both legs, or a faint heart leaves him crawling for good.
  - Arm: the impact spins him round and drops him on his back. He writhes, then tries to get
    up (he might fail and end up crawling). A hurt arm dangles and ruins his aim; a hit to the
    trigger arm or both arms can make him drop his weapon. Unarmed, the brave charge with their
    fists, the rest tend to run.
  - Body: knocked back a step. Every wound bleeds; untreated, men can bleed out.
- **Personalities**: every attacker rolls an archetype plus random variation in aggression,
  courage, agility, speed, height, bulk, toughness, accuracy and voice:
  recruits (timid, poor shots, break and run), regulars, veterans (steady, accurate),
  runners (small, fast, agile), scouts (slight, quick, crater hoppers), marksmen (careful,
  deadly shots), brutes (tall, broad, slow, hard to stop) and berserkers (charge screaming,
  never take cover). Fear builds when they're hit, see comrades fall or are near
  explosions; officers nearby steady them. Routed men run back off the field.
- **No two men alike**: height runs from about 0.8 to 1.3 of normal and bulk (shoulders,
  chest, limbs) from wiry to barrel-chested, both visible on the model. Tall, light men are
  quick; heavy men are slower but take more hits. Each man also has his own stride rate and
  forward lean, and one of five ways of crossing the ground:
  - *straight*: head down, straight at the nest, no fancy footwork;
  - *weave*: quick, wide zig-zags that are hard to track;
  - *bound*: sprints a few seconds, drops to kneel or go prone and fires, then sprints again;
  - *creep*: bent double, slower, a small low target;
  - *hopper*: dashes from shell hole to shell hole and ducks into each for a moment.
- **Cover**: attackers dash from one piece of cover to the next: a tree, a fallen log, a shell
  hole, the wall of a house, a wrecked or burning vehicle, or behind a tank or scout car as it
  advances. They crouch or kneel on the far side from the guns and fire round it, or throw
  themselves down behind it. Hoppers, creepers and bounders use it most, head-down chargers
  hardly at all, and under heavy fire anyone near cover runs and dives for it. Trunks,
  walls and hulks stop bullets, yours and the crews'. Lying flat, down in a hole or behind
  something solid they also survive blasts much closer than a man standing in the open.
- **They rush when a gun goes quiet**: while you change belts, the barrel is overheated or
  you are running to another nest, the men facing that gun get up off the ground and out
  of cover and run at it (and the crawlers crawl faster). The same goes for a crew's gun
  when it reloads or runs dry. When it opens up again they go to ground.
- **Our crews are individuals too**: each gunner has his own height and build (the
  replacement who ran up is the man you see at the gun) and one trait, shown on the nest's
  card: *steady* (keeps his head under fire), *eagle-eyed* (sees further, tighter groups),
  *quick hands* (belt changes in half the time), *tough* (more hit points), *trigger-happy*
  (long bursts, runs the barrel hot) or *fast traverse* (swings onto new targets quickly).
- **Faces and uniforms**: every attacker has his own face (skin tone, eyes, brows, nose,
  mouth, ears; some have moustaches, beards, scars or glasses) and his own kit: tunic and
  trouser shades, helmet bare, cloth-covered, netted or with foliage, field caps and
  officers' peaked caps, webbing and pouches, greatcoats, scarves, rolled sleeves, packs,
  bedrolls, bread bags and gas-mask canisters. Our own gunners and replacements get the
  same treatment in olive drab: their own faces; helmets bare, netted or with hessian
  scrim, knitted caps and side caps; pale canvas webbing with big chest pouches, leather
  jerkins, greatcoats, scarves, rolled sleeves and respirator bags; corporals and sergeants
  wear chevrons on their sleeves. A replacement who reaches a gun is the same man you see
  manning it.
- **Voices**: recorded grunts and pain cries on hits, death cries, a choked-off sound on a
  headshot, screams when burning, groans from the wounded, grunts from men heaving at a stuck
  vehicle, panicked cries from men who break and run (and from ours when a shell lands close or
  flames reach a nest), and berserker battle cries. You grunt when hit, groan and breathe raggedly
  when badly hurt, and make a last sound when killed. Each soldier's voice pitch suits his size.
- **The battlefield** has burning tank wrecks, drifting smoke and haze carried by the
  wind, fires left in fresh craters, scorched ground, flashes on the horizon, and enemy
  smoke screens covering an assault.
- **When the battle is over** the distant battle along the rest of the front stops, and what's
  left on the field fades over a few seconds to a murmur. The home page and the other menus are
  silent.
- **Positional movement sounds**: nearby attackers' footfalls as they run or creep in, a
  recorded grunt and a rattle of gear when they vault or throw themselves down, a thud as they
  land, and the drag of a man crawling (a wounded crawler groans now and then), wading through
  streams a stride at a time.

- **Three nests**: left, centre and right. Tap a nest at the top of the screen to run to
  it (about a second, the gun can't fire meanwhile). Each gun keeps its own belt and barrel heat.
  The crewman of the nest you're in acts as your loader; the other two nests fight on their own.
  - Each gunner has a name, rank, **skill** (how quickly and steadily he lays the gun),
    **experience** (shown as stars: target priority, burst length, barrel discipline) and
    **nerve** (how much close danger he takes before he ducks and stops firing).
    Veterans fire short bursts and go for flamethrowers, grenadiers and men near the wire;
    recruits hold the trigger down, overheat their gun and pick targets almost at random.
    Crews gain experience from their kills.
  - Crews take hits from rifles, grenades, flames, shells and strafing, and can be killed.
    A silent nest is stormed: the first man in smashes the gun with his rifle butt and drops a
    grenade in the breech, then it is **overrun** and they push along the line toward the next
    nest. Between waves lost nests are retaken with a fresh gun.
  - **Fighting at the sandbags**: men who reach a manned nest, yours included, go in. Some lob
    a grenade into the pit (the man in it may throw it back out; at yours, your loader does
    about half the time). Some lunge with the bayonet or a trench knife, with a wind-up you
    can see coming. Some climb onto the parapet and fire straight down into it. No more than
    two at a nest at a time; the rest keep shooting from close by. Bayonets are fixed on about
    half the riflemen, and on nearly all in a banzai charge.
  - **Reinforcements**: about 12 s after a crew is killed (at once between waves) a
    replacement, usually a green recruit, runs up from the rear and takes over the gun. The
    nest's card reads "relief coming" meanwhile. Enemy riflemen and SMG gunners in range
    take shots at him, especially once the nest has gone quiet: a hit drops him for a moment
    and he limps on slower; a second usually kills him. Near misses and shells landing nearby
    make him hit the dirt; a close shell kills him. Then another is sent.
  - **Covering fire**: while a replacement is on his way, the other manned nests switch to the
    men shooting at him (and those in the ground ahead of him) and hose the area with long,
    sweeping bursts. Rounds cracking past pin men down; a pinned rifleman will not take a shot
    at the runner. The mini map shows covering fire as blue streaks. Your own bursts suppress
    too, so you can cover him yourself.
- **Medics** (white armband, unarmed, worth no points) run out for men who are down and
  can't get back on their own, dress the wound, then drag them back to their lines by the
  collar. Shoot either man and the stretcher party falls apart. Your crews leave them alone.
- **Scout cars** (from wave 2) race in with a driver, a gunner on a pintle MG and passengers who
  jump out when it stops. Kill the driver and it swerves and stalls. Riddle the engine and
  it explodes, flips and burns.
- **Tanks** (from wave 4) roll up to about 60 m and shell a nest. The first rounds land wide,
  then walk onto the nest, so move or kill it. Bullets glance off with sparks and ricochets;
  hit the **driver's visor** or aim at it and call artillery. A wrecked
  tank loses its turret and burns for the rest of the fight under a column of black smoke,
  its engine deck alight. **Wrecks block the way**: the vehicles behind steer round a burning
  hulk, and on a bridge, where there's no way round, they stop behind it and the column backs
  up (the observer calls it on the radio). Tanks pull back once their infantry is beaten.
  **Flame tanks** come only on night battles, from wave 3 (1 at first, up to 3; 4 in Arcade).
  Instead of a gun they carry a short flame projector with a pilot flame flickering at its
  nozzle. They close to about 35 m and hose the nest with long ropes of burning fuel that
  set the parapet alight and burn the men behind it; fuel splashed short burns on the
  ground. Kill one and its fuel goes up in a huge fireball that leaves the ground round it
  burning. At night tanks come from wave 3, more of them (up to 4) and sooner in the wave. They shell
  the nests from further out in the dark: you see only the flash of the gun and the glowing
  streak of the shell, and the radio warns that a tank is firing on us from the dark.
- **Kamikazes** (at sea, and on the Pacific island from wave 3): some enemy aircraft don't
  strafe or bomb. They come in high, roll over into a steep, weaving dive and fly straight into
  a nest, with a big bomb under the belly. Shoot one down before it gets there: a badly hit
  machine can't hold its aim and goes wide, into the ground or the sea.
- **The nests** are built for the place and the battle: an open horseshoe of sandbags, a full
  ring, a deep nest three bags high, a hasty scatter of bags, a gun dug into a pit, or a straight
  breastwork; stone sangars on rocky ground; a house, log dugout or bunker on some maps. Deep
  nests and pits let less through, hasty ones more.
- **Our side of the line**: foxholes and short sandbag walls dug in between and beside the
  nests, where our riflemen fight (much harder to hit there); two of our own mortar pits just
  behind the line, whose crews drop bombs on bunched-up attackers out in the open every so
  often; and a battery of three field guns dug in under camouflage nets on a flank behind us.
  When you call ARTY you see and hear those guns fire the barrage, gun by gun.
- **Rounds tear up the scenery.** Fire through the leafy top of a tree and leaves and twigs
  flutter down; keep at it and branches snap off and fall, and the crown is left thinner and
  more ragged. Rounds into stone, rubble and concrete throw sparks, chips and dust and often
  glance off with a whine, a streak of light skipping away; brick and plaster puff pale dust;
  steel wrecks, hedgehogs and girders spark hard and ricochet most; wood splinters.
- **The war overhead**, out of reach: flak bursting high up in dark puffs, a far-off dogfight
  of tiny fighters wheeling round each other with specks of tracer until one goes down
  smoking, and formations of bombers droning over toward the enemy's rear with flak around
  them (now and then one is hit and falls out of the formation).
  On some missions it's a **heavy night (or day) of flak**: Ham and Jam, Le Port and The Piper
  on 6 June, the Sicily drops at Ponte Grande and Primosole, Pointe du Hoc, Christmas at
  Bastogne and off Okinawa, and now and then an endless battle at night with a raid going
  over. Then the flak never lets up: clusters every few seconds, bigger and higher, each burst
  a red-gold flash through the cloud and a flicker on the sky, streams of light flak tracer
  climbing from the ground far off, and bomber streams coming over more often.
- **Gliders** (from wave 4, by day or night, some waves): big plywood-and-canvas gliders
  come in silently over the line, only the rush of air giving them away, and land on open
  ground behind the nests. They skid to a stop and a section of 9 men (11 later in the war)
  jumps out of the doors and attacks the nests from behind. The gliders take damage: rounds
  tear splinters out of them and can kill the men sitting inside; a wing tip can be shot away
  (the glider drops that wing, slews off and comes down hard); hits on the cockpit can kill the
  pilot and send it diving into the ground; shot to pieces it breaks up and falls with
  everyone aboard. A badly hit glider crash-lands, killing some of the men inside. A shell on a
  landed glider kills the men still in it. Wrecks stay on the field.
- **Paratroopers** (night battles, from wave 3, most waves): transports come over low in the
  dark, slowed right down, and drop sticks of 6–8 men each over our line (1 aircraft at
  first, up to 3; 4 in Arcade). You hear the engines first. Then the canopies open pale
  overhead and the men steer down onto open ground between and behind the nests. They land,
  roll and come at the nests from the flanks and rear, where the guns can only just swing.
  Shoot them in the air (a man hit under his canopy falls, and his empty chute sinks after
  him), swing the gun round, or switch nests. Our riflemen turn round to meet them, and the
  searchlights swing up to hold a canopy in their beam.
- **Aircraft** (from wave 3) dive on a nest and strafe it: impacts walk across the ground
  and through the nest, hitting the crew and tearing the sandbags. Most carry a stick of 2–4
  bombs that straddles the nest. A plane that survives banks round over our lines and makes
  a second pass from behind. The other nests fire back with tracers; hit planes trail smoke,
  then burn and wallow, and a badly damaged one dumps its bombs and flees. Shoot them down
  (the gun elevates high enough) and they crash. Engines are heard with a Doppler shift.
- **Enemy artillery** (from wave 2): every minute or so (more often later) an enemy battery
  shells our line. It picks a nest, most often yours: you hear its guns thump far off, the radio
  warns which nest is being shelled, and the first rounds land wide while they range in. Then
  the salvos walk onto the nest and the trench beside it, each shell announced by a rising
  shriek, and when they're falling all around you, the roar of the barrage. Get off that gun, or ride it out behind the sandbags. At night their gun flashes
  flicker on the horizon. The guns lift once their own infantry is close to our wire.
- **Rising difficulty**: every wave is a little harder than the last, and the wave's
  strength is announced as it starts (for example *Heavy assault: 61 men, 1 tank,
  2 mortars, 1 MG team*). Waves bring 30 men at first and grow to 90 by wave 8 (in Arcade,
  50 at first and up to 160, with up to 80 on the field at once), and they
  come on in groups of 10–15 from one part of the field, the groups following each other
  faster as the war goes on. The men get tougher and quicker and shoot straighter, there are more
  grenadiers and flamethrowers, and there are more scout cars, tanks (up to 3), mortars (up to
  4), sniper and MG teams, dog packs and air attacks. Enemy smoke screens come more
  often, and the pause between waves shortens from 10 s to 6 s. The tiers are probing
  attack, assault, heavy assault and all-out assault.
- **Keeping the action going**: once the whole wave is in, the next one doesn't wait for the
  last two or three stragglers: with fewer than 3 men still pressing the attack (and no tank
  still coming on), the wave is broken and the next comes up within a few seconds, the
  stragglers fighting on among it. On the last wave of a battle, one or two men pinned down out
  there and going nowhere for 15 s don't hold up the victory.
- **The attackers decide when to give up**: the attack's morale drops with its losses, its
  officers going down, its tanks burning and the shells and fighters coming down on it. When
  it breaks, the radio calls *They're falling back!* and each man weighs it up by his own
  courage: the timid run first, officers and the brave may hold on, berserkers never go. Those
  who go keep going back to their own lines. A man left on his own, badly hurt and pinned down
  may also decide to get out of it.
- **Weather** changes between waves: clear, rain (streaking rain, lightning and thunder,
  a rain hiss), fog (thick haze that hides the field past a few dozen metres) and snow
  (drifting flakes, a whitened field, wind). Bad weather cuts visibility, which makes
  everyone miss more and shortens how far your crews can pick out targets.
  The current conditions show next to the wave number.
- **Night battles** (from wave 3; every fourth wave, sometimes others): the field goes
  dark and only muzzle flashes, tracers and fires show where the enemy is. A night usually
  holds for a second wave, and night attacks bring a quarter more men (still at most 60).
  Fire a **FLARE** (3 per night wave) to light the ground for about 20 seconds.
  It goes up ahead of where you're aiming and drifts down swinging its shadows. Spent
  flares are brought up again one at a time (every 20 to 90 s, set on the Options page; 40 s
  by default, up to 3); the FLARE button counts down to the next.
  Our line keeps the dark at bay with flares of its own every 5–12 s: mostly Very-pistol
  stars that arc out over one section of the field, sometimes a parachute flare. Each
  catches, burns white, then dims, reddens and sputters out as it comes down, its sparks
  and smoke trailing, and the light on the ground fades with it.
- **Rifle squad**: 4 to 8 riflemen hold the line between and beside the nests (more as the
  waves go on; toggle in Options). Each has his own face and kit, picks a firing spot and
  lies prone, kneels or stands, firing one aimed round every few seconds. Now and then he
  shifts position, sprinting bent low or, when the fire is heavy, crawling. Near misses
  make them duck; enemy riflemen pick them off, especially just after they fire; shells
  kill them. Gaps are filled from the rear between waves. They show on the mini map as
  small blue squares.
- **Mortar teams** (from wave 3): a two-man crew runs out to a spot 70–85 m away,
  sets up a tube and lobs bombs at a nest. You hear the thump and a whistle before each
  one lands. Like the tanks, they range in: early rounds land wide and later ones creep
  closer, worse in poor visibility. Kill either man to slow the fire rate; kill both to
  silence the tube. Suppressing fire pins them down. Veteran crews go after deployed mortars
  first, but a dug-in crew at that range is hard to hit. Mortars pull out with the tanks
  once the assault is beaten.
- **Sniper teams** (from wave 2): a sniper and his spotter crawl into a hide 90–120 m out.
  Before each shot the sun flashes on his **scope glint** for a second or two: that is your
  warning, and the place to aim. His shots hurt (about a third of your health) and he can
  kill a crewman outright; every shot at the same gun is better laid. Rake his hide and he
  puts his head down; after a few shots, or under heavy fire, the pair crawl off to a new
  hide. Your crews only see him when he fires. Kill the sniper and the spotter takes the rifle.
  At night there is no glint, but he can barely see you either.
- **Enemy machine-gun nests** (from wave 4): a gunner, a loader and a rifleman run out to
  40–60 m and dig in, raising a sandbag parapet one bag at a time (shoot them while they
  dig). Then a fast-firing gun rakes a nest with long bursts and tracers. It ranges in, and the
  fire pins your crews down. The sandbags stop bullets, so go for the head and shoulders
  above them, or call artillery. Kill the gunner and the loader takes the gun over. The gun
  stops to change its hot barrel and reload belts, and longer if the crew is short-handed.

- **Campaign**: eleven missions on different maps, unlocked in turn. Each sets the weather
  and time of day of every wave and how strong the enemy starts:
  Hedgerow Fields (farmland), Desert Ridge (sand dunes, palms, adobe; the line on a stony ridge with stone sangars, a wadi winding up to the left flank), Frozen Forest
  (snowy pines; the line on the edge of the woods, the centre gun in a log dugout), Ruined Town (rubble and broken houses; the left gun fires from inside a gutted corner house) and Hill 112 (shell-torn slopes: the line holds the summit, with the guns at different heights and a draw in front that only the right gun can see into). Then six missions with an
  objective to hold: The Bridge (the canal bridge), The Mountain Pass (cliffs either side and
  the road behind you), The Airstrip (fighters and fuel behind the line), The Gun Line (our own
  battery), The Railhead (the engine, an ammunition train and the points) and The Supply Dump.
- **Objectives**: in those missions, and in some historical battles (the Pegasus and Sicily
  bridges, St. Vith's railhead, Habbaniya's airfield, the road at Thala), some of the attackers
  are engineers with demolition charges (watch for the satchel on the chest: a round into it
  sets it off). They make for the objective, through the gaps between the nests if it's behind
  you, kneel and set a charge with a burning fuse; shoot the charge to cut the fuse. Each charge
  that goes off wrecks part of the objective (on the minimap, a green square becomes a red
  cross); lose all of it and the mission is lost. Blown guns of our own battery stop firing. In
  a pass there's nothing to blow: lose it if six men get through behind you and away.
- **Battle intro**: picking a battlefield starts a short letterboxed film. The camera flies in
  high over the field, sweeps down along the enemy's side and round behind our line, and settles
  behind your gun as the battle begins. A historical mission tells you in a few lines what
  happened there and why it mattered, then gives your orders. Tap or press a key to skip it.
  Trying again or restarting skips it, and Options can turn it off.
- **Historical** campaigns: the HISTORICAL button on the home page lists twelve battles,
  each a campaign of missions unlocked in turn, with dated orders for every wave and an
  epilogue. Your side's kit, helmets and names follow the army that fought there (American,
  British, desert khaki, Australian slouch hats, Indian pagris, Free French Adrian helmets,
  British airborne, Red Army), and so does the enemy's (German, Afrika Korps tan, Italian
  M33 helmets, Vichy French, Iraqi, Japanese).
- **France 1940-44**: Stonne, Calais, Dunkirk (with naval gunfire) and Hill 317 at Mortain
  (supplies by parachute).
- **North Africa**: Tobruk, Bir Hakeim (Italians first, then the Afrika Korps), Thala and
  El Guettar.
- **Middle East 1941**: Habbaniya and Fallujah against the Iraqi army, Merdjayoun and Mezze
  against the Vichy French.
- **Russia**: Brest Fortress, the Pulkovo Heights (Baltic Fleet guns), Volokolamsk in the snow
  and Kursk (Katyusha rockets).
- **El Alamein**: Ruweisat Ridge, Alam Halfa, Outpost Snipe and Tel el Aqqaqir.
- **Sicily**: Ponte Grande, Gela (naval gunfire), Biazzo Ridge and Primosole Bridge.
- **Italy**: Salerno, Monte Castellone, Anzio and Castle Hill, the last two on the new
  **Monte Cassino** map: a town under a mountain with the abbey on its summit. The attack comes down walled terraces; the guns sit in stone sangars at very different heights, the right one in the mouth of a ravine.
- **Stalingrad**: a historical campaign of five missions on the Volga, September-November
  1942: Mamayev Kurgan, The Grain Elevator, Pavlov's House, The Tractor Factory and Uranus.
  Your side wears Red Army kit (khaki tunics, SSh-40 helmets, side caps; quilted jackets and
  ushankas in November) and has Russian names. It has its own map, **Stalingrad**: gutted
  blocks of flats and rubble, the grain elevator and factory chimneys on the skyline, and the
  Volga behind the line. Katyusha rocket salvos from across the river hit the thickest
  groups of attackers; supplies come over the river at night.
- **Pegasus Bridge**: a historical campaign of four missions, Normandy, 6-12 June 1944: Ham
  and Jam, Le Port, The Piper and The Orne Ridge. Your side wears British airborne kit
  (camouflage smocks, rimless para helmets, maroon berets). It has its own map, **Caen
  Canal**: a deep canal across the front, crossed by one lifting bridge, with Horsa gliders
  on our bank and a cafe at the far end of the bridge. Most attackers rush the bridge; the
  rest wade the canal slowly.
- **Omaha Beach**: a historical campaign of four missions, Normandy, 6-8 June 1944: Easy
  Red: The Crest, Colleville, The Hedgerows (Formigny) and Pointe du Hoc. It has its own map,
  **Omaha Bluffs**: the line is on the uneven crest, the left gun in a captured concrete bunker, and behind it the bluff drops to a beach of
  obstacles and burning landing craft, with the fleet and its barrage balloons offshore. In
  most missions destroyers fire salvos on enemy tanks and men out in the field. On Pointe du
  Hoc artillery is rationed until a landing craft brings in supplies.
- **Pacific**: Guadalcanal 1942 and Okinawa 1945. Alligator Creek, Edson's Ridge and
  Henderson Field on the **Pacific Island** map: palms and jungle out in front and on the flanks, the line on
  the knolls of a ridge above the beach (the right gun in a coconut-log bunker) and the fleet offshore. The attackers wear Japanese tropical kit and
  their banzai attacks never fall back; they come on until the last man, mostly at night. Then
  Off Okinawa on the **Battleship** map: the three guns are anti-aircraft mounts on the deck of a
  battleship, with a turret forward and the bridge tower aft, escorts all round and open sea.
  Every wave is an air raid (a ship's alarm sounds at its start): aircraft one after another,
  more of them kamikazes each time, and the wave is over when the last is down or gone.
- **Battle of the Bulge**: a historical campaign of six missions in the Ardennes,
  16-26 December 1944, unlocked in turn: The Losheim Gap, Lanzerath Ridge, The Twin
  Villages (Krinkelt-Rocherath), St. Vith, Bastogne: The Perimeter and Christmas Day.
  Every map is under snow and the attackers wear white winter smocks. Dated orders open
  each wave. The first mission starts with an opening barrage along the line; at Bastogne
  artillery is rationed (no extra strike between waves) until supplies are dropped by
  parachute. The campaign ends with an epilogue on the relief of Bastogne.
  **Endless** mode uses the map (Omaha Bluffs, Caen Canal, Stalingrad, Monte Cassino, Pacific Island and Battleship included; on the Battleship every wave is an air raid), weather, time of day and fog set on
  the **Options** page.
- **Battlefield litter**: brass cases heaped behind our field guns and strewn where guns stood
  in earlier fighting, ammunition boxes, helmets, jerrycans and tins, stacks of tyres (some of
  them burning, with black smoke), and newspaper, letters, cartons and rags that lie still in a
  light wind, skitter along in a fresh one and are lifted by the gusts (not when it's wet).
- **Officers**: ours, on the radio, has the company for the battle and is named as it starts;
  the enemy's come up with the waves. Each is steady, green or nervous, and a bad one gives bad
  orders:
  - our green lieutenant orders a cease fire with the enemy coming on ("Those could be our own
    men!"): the other guns stop for a few seconds, until a sergeant tells him otherwise. He also
    "corrects" your fire missions now and then, so the shells land long;
  - our nervous captain orders a nest back to the second line (it goes quiet until its sergeant
    refuses), and may spend one of your fire missions on the tree line where there's nobody yet;
  - their green officer blows his whistle far too early and sends the men round him straight
    across the open, bunched, no cover: a gift for your gun;
  - their nervous officer halts the attack in the open at middle range, everyone flat (a target
    for the artillery), and with him out there his men give up sooner.
  The bad orders come no more than every minute or so; a steady officer gives none.
- **Field radio**: spoken exchanges, recorded, for the main calls (the enemy's range as it
  closes, armor, smoke, artillery by sector, asking where the artillery is while the battery
  reloads (you, when you call it too soon, and the other nests when they're pressed), danger close, breakthrough, retreat, a man hit,
  out of ammunition, reloading, gliders, the attack wiped out, and now and then in a quiet moment two other units talking on the net), played by the cue sheet
  `public/sfx/cues_radio.json` with the words shown on the set; the rest by text over static.
  The observation post also calls out enemy groups, tanks, mortars, machine
  guns, snipers and dogs by clock bearing and range from your gun; the other guns report
  when they change belts, run dry, are pinned down, have wounded or have the enemy at their
  wire. Each gun has three spare belts a wave; one that runs dry is silent until an
  ammunition runner gets through.
  Headquarters warns of each attack as it forms up, and of tanks and aircraft coming. It gives
  orders and news in the lulls, and orders the gap closed when a gun is lost. Pilots call mayday
  in the dogfights overhead, and other companies' traffic comes over the net. Every call comes
  through recorded static.
- **Trees** follow the campaign and season: oak, maple, poplar, birch, pine, fir, cypress,
  olive, umbrella pine, acacia and palm, each grown with its own limbs and crown. Broadleaf
  trees are bare in winter and turn in autumn; trees sway, shudder when hit and drop leaves.
- **Arcade** mode: the gun's limits taken off: endless ammo, no overheating (both can be
  switched on and off right on the Arcade screen), quick belt
  changes, a battery that starts with 5 strikes, adds one every 4 s and fires heavier
  barrages (16 shells), unlimited flares and health that regenerates. Pick a battlefield
  (map, weather, time of day) for endless waves, or fight any historical battle under arcade
  rules, all open from the start (wins there don't count toward campaign progress). Each
  rule can be switched off on the Options page. Arcade keeps its own best score for each
  difficulty level. **Difficulty** (on the Arcade screen):
  - *Recruit*: half the men, slower and worse shots, less armour, longer breaks.
  - *Regular*: Arcade as it comes.
  - *Veteran*: a quarter more men, tougher and better shots, an extra tank and scout car,
    shorter breaks.
  - *Hell*: half as many men again (up to 240 a wave), up to 100 on the field at once,
    two more tanks, more mortars, snipers and planes. Arcade
  waves are far bigger (50 men at first, up to 160) and the groups come on faster.
- **Overrun**: when you go down the camera leaves the gun. It pulls up and back over the nest
  and then wanders the battlefield in slow motion behind letterbox bars: over the shoulder
  of an attacker running at our guns, along the trench past the silent nests, round a
  burning wreck or house, and high over the whole field. It loops behind the overrun screen
  until you try again or go back to the menu.
- **Pause**: the II button at the top right, P or Esc, or a phone's back button pauses the
  battle; from there resume, restart or quit to the menu. Elsewhere back steps back a page
  (an options or battles page to the menu, the end-of-battle screen to the menu); on the home
  page it closes the app.
- **First launch**: a photosensitivity and violence warning, shown once (and a line in How to play).
- **Options** page: battle settings (map, weather, time of day, fog, attack dogs), the arcade
  toggles, aim sensitivity, invert, volume, and graphics (quality, clouds, sun glare, depth of field, motion blur, battery saver: 30 fps, lower resolution and no blur, and automatic detail: the picture steps down while a battle runs slow).
  Also: separate effects, voices and radio, and ambience volumes; vibration; a left-handed
  layout (FIRE and the buttons on the left); button size and see-through; and, under
  COMFORT, screen shake, reduce flashing (dimmer blasts, muzzle flashes and lightning),
  blood and wounds, colour-blind friendly colours (blue and orange for green and red),
  red stars on Soviet caps and helmets (off by default for Lithuanian, Latvian and Ukrainian
  language or region settings) and radio captions (off, small, normal, large or largest), and the battle intro (the fly-over and history before a battle). BACK (top left) stays on screen as it scrolls. The pause screen has volume and an OPTIONS
  button too; in a campaign mission RESTART and QUIT ask for a second tap.
- **Controls**: the buttons sit in an arc round FIRE in the bottom corner, below the horizon.
  FLARE keeps its place by day, greyed out.
- **First battle**: one-time hints (aiming and firing, barrel heat, reloading, artillery,
  switching nests, air support, flares), each with its button pulsing. Options → SHOW THE
  HINTS AGAIN brings them back.
- **Tablets**: on a tablet or foldable the game can be played upright as well as sideways
  (Android 16 ignores the landscape lock on large screens); the view widens to keep the field
  in sight. A phone held upright is asked to turn sideways.
- **Depth of field**: the near field stays sharp and the far distance (hills, tree lines,
  smoke, clouds) goes soft. Through the sights the focus moves out to where you aim. It can
  be switched off on the Options page and is off at Low quality.
- **Motion blur**: swing the gun round fast and the view smears along the turn; slow aiming
  stays sharp, and the gun in your hands never blurs. Switch it off on the Options page; it is
  off at Low quality.
- **Time of day**: day, dawn, dusk or night. A low dawn or dusk sun stands in front of you
  and its glare (bloom and lens ghosts) washes out the view when you aim toward it, worst
  through the sights. Night brings the moon and stars.
- **Sky**: a gradient sky, low-poly clouds after the cloud atlas (cumulus, stratocumulus and stratus, scud, cumulonimbus with anvils, cap clouds and rain curtains, altocumulus with trailing virga, lenticular, cirrus and cirrocumulus) mixed at random for the weather and drifting downwind on a steady wind, ground mist
  at dawn and in fog.
- **Water**: a brook winds across the fields, a frozen creek through the forest, a canal
  through the town, and rain fills shell holes. Men and dogs wade slowly; rounds and shells
  throw up water; you can hear the stream.
- **Rain on the ground**: drops splash around you and ring the streams and puddles. As the
  field soaks, puddles collect in the bottoms of shell holes (widening as the water rises)
  and in hollows near the line; they mirror the sky at a low angle, catch the sun, and dry up
  again after the rain. Sand drinks most of it; frozen ground holds none.
  Rounds and shells that land in a puddle throw up muddy water and set rings spreading
  instead of kicking up dirt.
- **Tracks on the ground**: soldiers leave boot prints (left, right), men crawling leave drag
  marks, dogs leave paw prints, and tanks and scout cars leave tread and tyre tracks. Deep blue-grey
  prints in snow that last for minutes, dark wet ruts in mud, soft prints in sand, faint ones
  on dry earth; they fade over time.
- **Blood on the ground**: a hit throws a spray of drops onto the ground beyond the man, the
  dead bleed out into pools that spread over several seconds, the wounded leave trails of drips
  as they go and smears where they crawl or are dragged off. Fresh blood is wet red and dries to
  brown; it stands out on snow, darkens in mud, washes away in water and puddles, and fades
  after a few minutes.
- **Burning buildings**: a shell bursting at a house may set it alight (incendiaries nearly always
  do), and on a night battle a house or two out on the field is already burning. The whole shell
  of the house goes up in flames, sparks and a column of smoke, lighting the ground and the walls
  round it at night, and after a couple of minutes it burns down to a glowing ruin.
- **Rockets and signal stars**: rockets climb 90-130 m on a long trail of smoke and sparks and
  arc over the field, burning nearly all the way down: ours at night among the Very lights, and
  the enemy's from beyond the field toward our wire. By day or night their signals go up too:
  green stars as an attack goes in, red as it's called off, and a red star from a nest that's
  overrun. A flare that passes through cloud or thick smoke (a smoke screen, the column over a
  fire) is lost from sight and its light spreads into a soft glow moving through the murk, until
  it comes out the other side.
- **Star shells**: every half minute or so at night the guns behind our line put a star shell
  over the field. It bursts high with a crack and a puff of smoke, and a big flare drifts down on its
  parachute for half a minute, lighting the whole field, washing out the stars and turning the
  clouds pale from below.
- **Searchlights**: at night two lamps on the flanks of our line sweep their beams across the
  field, shafts of light that stand out in fog, rain and snow. A man caught in a beam is held in
  it for a few seconds: every crew can see him, he is dazzled (his aim suffers) and he often throws
  himself flat. A shell bursting close enough knocks a lamp out for the rest of the battle.
- **Burning vehicles light the night**: a scout car on fire, a tank or scout car wreck in flames and the
  burning hulks on the map throw a wide, flickering orange glow over the ground round them, and a
  burnt-out wreck smoulders red for a minute or two. The three biggest and nearest fires are lit.
- **Flares over the battlefield**: a burning flare hangs in a soft halo of light that shows
  through fog and smoke, and the night haze turns pale under it. Parachute flares swing
  under a canopy, so the light rocks to and fro across the field. Men caught in the open
  when a flare bursts mostly throw themselves flat.
- **Blasts light up the night**: every explosion throws a hard flash of light over the ground,
  sandbags and men round it, then dies to a flickering red glow; at night it reaches far, and shells
  landing out in the dark glow on the clouds and horizon. Fires left behind keep lighting the ground.
- **Glowing tracers**: at night tracers burn as bright streaks with a glowing head, ours
  orange-red and the enemy's green, and the darkness and fog don't swallow them; some of
  ours ricochet off the ground and walls and go spinning up into the sky. Faint by day.
- **Muzzle flash at night**: each burst throws a flickering orange light over the sandbags
  and the ground in front of the gun, reaching further the darker it is; the other nests'
  guns light up their own pits as they fire (their lights at High quality only).
- **Heat shimmer**: a hot barrel sets the air above it wavering: the field seen through the
  rising air ripples, more as the barrel heats and fading as it cools (High quality only).
- **Barrel smoke**: after a long burst the hot barrel smokes: a column curls up off the
  jacket and the muzzle and drifts away downwind, thicker the longer the burst, thinning as
  the barrel cools; in rain it steams. The other nests' guns smoke the same way.
- **Spent brass**: every round throws a casing out of the gun that tumbles, bounces with a
  tinkle and stays where it lands; belt links drop under the gun. Over a fight the brass heaps
  up in the pit beside each gun, the other nests' too, and slides out sideways as the pile
  grows.
- **Bullet holes and scorch marks**: rounds leave holes with chipped plaster, stone or paint
  round them in walls, buildings, rocks and wrecks, and tear the sacking of sandbags (yours
  too, when the enemy's fire comes in). Shells leave soot on the walls and bags round the
  burst, peppered with fragment marks and glowing for a moment. Marks stay for the fight
  and go with the bag or wall they were on.
- **Mud**: rain soaks the field over a minute or so and it dries slowly. Mud slows the
  infantry, makes running men slip and fall, slows tanks, and bogs scout cars down (wheels
  spinning, mud flying). Scout cars also get stuck in streams. The passengers then jump down and
  push, heaving together at the tailgate (grunting, boots slipping) until it lurches free, and
  climb back aboard. Two pushers get it out in seconds; shoot them, or pin them down, and the
  scout car stays stuck. Anyone left behind when it drives off carries on on foot.
- **Scout car damage**: the engine (bonnet) and fuel (back of the tub, jerrycan on the tailgate) take
  hits separately. A shot-up engine smokes grey, then black, coughs and loses power, and dies:
  the scout car rolls to a stop, the gunner keeps firing, and oil on the hot block may set it alight.
  A holed fuel tank leaks petrol and can catch fire; enough hits and it explodes with a fireball,
  a small blast wave (deadly within about 3 m, knocking men down further out), burning petrol on
  the ground and black smoke. A burning scout car is abandoned and cooks off within a few seconds.
- **Bogged tanks**: a tank crossing a shell crater, a stream bed or deep mud can lose its grip
  and sit churning in place, hull settling and rocking. Its gun still works (and reaches a
  little further, since it has nothing else to do), but it is a fixed target for your
  artillery. It may break free after a while; flooded craters and streams hold it longer.
  Craters can catch scout cars too. Dry ground rarely bogs anything.
- **Attack dogs** (from wave 3): packs sprint at a nest, weaving, leap the wire and go over
  the sandbags at the gunner. Shoot them off the parapet before they tear you apart.
- **Weather**: rain, storms, snow, blizzards, fog, sandstorms and gales. Wind gusts bend
  the rain and snow, blow dust about and sway the trees. Snow falls in soft flakes; in a
  blizzard it's driven flat on the gale in streaks, and every half minute or so a **white-out**
  closes in for ten seconds or more: the world goes white beyond the wire, and nobody on either
  side can see or aim far until it lifts. The wind also **carries shells**: a barrage lands a
  metre or so downwind of where it was called on a calm day, five or more in a gale, and the
  gusts scatter it; mortar bombs and rockets, longer in the air, drift further.
- **Shell craters**: every shell that bursts on open ground digs a fresh crater (a burst in
  one already there deepens it). Bodies fall into them and the attackers use them as cover.
  The next battle starts on whole ground again.
- **Shelled buildings**: a shell bursting by a house breaks the walls near it; enough of them
  and a wall comes down to a jagged stump in a cloud of dust, its stone in a heap below, and
  once half the walls are down the roof falls in. Grenades only chip them. They stand again
  for the next battle.
- **Smoke you can't see through**: a smoke screen or the thick smoke over a fire hides the men
  in and behind it: the other nests can't pick them out, and the enemy can't aim through it at
  you. A shell bursting in it blows a hole that fills back in over a few seconds, a moment to
  fire through.
- **Incoming fire** shows as pale green tracers that whizz and snap past you.
- **Your sandbags take damage.** Rifle and MG fire, sniper misses, shells and grenades knock
  bags out of the parapet (SANDBAGS bar). Less cover means more hits on you and your crews.
  The bags are rebuilt between waves.
- **Trees** splinter under fire and fall once badly damaged, crushing anyone below.
- **Blasts** throw shrapnel (it wounds and knocks men down well past the kill radius),
  send out a shockwave that throws dirt, bodies and corpses, and tear the nearest bodies
  apart. Close blasts spray dirt on your view and leave your ears ringing.

- **Mini map** (top right): the field from above with the enemy side at the top: hills,
  streams, shell holes, wire, trees, the three nests (yours in gold) and the arc you are
  looking along. Attackers are red dots (officers yellow, mortar, sniper and MG teams orange,
  wounded men dim, stretcher bearers white), dogs small orange dots, scout cars and tanks red
  boxes pointing where they drive, aircraft red arrows, wrecks dark squares. Anyone within
  30 m of a nest, every tank and any scout car closing in get a pulsing red ring; new arrivals
  ping. Hidden snipers only show for a few seconds after a shot or a scope glint gives them
  away. Friendly replacements running up to a nest are blue, with a dotted line to the nest.
  Your artillery shows as blue target circles with a closing crosshair while the shells are
  in the air; enemy shells about to land near our line are orange crosses; every impact
  flashes. Tap the map (or press M) to enlarge it (on a short screen it opens in the middle and
  the battle holds still until you tap it shut); turn it off in Options.
- **Fire missions**: artillery isn't instant. You radio the request for the sector in your
  sights; the battery fires 5 to 13 seconds later (now and then up to 20, while it finishes
  another mission; 3 to 5 in arcade) and answers "on the way" as its guns go off, and the
  shells land a few seconds after that, one after another (eight over two or three seconds,
  never two together). Aim ahead of a moving target.
  The spot is marked as soon as you call it: red smoke and a red circle the size of the
  barrage, on the ground and the minimap. The marking fades as the guns get ready and is gone
  when they fire.
- **Air strikes take time too**: the request goes up to battalion, which answers a few seconds
  later, and the fighters arrive 8 to 18 seconds after the call (now and then up to 32; 3 to 6
  in arcade). Their leader calls as they roll in, and they strafe the strip you called.
  The strip is marked from the call: yellow smoke, its outline and arrows showing their
  direction of flight, on the ground and the minimap. The marking fades as the fighters get
  near and is gone when they roll in.
- **Artillery reloads**: after you use a strike the battery reloads and has another ready a set
  time later (30 s to 2 min, set on the Options page; 60 s by default), up to 3 held. The ARTY
  and AIR buttons show a reload timer: a clock under the count and a fill rising up the button. Battles where shells are rationed reload at half speed.
  You still earn a strike for every wave won. Arcade keeps its own faster battery.
- **Screens fit any window**: menus too tall for the window (a phone on its side) scroll, so the
  title and the buttons at the bottom are never cut off.

Desktop controls (for testing): mouse to aim, left click to fire, right click for sights,
R reload, F artillery, C air support, G flare, 1/2/3 or Q/E switch nests, M mini map size, P or Esc pause.

## Development
```bash
npm install
```
```bash
npm run dev        # http://localhost:5173, also reachable from a phone on your LAN
```
```bash
npm run lint       # ESLint
```
```bash
npm test           # Vitest unit tests (test/): storage, options, campaign progress, wave difficulty, radio cues
```
Saved data goes through `src/storage.js` (falls back to memory if storage is blocked). Options
and campaign progress carry a version and are converted once when the format changes. The game
object is exposed as `window.__game` for automated browser tests only in `npm run dev` or a
build made with `VITE_DEBUG=1 npx vite build`. Android backups and device transfers include the
WebView's storage (`android/app/src/main/res/xml/data_extraction_rules.xml`).

## Android build
Requirements: JDK 21 and the Android SDK (API 36), or just Android Studio.
```bash
npm run android:sync   # builds the web bundle and copies it into android/
```
```bash
npm run android:open   # opens Android Studio; then Run on a device
```
```bash
npm run android:apk    # or build android/app/build/outputs/apk/sideload/debug/app-sideload-debug.apk from the CLI
```

**Two builds.** The app has two flavours (`android/app/build.gradle`):
- **sideload**: the APK published on GitHub. It updates itself from the releases there
  (`AppUpdaterPlugin.java`, the install permission and the file provider live in
  `android/app/src/sideload/`).
- **play**: the bundle for Google Play, which Play keeps up to date. It has no updater, no
  install permission, no update check and makes no network requests. See
  [docs/STORE.md](docs/STORE.md) for the Play checklist and form answers, and
  [docs/PRIVACY.md](docs/PRIVACY.md) for the privacy policy.

**CI:** every push and pull request runs a quick `check` job (lint, unit tests, web build). After
it passes, pull requests, manual runs, pushes to the default branch and `v*` tags run the
Android job in `.github/workflows/android.yml` (actions are pinned to commit SHAs), which builds the sideload **release**
APK (not debuggable; the WebView can't be inspected) and uploads it as the `machine-gunner-apk`
artifact, and builds the Play bundle to check that it builds. A pushed `v*` tag also attaches
the APK to a GitHub release and, if the upload-key secrets are set, signs the Play bundle and
uploads it as the `machine-gunner-play-aab` artifact, for uploading to Play Console:
- `ANDROID_UPLOAD_KEYSTORE_B64`: the upload keystore, base64 (make one with `keytool -genkeypair
  -keystore upload.keystore -alias upload -keyalg RSA -keysize 2048 -validity 10000`, and keep
  it and its password safe; with Play App Signing a lost upload key can be reset).
- `ANDROID_UPLOAD_KEY_PASSWORD`: its password (store and key).
- `ANDROID_UPLOAD_KEY_ALIAS`: its alias, if not `upload`.

**Licences.** The game is not open source ([LICENSE](LICENSE)). The open-source software it
ships with is listed with its licences in `public/licenses.txt` (Options → OPEN-SOURCE
LICENCES); regenerate it with `node scripts/licenses.mjs` after adding or upgrading a
dependency. The sounds are machine-generated with MiniMax H3; see docs/STORE.md for what its
licence asks.

The app runs fullscreen in landscape (immersive mode). The screen is kept on during a battle only (`ScreenPlugin.java`); the menus and the pause screen let it sleep as usual. See `MainActivity.java`.

### Versions
The game version lives in `package.json` (`version`) and is listed in [CHANGELOG.md](CHANGELOG.md).
To ship a change: bump the version and add a section at the top of the changelog. CI numbers
every build (`build-N`, the run number, which becomes the APK's `versionCode`), and the APK's
`versionName` is the game version. The home page shows **vX.Y.Z · build N**; tap it to read the
changelog. Each release is named `vX.Y.Z (build N)`, and its notes are that version's changelog
section plus the signing key's fingerprint.

### In-game updates
Every push to the default branch publishes a GitHub release (`build-N`, with
`machine-gunner-build-N.apk`). The home page checks the latest release on launch (or tap
**CHECK FOR UPDATES**). When a newer build exists, **DOWNLOAD & INSTALL** downloads the APK inside
the game, with a progress bar, and opens Android's installer (`AppUpdaterPlugin.java`). The first
time, Android asks you to allow *Install unknown apps* for Machine Gunner. In a browser the
button links to the release page.

**Signing key.** Android installs an update over the old app only if both are signed with the
same key. Set the repository secret `ANDROID_DEBUG_KEYSTORE_B64` to keep one key for good
(Settings → Secrets and variables → Actions → New repository secret):
```bash
keytool -genkeypair -keystore mg.keystore -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US"
```
```bash
base64 -w0 mg.keystore
```
Paste the output as the secret's value, and keep `mg.keystore` somewhere safe. CI fails any
push build without the secret, rather than sign with another key that couldn't update installed
copies. Pull requests never get the secret: they're built with a throwaway key, only to check that
they build, and nothing of theirs is uploaded or published. The game compares the
installed app's key with the fingerprint in the release notes. If they differ, it says so and
sends you to download the APK, because you have to uninstall the old copy first. Uninstalling
also deletes saved progress.

## Code map
| File | Purpose |
| --- | --- |
| `src/game.js` | Game loop, gun handling, hitscan, blasts and damage, nest switching, grenades; the battle's subsystems in `game.systems` (each `update(dt)`, and `reset()` for a new battle) |
| `src/enemyai.js` | Enemy AI, mixed into `Game`: moving, cover, shooting, grenades, flamethrowers, wounds, morale, medics and runners |
| `src/waves.js` | The waves, mixed into `Game`: starting and ending them, spawning men, vehicles, mortar teams and aircraft, supply drops |
| `src/artillery.js` | Our artillery and naval guns, mixed into `Game`: fire missions, salvos, the battery's reload, every shell in the air |
| `src/difficulty.js` | How hard each wave hits, and the arcade levels (a pure function, unit-tested) |
| `src/radiocues.js` | Which recorded radio cues fit a call, their repeat rules, clock-bearing call-outs (pure, unit-tested) |
| `src/rules.js`, `src/scratch.js` | Rules and tuning constants, and scratch vectors, shared by game.js and the files split from it |
| `src/stations.js` | The three nests: crews (skill, experience, nerve, trait, body), AI gunners, loaders, damage and death |
| `src/updater.js` | Version and build number, update check, signing-key check, download and install via `AppUpdaterPlugin.java` |
| `CHANGELOG.md` | Version history, shown in the game and used as release notes |
| `src/teams.js` | Sniper teams (hides, scope glint, relocation) and enemy machine-gun nests (digging in, bursts) |
| `src/rainfx.js` | Rain splashes, rings on water, and puddles that fill and dry with the ground's wetness |
| `src/tracks.js` | Footprints, paw prints, drag marks and vehicle tracks, coloured and timed by the ground |
| `src/blood.js` | Blood sprays, pools, drip trails and smears on the ground |
| `src/enemyarty.js` | The enemy battery: picking a nest, ranging in, the salvos and their warnings |
| `src/enemyai.js` (`updateMorale`) | The attack's morale, falling back, and the early next wave |
| `src/cover.js` | Cover on the field (trees, logs, holes, houses, wrecks, vehicles), picking it, and blast shielding |
| `src/gliders.js` | Gliders: the silent approach, damage in the air, landing or crashing, and the troops getting out |
| `src/impacts.js` | What rounds do to scenery: tree tops shredded (leaves, falling branches, thinning crowns), sparks, chips, dust and ricochets off stone, brick, steel and wood |
| `src/skywar.js` | The air war overhead: flak bursts, distant dogfights, bomber formations droning over |
| `src/farbattle.js` | The rest of the battle, heard and not seen: the looped battle recording under everything, and flare-ups off to the sides |
| `src/ourline.js` | Our side of the line: foxholes and sandbag walls for the riflemen, our mortar pits and the field-gun battery that fires the barrages |
| `src/paras.js` | Paratroopers: the transports, the drop, canopies, steering down and landing |
| `src/airsupport.js` | Our fighters called in to strafe: the dive, the gun runs and what they hit |
| `art/icon.svg`, `scripts/make-icons.cjs` | The app icon (source drawing) and the script that renders the Android icons, splash screens and web icon from it |
| `src/intro.js` | The battle intro: the fly-over from high above the field down to the gun, the letterbox and the title, history and orders |
| `src/history.js` | A short history of each mission's battle, shown in the intro |
| `src/deathcam.js` | The camera when the position is overrun: the pull-out and the looping shots of the battlefield |
| `src/housefire.js` | Buildings set alight by shellfire: flames, embers, smoke and their light at night |
| `src/searchlights.js` | The searchlights on the flanks: sweeping, catching men, beams in the haze |
| `src/boomlight.js` | Light from explosions, burning vehicles and wrecks, and fires; the blasts' glow on the night sky |
| `src/tracerglow.js` | The glow of tracers at night: a streak along the path and a glowing head |
| `src/casings.js` | Spent casings and belt links that bounce, settle and pile up round the guns |
| `src/marks.js` | Bullet holes, torn sandbags and scorch marks on walls, rocks, wrecks and sandbags |
| `src/weather.js` | Weather presets, time of day, fog options, ground wetness (mud), rain and snow, lightning, flares, ambience |
| `src/dof.js` | Post-processing: depth of field (blurred at half size, mixed by distance) and motion blur from fast turns (reprojected through last frame's camera) |
| `src/sky.js` | Sky dome with sun and moon, stars, clouds, ground mist, sun glare overlay |
| `src/water.js` | Streams, canals and flooded shell holes (one shader for running water, ponds and ice) |
| `src/dogs.js` | Attack dogs: model, gallop, leap and maul, death physics |
| `src/options.js` | Saved player options and arcade toggles |
| `src/relief.js` | Replacement gunners running up from the rear to silent nests |
| `src/squad.js` | Our riflemen along the line: firing spots, postures, aimed fire, running and crawling |
| `src/minimap.js` | HUD mini map: terrain drawn once per map, nests, view arc and attackers on top |
| `src/vehicles.js` | Scout car, tank and plane: models, driving and flight, weapons, damage, wrecks, hull footprints (keeping men out, physics body that shoves corpses) |
| `src/soldier.js` | Low-poly soldier rig, procedural animation, `Ragdoll` (cone-twist joints) |
| `public/sfx/` | The recorded sounds (guns, explosions, impacts, voices, the radio, weather and other loops), loaded by `src/audio.js`; when each plays in the cue sheets `cues_effects` and `cues_radio` (`.csv` / `.json`); sources in `CREDITS.txt` |
| `src/litter.js` | Battlefield litter: brass, kit, tyres (and which of them burn), paper and rags blowing in the wind |
| `src/objective.js` | Objectives (bridge, pass, airfield, battery, railway, depot): their set pieces, the sappers' route and charges, fuses you can shoot, and losing the mission |
| `src/markers.js` | Target markers for called strikes: coloured smoke and the outline of the barrage or the strafing strip, until the strike is over |
| `src/officers.js` | Officers, ours and theirs: steady, green or nervous, and the bad orders the green and the nervous give |
| `src/radio.js` | The field radio: enemy position calls by clock bearing, gun reports (belts, ammo, wounded, help), warnings and orders from higher up, maydays, other units' traffic |
| `src/campaign.js` | Campaigns (main and twelve historical battles), their missions and saved progress |
| `src/terrain.js` | Maps (`MAPS`, `setMap`), where each map puts the nests (`STATION_SITES`) and how they're built (`NEST`: horseshoe, ring, deep, hasty, pit, wall; per map, per mission or per site), landforms (`features`: ridges, terraces, gullies), craters and the height function shared by the mesh, the cannon heightfield, the AI and bullet tracing |
| `src/environment.js` | Per-map scenery: lighting, destructible sandbags and trees, hedgehogs, wire, buildings, rocks, wrecks; the sea, fleet and bunkers on the bluffs; the canal bridge and gliders; the Stalingrad skyline and the Volga; the Cassino abbey; the battleship's upperworks and escorts |
| `src/particles.js` | Instanced particle pools: dirt, blood, smoke, fire, casings |
| `src/gun.js` | Machine gun model, muzzle flash |
| `src/audio.js` | Sound: loads the recordings and the cue sheets as the game opens (your gun and the radio first; a few dozen decodes at a time, most in mono and at 22 kHz, the radio at 16 kHz, to keep memory down; a stuck file gives up after 20 s), plays and mixes them (distance, pan, pitch, limits on how many at once), the looping beds (battle, rain, wind, streams, engines, fires), the fade when a battle ends, and synthesized fallbacks |
| `src/main.js` | Renderer, HUD, touch, mouse and keyboard input, menus |

Performance notes: settled ragdolls are frozen (their physics bodies are removed and the
meshes stay as corpses). Corpses are capped at 28 and burnt-out vehicle hulks at 6. Sandbags are instanced. Particles use one instanced draw call
per pool, and the pixel ratio is capped at 1.5 on touch devices.
