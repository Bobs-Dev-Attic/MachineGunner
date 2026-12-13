# Changelog

Every push to the default branch is built by CI and published as a numbered build
(`build-N`). The version below is set in `package.json`; bump it and add a section here
when a change ships. The game shows this file under its version on the home page.

## 0.60.51
- **Veteran gunners shoot a little straighter.** An experienced crew's rounds group up to 15%
  tighter and the gun is held a little steadier, so a veteran nest now hits more often at
  range: about a third of its rounds on a man at 70 m (was a fifth). Green and average crews
  are unchanged.

## 0.60.50
- **Long bursts scatter less steeply.** Holding the trigger, your rounds now stay fairly tight
  for the first dozen or so and spread out more as the burst goes on, and a hot barrel adds a
  little less: ten rounds into a burst, about 38% hit a man at 100 m (was 26%); a long hot burst
  still sprays, a little less than before.

## 0.60.49
- **Long-range hits lose their force from 120 m** (was 100 m), reaching a bit over half at
  200 m: a head shot now kills outright out to 120 m.

## 0.60.48
- **A clearer view over the parapet.** The hand-piled sandbags (and the stone walls in the
  desert) had come out too tall in places, built up where the ground rises in front of the nest
  and with spare bags on top. A wall now never stands higher than its courses would on the
  flat: any bag that would rise above that sits lower in the ground, and the spares go only
  where they stay below it. The view from the gun clears the wall by 0.75-0.95 m on every map.
- **Bunkers and dugouts** (the forest's log dugouts, palm-log and concrete bunkers): the roof is
  higher and the firing slit wider, so they frame the field instead of closing it in.

## 0.60.47
- **Long-range hits wound more than they kill.** Past about 100 m a round has lost some of its
  force: it does less (a bit over half from 180 m), and a man who isn't hurt yet is usually
  left wounded, down or limping and bleeding, rather than killed outright. A head shot still
  kills at 100 m; at 180 m it's more likely a wound. A man already hurt can be finished off at
  any range, and the badly bleeding die within a few seconds unless a stretcher party reaches
  them. The same goes for the other nests' gunners.

## 0.60.46
- **SIGHTS tighten your grouping**: aimed through the sights, your rounds scatter about a third
  less. The first rounds of a burst now hit a man at 150 m about 85% of the time (56% from the
  hip); long, hot bursts still spray, a little less.

## 0.60.45
- **A French spotter** calls the range in metres, 1,000 down to 50 (several takes of each), on
  the French missions and when your device is set to French. Everywhere else it's the English
  spotter in yards as before.

## 0.60.44
- **More voices on the line:**
  - "Watch the line!" in the lull between waves, a few seconds before the next one;
  - "Here they come!" when the first of a wave comes in sight;
  - your loader's "Short controlled bursts!" when you hold the trigger down and the barrel
    climbs (not more than once in 45 seconds);
  - the spotter at your nest calling the range as they close, every hundred yards from 1,000
    down to 100, and at 50. The ranges the radio can call too (1,000, 800, 500, 300, 200, 100)
    go one way or the other at random: the radio exchange or the spotter's shout, never both.

## 0.60.43
- **Three more radio exchanges** between other units on the net: six now, heard now and then in
  a quiet moment of a fight (no captions for these yet).

## 0.60.42
- **Pause screen:** RESTART and OPTIONS move up to the top-right corner, opposite QUIT TO MENU
  in the top left, leaving RESUME on its own in the middle. (In a campaign mission RESTART
  still asks for a second tap.)

## 0.60.41
- **The way out is in the top-left corner on the battle screens too**: QUIT TO MENU on the
  pause screen, MENU when the position is overrun, MISSIONS when a mission is won. (In a
  campaign mission QUIT still asks for a second tap.)

## 0.60.40
- Fixed: once the orders came up in the battle intro, its black bars and shading shrank to
  about three-quarters of the screen, leaving the right-hand side uncovered. The intro's
  "orders" stage shared a name with the page's paragraph style, which narrowed the whole
  overlay; they're kept apart now.

## 0.60.39
- **Burning wrecks block the road.** A knocked-out tank now burns for the rest of the fight
  (a big fire and a second one on the engine deck, under a column of black smoke). The
  vehicles behind steer round it, and round the map's own wrecks and a tank stopped ahead;
  on a bridge, where there's no way round, they stop behind it and the column backs up.
- **BACK is always in the top-left corner**: on the options, the campaign and historical
  battle lists, arcade, what's new and the licences. It stays there as the screen scrolls.
  (Options' DONE is now that BACK button: options still save as you change them.)

## 0.60.38
- **Smoke you can't see through.** An enemy smoke screen, or the thick smoke over a fire, now
  hides what's in it and behind it: the other nests can't pick out men there, and the enemy's
  riflemen can't aim at you through it. A shell bursting in it blows a hole for a few seconds
  (the smoke is thrown aside and the smoke pots nearby smothered), then it fills back in.
- **Shell craters.** Every shell bursting on open ground digs a fresh crater; one landing in
  an old one deepens it. The attackers use them as cover. A new battle starts on whole ground.
- **Buildings come down under shellfire.** Walls near a burst break; enough hits and a wall
  falls to a jagged stump in a cloud of dust with its stone heaped below, and once half the
  walls are down the roof falls in. Grenades only chip them. They stand again next battle.
- **The wind carries shells.** Barrages land a little downwind: about a metre on a calm day,
  five or more in a gale, scattered by the gusts. Mortar bombs and rockets drift further.
- **Snow and blizzards**: softer, bigger flakes; in a blizzard the snow is driven along the gale
  in streaks, and **white-outs** come every half minute or so: the world goes white beyond the
  wire for ten seconds or more and nobody can see or aim far.
- **Sandbags piled by hand**: every bag a little out of line, twisted, fatter or flatter; each
  sits on the ground or the bags under it, tilted with the slope (no more floating on a
  hillside), with gaps in the top course and now and then a spare bag slung on top.
- **Water drawn like the rest of the world**: flat-shaded facets that heave gently, each
  triangle its own shade, a facet flashing when it catches the sun, a hard band of foam at the
  banks, instead of the realistic ripples and glints.

## 0.60.37
- **Heavy flak on some missions.** On the airborne nights of 6 June (Ham and Jam, Le Port,
  The Piper), the Sicily drops (Ponte Grande, Primosole), Pointe du Hoc, Christmas at Bastogne
  and off Okinawa (and now and then an endless battle at night with a raid going over) the sky
  is full of it: flak bursting every few seconds, bigger and higher, red-gold flashes through
  the cloud, streams of light flak tracer climbing from the ground far off, and more bombers.
- **Flares that fly high.** New rockets climb 90-130 m on a long trail of smoke and sparks and
  arc over the field. Ours go up at night among the Very lights; the enemy fires his from beyond
  the field toward our wire.
- **Signal stars**, by day as well as by night: green from the enemy's rear as each attack goes
  in, red as it's called off, and a red star from a nest that's overrun.
- **Through cloud and smoke**: any flare passing through a cloud, a smoke screen or the smoke
  over a fire is hidden, and its light spreads into a soft glow moving through it until it
  comes out the other side.
- Fixed: a flare launched from close to the ground could go out the instant it was fired on a
  fast device.

## 0.60.36
- **Officers who get it wrong.** Your company commander, named on the radio as the battle
  starts, and the enemy officers who come up with the waves are each steady, green or nervous.
  A bad one gives bad orders:
  - **ours, green**: orders a cease fire with the enemy coming on ("Those could be our own
    men!"), and the other guns stop for a few seconds until a sergeant tells him otherwise; and
    he sometimes "corrects" your fire mission, so the shells land long;
  - **ours, nervous**: orders a nest back to the second line, and it goes quiet until its
    sergeant refuses; or spends one of your fire missions on the tree line, where nobody is yet;
  - **theirs, green**: blows his whistle far too early and sends his men straight across the
    open, bunched up, no cover;
  - **theirs, nervous**: halts the attack out in the open, everyone flat, and with him out there
    his men give up sooner.
  You're told on the radio and on screen when it happens. A steady officer gives no bad orders.

## 0.60.35
- **Fighting at the sandbags.** Men who reach a manned nest no longer just stand and shoot:
  - some lob a grenade into the pit (the man in it may grab it and throw it back out; your
    loader does about half the time);
  - some go in with the bayonet, or a trench knife, with a wind-up you can see coming at your
    own nest, so you can get him first;
  - some climb onto the parapet and fire straight down into it.
  Two at most go in at one nest at a time. About half the riflemen have fixed bayonets now,
  and nearly all in a banzai charge.
- **A nest isn't simply overrun any more:** the first man into an empty nest smashes the gun
  with his rifle butt and drops a grenade in the breech, leaving it wrecked. It's replaced when
  the nest is retaken.
- **Artillery lands in succession.** Your barrage was already gun by gun; now no pattern can
  land two shells together: the enemy's salvos, the destroyers' and the arcade barrage are
  spread out too (a Katyusha ripple stays quick).

## 0.60.34
- **More voices on the radio.** Now and then, in a quiet moment of the battle, you overhear two
  other units talking on the net: three new recorded exchanges, never over another call and not
  more than one every 75 seconds. They have no caption for now.

## 0.60.33
- **The line talks.** Our men now call the battle as it happens, from where they are:
  - "Hold the line!" as an attack goes in.
  - "Get 'em!" when the enemy rushes a nest.
  - "They're close!" when men reach a nest's wire.
  - "Push them back!" when the attack breaks.
  - "We're getting killed out here!" when we lose men fast.
  - "Fall back!" or "Retreat!" from a nest that's overrun, and down the line when your
    position falls.
- **Your loader helps:** "Reload!" with 25 rounds left in the belt, "Call in artillery!" when a
  big attack is on and the battery is ready, and "Call in an airstrike!" when a tank is up and
  the fighters are free (not more than once in 40 s).

## 0.60.32
- **You can hear a nest running out of ammunition.** As another nest's gunner loads his last
  belt he shouts "Low ammo!", and when that's gone, "Get more ammo!", from where his gun is, so
  you know which part of the line is about to go quiet before the radio says so.
- **Your loader warns you of a hot barrel.** As your barrel nears overheating he shouts
  "Barrel overheating!" or "Hot barrel!" (once, until it has cooled), and another nest's gunner
  shouts it when his gun overheats.

## 0.60.31
- **A badly wounded man now says so.** When a wound leaves you, a nest's gunner or one of our
  riflemen with less than about a third of his strength, he cries "I don't want to die!" or
  "I'm dying, help!" instead of the usual "I'm hit!".
- "I need a medic!" joins the hit shouts: 48 in all.

## 0.60.30
- **Still more voices when our men are hit:** "Help!", "Ahh, I'm hit!" and "Medic! I need a
  medic!" join the shouts, 43 recordings in all.

## 0.60.29
- **More voices when our men are hit.** Besides "I'm hit!", a wounded gunner, crewman or
  rifleman (or you) now also shouts "I've been shot!", "I've been wounded, medic!", "I'm
  wounded, medic!" or "I'm hit, help!": 28 recordings instead of 9, so the same one comes round
  far less often.

## 0.60.28
- **Every battle now opens with a short film.** After you pick a battlefield, the camera flies
  in high over the field, sweeps down along the enemy's side and round behind our line, and
  settles in behind your gun, where the battle begins. On a historical mission a few lines tell
  you what happened there and why it mattered (all 62 missions have one), then your orders; an
  endless battle shows the field and its weather.
- Tap, click or press a key to skip it: the camera dips to black and lands at the gun. Pausing
  works as usual. Trying again or restarting goes straight into the fight.
- Don't want it? Turn off **Battle intro** in Options (COMFORT).

## 0.60.27
- **Scrolling Options no longer moves the sliders.** On a phone, a swipe up or down that
  started on a slider dragged it to where your finger landed, so scrolling past the sound
  section could turn Effects and Voices & radio down to almost nothing. A slider now follows
  only a sideways drag; a swipe up or down scrolls the page and leaves it where it was.
- Each slider shows its level (100% is as mixed), so one turned down is easy to spot. **If the
  radio or the effects have gone quiet, check Effects and Voices & radio in Options.**

## 0.60.26
- **The radio and recorded sound effects are back from the start of a battle.** Since 0.60.15
  the recordings loaded slowly, a few at a time from your first tap on START: on a phone the
  radio and most effects could stay silent for minutes. They now start loading as the game
  opens, the radio and your gun first, and load about four times faster; a recording that
  won't load no longer holds up the rest. Memory use is about the same.

## 0.60.25
- **Radio captions can be turned off** in Options (COMFORT): the radio still plays, with no
  text on screen. There's also a new **Small** size.

## 0.60.24
Vehicles and soldiers now collide.
- **Men can't walk through vehicles or wrecks.** Enemy soldiers, dogs, our squad and runners
  are kept out of tanks, scout cars and their wrecks, and work their way round a wreck in
  their path instead of passing through it.
- **Men step aside from a moving vehicle** coming at them, rather than being driven through.
- **Moving vehicles shove bodies** out of the way instead of passing through them.
- Cover next to a vehicle or wreck is now beside the hull, not inside it.
- Checked with scripted battles: before, men stood up to 1.9 m inside hulls and bodies sat
  inside moving tanks; now neither happens.

## 0.60.23
Code health (docs/REVIEW.md, P3-7): no change to how the game plays.
- The game's main file is split: enemy AI, the waves and the artillery each have a file of their
  own, and the battle's 20 subsystems (radio, blood, tracks, searchlights, paratroopers, air
  support and the rest) are updated and reset from one list.
- Wave difficulty and the radio's choice of recorded calls are now tested (30 unit tests).
- Checked against the last version by replaying the same seeded battles in both.

## 0.60.22
Code health (docs/REVIEW.md, P3).
- **Saved data is sturdier:** a full or blocked storage no longer stops the game starting or
  ending; options are checked when loaded, so a damaged save falls back to the defaults key by
  key. Campaign progress is now kept as the missions you've won, so new missions can be added
  without shifting what's unlocked. Old saves are converted once.
- **Dropped weapons can be shot** (they were tested in the wrong place).
- **Artillery** can bank up to 6 strikes from supply drops and won waves; the reload still
  stops at 3.
- **Red stars on Soviet caps and helmets** can be turned off in Options (COMFORT). They start
  off where the symbol is restricted (Lithuanian, Latvian or Ukrainian language or region).
- **Android backup** keeps your progress and options when moving to a new phone.
- For developers: `npm run lint` and `npm test`; CI checks lint, tests and the web build on
  every push and builds Android only for the default branch, tags and pull requests.

## 0.60.21
Settings, controls and help for new players (docs/REVIEW.md, P2 usability).
- **More settings:** separate volumes for effects, voices and radio, and ambience; vibration
  on or off; a left-handed layout; button size and see-through. A new COMFORT section: screen
  shake, reduce flashing (dimmer blasts, muzzle flashes and lightning), blood and wounds,
  colour-blind friendly colours, and radio caption size.
- **Options page fits a phone:** DONE stays on screen, the lists no longer spill out of their
  boxes, and the sliders and boxes are bigger to touch.
- **Pause:** a volume slider and an OPTIONS button. In a campaign mission, RESTART and QUIT ask
  for a second tap so a battle isn't thrown away by mistake.
- **The pause button works when tapped on a touch screen** (the aiming code was swallowing the
  tap; the back button still worked).
- **Buttons in an arc** round FIRE in the bottom corner, below the horizon. FLARE keeps its
  place by day, greyed out, so nothing moves under your thumb at nightfall.
- **The big map** on a short screen opens in the middle and holds the battle still until you
  tap it shut, instead of running under the buttons.
- **First-battle hints**, each once, with its button pulsing: aiming and firing, barrel heat,
  reloading, artillery, switching nests, air support, flares. Options can bring them back.
- **Tablets and foldables** can be held upright: the view widens to keep the field in sight
  and the HUD makes room. A phone held upright gets a clearer turn-sideways prompt.

## 0.60.20
Easier to read and to follow on a phone (docs/REVIEW.md, P2 usability).
- **Where it came from:** a hit puts a red arc round the crosshair on the side it came from
  (rifles, machine guns, snipers, blasts, flamethrowers, tanks, dogs).
- **LOW BELT · RELOAD** beside the round count under 40 rounds, not just a red number.
- **Clearer hit markers:** they stay up a little longer, and a kill is a bigger cross in a ring.
- **Not by colour alone:** the health bar shows a number, and stripes when you're badly hurt.
- **Bigger text:** nothing on screen is under 12 px any more (nest cards, the radio, mission
  cards, the feed). On small phones the nest cards keep to one line of name, and the score
  is labelled SCORE.
- **Clear of the camera hole:** the health bar, the pause button, the nest cards and the feed
  move down out of a punch-hole camera or a rounded corner.
- **Back from the end of a battle** goes to the list you picked it from, as the MENU button
  does, instead of the title screen.
- **Battery saver and Low quality** now really drop to two lights: the other two are switched
  off, not just left dark (a dark light still cost every pixel).

## 0.60.19
Faster drawing in big attacks (docs/REVIEW.md, P2).
- **Each soldier is about a dozen draws instead of nearly forty:** once a man is built, his
  face, headgear, webbing and kit are merged into the body part they sit on. With 30 attackers
  on the field the frame went from about 1,550 draw calls to 735, and from about 1,830 to 870
  with 21 dead on the ground as well. Bullets still hit only the body itself, as before.
- **Settled bodies cost less:** once a body comes to rest its position is worked out once and
  no longer every frame (until a blast throws it again).
- **Four lights instead of twenty:** muzzle flashes, blasts, burning houses, flares and
  flamethrowers share four real lights, handed each frame to the brightest and nearest. The
  scene looks the same, and the graphics card no longer lights every pixel twenty times over.
  On Low quality or in battery saver it's two.

## 0.60.18
Steadier over a long session (docs/REVIEW.md, P2).
- **No more graphics memory creeping up battle after battle:** scout cars, tanks, aircraft,
  paratroop planes and their chutes, gliders, dogs and the objectives' set pieces now free their
  models when they're gone, and soldiers' faces and camouflage no longer add new shapes for
  good with every man (their sizes are rounded to 2 mm).
- **Lighter sound in heavy fire:** past 40 recordings at once the faint, distant ones are
  skipped (your own gun is always heard), sounds from straight ahead skip the stereo panner,
  the distance muffling goes through four shared filters instead of one per sound, and engine
  sounds follow their vehicle 10 times a second instead of every frame.
- **Less work every frame:** particles upload only what's live (nothing when there are none),
  the rally-to-an-officer check is done once a frame, a ragdoll's limbs no longer allocate as
  they fall, and physics runs 6 solver passes on phones (10 on a computer).

## 0.60.17
Performance on phones (docs/REVIEW.md, P2).
- **Battery saver** (Options): 30 frames a second in battle, a lower resolution and no blur
  passes.
- **Automatic detail:** while a battle can't keep up its frame rate for a few seconds, the
  picture steps down: motion blur off, then depth of field off, then a lower resolution. It can
  be turned off in Options.
- **Lighter defaults on phones and tablets:** a 1.25x resolution (was 1.5x), and motion blur
  off for new players.
- **After the phone takes the graphics away** (the game in the background on a phone short of
  memory), the battle pauses and the picture comes back, instead of staying black.
- **A loading screen** shows at once while the game starts, and three.js loads as a separate
  file a browser can keep cached between updates.

## 0.60.16
Getting ready for Google Play (docs/REVIEW.md, P1).
- **A warning at the first launch:** flashing lights (a photosensitivity warning) and realistic
  war violence; How to play repeats it.
- **Open-source licences** under Options: the notices of three.js, cannon-es, Capacitor and the
  Android libraries the game ships with. The sound credits now say the recordings are
  machine-generated with MiniMax H3.
- **Scout cars:** the light vehicles are called scout cars everywhere in the game, and the
  "Enemy jeep!" shout is gone (the radio still calls them in).
- **The Android app is a release build** (not debuggable). A Google Play
  build is made alongside it, without the updater.

## 0.60.15
Fixes from the code review (docs/REVIEW.md).
- **The phone's back button works in the app:** in a battle it pauses (and resumes), on the
  end-of-battle screen it goes to the menu, on an options, arcade or battles page it steps back,
  and on the home page it closes the game. It used to close the app from anywhere.
- **Battery:** battles draw at most 60 frames a second (90 and 120 Hz screens drew twice that
  for nothing), the menus 30 and without depth of field; the pause screen and the end-of-battle
  screen are drawn once and left still; the sound stops altogether while paused, in the menus and
  in the background (and comes back after a phone call); the screen stays on during a battle
  only.
- **Memory:** the recordings take 125 MB once loaded instead of 312 MB. Most are kept in mono at
  22 kHz (the sharp close sounds, gunfire, ricochets, casings, keep the full rate; the ambience
  beds keep stereo) and the radio's clips at 16 kHz. They decode a few dozen at a time instead
  of all at once.
- **The won (or lost) screen no longer appears over the menu** or the next battle if you leave
  in the seconds before it comes up.
- **One recording that fails to load no longer silences its whole set;** the rest play and the
  failure is logged.
- **A radio call no longer carries over into a restarted battle.**
- **The update notice** no longer covers OPTIONS and HOW TO PLAY: it has its own row under the
  menu, or the top right corner on a short screen.
- **Radio captions** sit on the left above the ammo count, clear of the AIR button and the gun.
- **Builds:** CI fails without the signing-key secret instead of falling back to a key kept in
  the Actions cache, and pull requests are built with a throwaway key and never published.
  Capacitor 9.1 (CLI on Node 24) with the App plugin.

## 0.60.14
- **Documentation:** the README's sound section is rewritten by kind (guns, explosions, bullets,
  the field, men, weather, the radio) with the short list of what's still synthesized; its intro
  no longer says the game has no audio files. The sound credits (`public/sfx/CREDITS.txt`) are
  regrouped the same way, every file in the folder listed once.

## 0.60.13
- **"Where's that artillery?"** Call for artillery while the battery is still reloading and you
  ask Command over the radio, recorded: "Able One, artillery is reloading. Stand by." The other
  nests ask too when they're pressed: Bravo Two while there's a while to go ("artillery isn't
  ready"), Charlie Three when it's nearly ready ("almost ready"), each no more than once every
  45 s.
- **Star shells burst, recorded** (5 takes): the crack high overhead and the flare catching, only
  a little duller with distance as it's up in open air.

## 0.60.12
- **Wading is recorded** (16 takes): soldiers and dogs crossing a stream or river, a stride at a
  time, no more than one every 0.12 s however many are in the water.
- **Crawling is recorded** (18 takes): an elbow pull and drag, no more than one every 0.15 s,
  and a wounded man crawling groans now and then (the recorded groans).
- **Streams babble, recorded:** five takes joined into a seamless 20-second loop, layered like
  the wind and rain, at the loudness of the synthesized stream it replaces.
- **Shell fragments whine past, recorded** (18 takes): one take, which holds several fragments,
  after each blast close to you.

## 0.60.11
- **Explosions sound their size:** recorded small blasts (8 takes) for grenades, small charges
  and a jeep going up; medium (8) for shells, satchels, bombs and most vehicles; and large (5) for
  heavy shells, fuel-laden wrecks and a glider crashing. The battle far along the front keeps the
  general set.

## 0.60.10
- **The overheated barrel hisses, recorded:** a burst of hiss as it overheats (3 takes), then a
  steady hiss (four takes joined into a seamless loop) that grows quieter as the barrel cools and
  fades out once it can fire again, in place of the short synthesized hiss.

## 0.60.9
- **The wind is recorded:** four takes levelled and joined into one seamless 15-second loop,
  played twice from different points at slightly different speeds so it never repeats, at the
  same loudness as the synthesized wind it replaces.
- **Thunder is recorded** (5 takes): a roll after each lightning flash in heavy rain.

## 0.60.8
- **Footsteps** (8 takes): you hear attackers' feet as they run or creep in within 20 m of
  your gun, a step each half stride, softer creeping, and no more than one every 0.07 s
  however many are coming.
- **Digging is recorded** (18 takes): a team digging in or filling sandbags, one spade stroke
  after another, in place of the synthesized scrape.

## 0.60.7
- **Branches snap, recorded** (18 takes): shot off a tree, or broken by a glider coming down
  into one, in place of the synthesized crack.
- **Your flare pops, recorded** (14 takes).
- **Attackers grunt** (13 takes) as they vault an obstacle or throw themselves down, no more than
  one every quarter second, in place of the synthesized grunt.

## 0.60.6
- **Bullet strikes are recorded on more surfaces:** rounds hitting water (20 takes; a shell's
  plume gets one slowed right down), the sandbags of your nest (19), and brick and stone walls,
  buildings and rocks (20, also heard for near misses from the enemy within 25 m).
- **Spent brass is recorded** (18 takes) landing at your gun as you fire, a few a second.
- **A dog that's hit yelps**, recorded (18 takes), in place of the synthesized yelp.

## 0.60.5
- **Dogs growl and snarl, recorded.** A guard dog growls as it closes on a nest (11 takes), and
  snarls as it lunges over the sandbags and at its bites, with growls between (9 takes), in place
  of the synthesized growl.
- **Falling trees are recorded** (5 takes): the trunk going and the crash, cut so the crash
  comes as the tree hits the ground.

## 0.60.4
- **The distant battle is our own recording**: five takes joined into one seamless loop, in
  place of the clip from a YouTube Short. Every recording in the game is now made for it; none is
  left from the BBC or YouTube.

## 0.60.3
- **Flak bursts are recorded** (13 takes): the shells bursting over the enemy side and around
  the bomber formations, dulled by height and distance, in place of the tank-gun recording.

## 0.60.2
- **Tank guns use our own recordings** in place of the BBC's cannon (5 takes): tanks, our
  battery and the enemy's distant guns (and flak bursts, until 0.60.3). No BBC sound is left in the game.

## 0.60.1
- **Rifles use our own recording** in place of the BBC's: the crack of the sniper-rifle takes,
  cut short (5 takes).
- **Anti-aircraft fire.** While enemy aircraft are overhead our anti-aircraft guns open up off
  along the line (at sea, the ship's other mounts, closer), and now and then you hear the enemy's
  flak guns far off when their shells burst over their side (6 takes).

## 0.60.0
- **New machine-gun sounds, our own recordings in place of the BBC's.** Your gun and the other
  nests fire one gun (8 rounds and the echo rolling away after a burst, cut from a recording at
  the game's own rate of fire); the enemy's machine guns, SMGs and the fighters' guns use four
  other guns (12 rounds), so you can tell theirs from ours.

## 0.59.7
- **Quieter after the battle, silent in the menus.** Won or lost, the sound now fades lower at
  the end of a battle, and the home page, arcade menu and mission lists are silent; the next battle
  brings the sound back. Changing the volume in Options still plays a sample of the new level.

## 0.59.6
- **The distant battle stops when yours is over.** Won or lost, the recording of the fighting
  along the rest of the front fades out instead of carrying on as a murmur; the rest of the sound
  still fades low.

## 0.59.5
- **Barrages sound like barrages.** When enemy mortar bombs or shells come down around you (more
  than a single ranging round), the roar of a recorded barrage landing close plays under the
  blasts themselves (7 takes), from the side they're falling on, one at a time.

## 0.59.4
- **Menus after a battle are no longer cut off.** The black letterbox bars of the last look at
  the battle stayed on screen over the menu and covered its bottom row; they now go when you
  leave the end screen.
- **The battle fades out when it's over.** Won or lost, the whole mix fades over a few seconds to
  a low murmur of the front going on far off (after your last sound, if you were killed), and
  comes back up when the next battle starts.

## 0.59.3
- **Recorded grunts for men pushing a stuck vehicle** (11 takes), one at each heave, in place of
  the synthesized grunt. No more than three voices are heard at once.
- **You bleed**: below 35 health your breathing goes ragged and wet (8 takes), a breath every
  few seconds, more often the lower your health.
- **Your death is voiced**: when your gunner is killed you hear his last sound (5 takes).

## 0.59.2
- **More recorded voices.** A grunt as a round goes into a man who stays on his feet (5 takes),
  groans from the wounded lying out on the field (7 more takes, alongside the earlier ones), and
  panicked cries (6) from enemy soldiers who break and run, in place of the synthesized ones.
- **Our men panic too.** A shell landing close to the gun or to our riflemen, or a flamethrower
  reaching a nest, sets one of ours crying out (no more than one every four seconds).
- **Sniper shots are recorded**: a sharp crack and its echo (5 takes), duller and later the
  further off the sniper is, in place of the pitched-down rifle.

## 0.59.1
- **Recorded cries for the wounded and the dying.** Enemy soldiers who are hit cry out (19
  takes), the dead give a death cry (5) and a headshot its own short sound (5), in place of the
  synthesized voices; the older yells still turn up now and then. No more than three cries
  sound at once, and a man doesn't cry over himself.
- **You get hit and hurt.** Your gunner grunts when hit (5 takes, in place of the synthesized
  thud) and groans after a hard hit or when badly hurt, and now and then between hits while
  his health is below 30.
- **Strike markings fade.** The smoke and the outline on the ground and minimap for a fire
  mission or air strike fade as the guns get ready or the fighters get near, and are gone when
  the shells are fired or the fighters roll in.
- A recorded effect never plays the same take twice running.

## 0.59.0
- **Missions with an objective to hold.** Six new missions at the end of the campaign:
  - **The Bridge** (canal, Holland 1944): engineers try to drop the bridge in the water.
  - **The Mountain Pass** (Cassino, Italy 1943): walls of rock either side and the road over
    the saddle behind you. Six men through and the pass is lost.
  - **The Airstrip** (desert, Libya 1942): three groups of parked fighters and a fuel dump behind
    the line, with a hangar and a windsock that swings with the wind.
  - **The Gun Line** (fields, Normandy 1944): our own battery on the flank. Every gun they blow
    stops firing.
  - **The Railhead** (snowbound forest, Belgium 1945): the engine, an ammunition train and the
    points, with a water tower and platform.
  - **The Supply Dump** (town, France 1944): stacks of shells, small-arms ammunition, mortar
    bombs and fuel under camouflage nets. Ammunition and fuel go up in a string of blasts.
  - Some historical battles get theirs too: the bridges at Pegasus (Ham and Jam, The Piper) and
    in Sicily (Ponte Grande, Primosole), the railhead at St. Vith, the airfield at Habbaniya
    and the road at Thala.
- **How objectives work:** some attackers are engineers carrying demolition charges, with a
  satchel on the chest that goes up if a round hits it. They make for the objective, through
  the gaps between our nests if it's behind the line, and kneel to set a charge with a fizzing
  fuse: shoot the charge to cut the fuse. Each charge that goes off wrecks a part of the
  objective, blackened, knocked askew and burning. Lose all of it (three or four parts) and the
  mission is lost. The radio and the banners call each charge and each loss, the briefing says
  what's at stake, and the minimap shows each part (green square standing, red cross gone) and
  any charge burning. Trees are cleared off the ground the set pieces stand on.
- **Battlefield litter:**
  - Brass shell cases heaped behind our field guns, a few stood upright, and strewn where guns
    stood in earlier fighting.
  - Ammunition boxes, helmets, jerrycans, ration tins and broken crate lids.
  - Stacks of tyres off burnt-out trucks, some still burning with a column of black smoke.
  - Paper and rags on the wind: newspaper, letters, ration cartons, field dressings. They lie
    still in a light wind, skitter along in a fresh one and get lifted by the gusts, then
    blown in again from upwind as they leave the field. Wet weather keeps them down.
- **Nothing stands in the water any more.** Checked every map: on the town map two houses
  stood across the canal, and on four maps trees, rocks and hedgehogs stood in the stream. Houses
  and wrecks now move back from the bank, and trees, rocks and hedgehogs aren't put in the water.

## 0.58.3
- **Strikes are marked where you call them.** The moment you request artillery or an air strike,
  the spot your gun is aimed at is marked, and that's where it comes down once it's launched,
  wherever you aim afterwards.
  - **Artillery:** red smoke and a pulsing red circle the size of the barrage, with a cross on
    the aim point. It stays up until the last shell has landed.
  - **Air support:** yellow smoke and the outline of the strip the fighters will strafe, with
    arrows showing their direction of flight. It stays up until they've been over it.
  - Both show on the minimap as dashed outlines from the moment they're called.

## 0.58.2
- **Air strikes take time:** calling one radios the request for the sector in your sights
  ("Battalion, Able One. Request air strike, sector two Echo, over"), and higher up answers a few
  seconds later. The fighters arrive 8 to 18 seconds after the call, sometimes up to 32 while
  they finish another job (3 to 6 in arcade). Their leader calls as they roll in ("Rolling in
  from behind you, guns hot"), and they strafe the strip as it was called. The AIR button stays
  greyed out while a strike is on its way.
- Your own radio calls (air and artillery requests, and the answers to them) now go out at once:
  they cut off a less urgent recorded call instead of waiting behind it and going stale.

## 0.58.1
- **Artillery takes time:** calling a strike now radios the request ("Bravo Two, artillery
  sector two Echo"), and the battery fires some seconds later: usually 5 to 13, sometimes up to
  20 while it finishes another mission, 3 to 5 in arcade. As its guns go off, the battery's
  reply comes over the radio ("artillery on the way, over"). The shells land 3 to 5 seconds after
  that, a little later the farther out the target. The two halves of each recorded exchange
  play at those two moments; a text call stands in where there's no recording.
- The barrage's whistle and the shock to the attack now come with the first shell landing,
  not with the call. If an urgent radio call is playing when the battery is ready, it waits
  (up to 6 s) for the net to clear.

## 0.58.0
- **Spoken radio:** the recorded exchanges in `public/sfx` now play on the radio in every
  mode, arcade included, as `cues_radio.json` sets out: each cue's priority and how often it
  may come back. A more urgent call cuts off a less urgent one, two never play at once, and
  the sheet resets with each wave. The words show on the radio set as they're spoken. The
  clips carry their own static and clicks, so the game's static isn't added under them.
  - Called in as the nearest attacker closes: 1,000, 800, 500, 300, 200 and 100 yards (only
    the closest if several are crossed at once). The battlefield is drawn small, so the
    ranges are scaled to it.
  - Armor spotted, smoke screen, gliders inbound, enemy retreating, enemy troops eliminated
    (the attack wiped out), ammunition out, man hit (at most every 30 s).
  - Danger close and breakthrough from each nest by its call sign: yours is Able One, the
    others Bravo Two and Charlie Three, left to right.
  - Artillery called by the sector you aimed it at: columns 1–3 left to right, Charlie,
    Delta and Echo near to far.
  - Reloading: about one reload in three, only on a quiet net.
  - Calls with no recording still go out as text over the static.
- **Recorded effects** from `cues_effects.json`: the officer's whistle (once per charge),
  the dogs' barks (at most every 15 s a dog), a burning man's scream (once per man), a hit
  man's gasp (at most every 2 s), a wounded man's groan (every 5–10 s) and the jeep engines.
  These replace the synthesized whistle, barks, screams, gasps and groans.
- **Jeep engines** loop without a seam: each recording is levelled, cut, and crossfaded
  from tail to head.

## 0.57.1
- More of the battle uses the recordings, and less of it is synthesized:
  - **Enemy pain and death cries:** always a recorded yell. It used to be a recorded yell half
    the time and a synthesized cry the other half.
  - **Our own men:** a gunner's death cry and a wounded rifleman's cry are now recorded yells.
  - **Enemy charge cries:** always recorded, for every army that has them. They no longer fall
    back to a synthesized cry when another man is already shouting.
  - **Whistles:** the whistle when you call in a barrage, and the warning of a tank shell
    arriving, now use the recorded falling whistles.
- Recordings play on their own, without synthesized layers under them. This covers:
  - Your gun, the other nests' guns and the enemy's machine guns (a low thump under every
    round).
  - Distant rifle shots (a rolling echo).
  - Sniper shots (a crack and an echo).
  - Explosions and tank guns (a deep rumble).

## 0.57.0
- The radio comes through recorded static and broken traffic (three recordings), filtered
  through the set's narrow band. Each call lasts as long as its message, and maydays and calls
  for help come through louder.
- More traffic on the net:
  - **Warnings:** headquarters warns of each attack as it forms up, says how many tanks are
    coming, and warns of enemy aircraft.
  - **Orders and news:** in the lulls between attacks, headquarters gives orders (hold at all
    costs, conserve ammunition, stretcher bearers coming up) and news of the companies on your
    flanks.
  - **Lost guns:** when a nest is overrun, headquarters orders the gap closed.
  - **Aircraft:** in the dogfights overhead, our pilots call mayday when they are shot down,
    or call out when they get one. Stricken bombers call as their crews bail out.
  - **Other units:** now and then you overhear other companies calling for fire missions,
    support and stretcher bearers.
  - Call signs follow your army: Battalion and Able Company, Brigade and A Company, or Regiment
    and 1st Company.
- New clouds:
  - **Cap cloud (pileus):** a smooth cap over some towering heaps and storm towers.
  - **Virga:** grey streaks of rain trailing beneath mid-level cloud and drying up before they
    reach the ground. Likeliest on a day turning wet, and in the desert heat.
- Fixed: the grey rain curtain under storm towers never showed in 0.56.0.

## 0.56.0
- Storm towers are much easier to see. They are taller and broader, with tops lit like real
  thunderheads, so they show up against a dark storm sky. The overcast breaks open toward them on
  the horizon.
  - A storm builds as one great mass of cells, standing somewhere different each battle, with a
    grey curtain of rain hanging under it. An anvil spreads from it downwind, sometimes right
    overhead.
- Clouds are modelled on the cloud atlas, with flat grey bases and lit tops:
  - **Cumulus:** fair-weather heaps, tall towering heaps, and ragged torn scraps.
  - **Low layer:** lumpy stratocumulus rolls, and a smooth featureless stratus veil.
  - **Scud:** dark rags racing low under rain and storm cloud.
  - **Storm cells:** the anvil-topped kind and the bald-domed kind.
  - **Mid-level:** rows of small tufts, parallel billows, and smooth stacked lens clouds.
  - **High ice cloud:** long fibrous strands, hooked tails, and fine-grained ripples.

## 0.55.0
- The sky has five kinds of cloud, and no two battles share the same sky:
  - **Cumulus:** fair-weather heaps.
  - **Stratus:** low grey sheets that close in the sky before rain and snow.
  - **Storm towers:** tall columns with a spreading anvil, standing off on the horizon.
  - **Altocumulus:** patches of small puffs in rows, higher up.
  - **Cirrus:** thin wisps high above everything.
- Which kinds are out, how much of the sky they cover and how thick they are is picked at random
  within what the weather allows. A clear day can be anything from bare blue to full of heaps with
  cirrus above; a storm brings dark sheets and towers.
- The wind keeps to one quarter for the whole battle and only wanders a little. It used to swing
  right round in a couple of minutes. When the weather turns it shifts by up to 20 degrees.
- Clouds drift downwind and line up with it in streets. The high ones move faster and veer a
  little, as the wind aloft does. Smoke, dust, rain and snow all follow the same wind.

## 0.54.0
- Nests are built differently from map to map and battle to battle. There are six styles:
  - **Horseshoe:** the usual open-backed ring of sandbags.
  - **Full ring:** closed all round, and it also takes blasts behind the gun.
  - **Deep:** three layers high and two thick, for a position held for weeks. Less gets through.
  - **Hasty:** a thin, gappy layer thrown down by men with no time to dig. More gets through.
  - **Pit:** the gun dug in below a low lip of bags. A smaller target, but a lower view.
  - **Breastwork:** a straight wall of bags along the line with short returns at the ends.
- Each map has its usual style:
  - Full rings on Hill 112 and Desert Ridge.
  - Pits on Frozen Forest and Pacific Island.
  - Deep nests at Stalingrad and Monte Cassino.
  - Hasty nests on the Caen Canal.
  - Horseshoes elsewhere.
- Some battles use their own style:
  - Hasty for the airborne landings at Le Port, the Orne Ridge and Biazzo Ridge.
  - Breastworks along the trench lines at Kursk and the hedgerow banks of The Hedgerows.
  - Deep nests at Pulkovo, Brest, Tobruk and Bir Hakeim.
  - Pits for the foxholes at St. Vith, Christmas Day and Lanzerath Ridge.
- Nests inside a house, dugout or bunker stay horseshoes.

## 0.53.0
- Frozen Forest: the line holds the edge of the woods on a low rise, with trees close beside the guns and thick behind them, and the snowfield open in front.
  - **Dugout** (centre): a log dugout roofed with logs and snow, firing through the slit under the roof.
  - **Knoll** (left): up on a knoll, the highest.
  - **Treeline** (right): forward at the tip of the trees.
- Pacific Island: knolls along the ridge, and jungle closing in on both flanks.
  - **Knoll** (left): high on a knoll.
  - **Ridge** (centre): on the ridge.
  - **Log Bunker** (right): a coconut-log bunker roofed with logs and earth.
- Omaha Bluffs: the guns stand at different heights along the uneven crest.
  - **Bunker** (left): in a captured concrete bunker on a knob of the bluff, its slit turned inland.
  - **Crest** (centre): on the crest.
  - **Forward Slope** (right): lower, forward on the slope.
- Dugouts and bunkers have walls on three sides and a roof:
  - Blasts to the side or behind do a third of the damage, and a roof takes some of a blast in front.
  - Their crews only fire through the slit. A plane high overhead can't be seen from under the roof.
  - If you take the gun over, shots outside the slit hit the logs or concrete.

## 0.52.0
- Monte Cassino: the slope climbs toward the mountain in old terraces, each held up by a dry-stone wall, and the attack comes down them at you. The attackers drop behind the walls as they come, and the walls stop bullets. The guns are at very different heights:
  - **Rock Knoll** (left): high on a knoll.
  - **Terrace** (centre): on a terrace, halfway between.
  - **Ravine** (right): low in the mouth of a ravine that runs straight up the mountainside. It's the only gun that can see up the ravine.
- Desert Ridge: the line now holds a low, stony ridge. A long, gentle slope falls to the flat desert in front, and the crest dies away to the right. The guns:
  - **Outcrop** (left): the highest, on a rock outcrop.
  - **Ridge** (centre): on the crest.
  - **Ridge End** (right): lower, forward on the face.
  A dry wadi winds up out of the desert toward the left flank. It's dead ground the centre and right guns can't see into; the left gun looks straight down it.
- Stone sangars: on both maps the ground is too rocky to dig, so the nests are walls of stacked stones instead of sandbags. Grey on Cassino, tan limestone in the desert. A stone takes about twice what a sandbag does before it falls, bullets chip it instead of tearing it, and the crews rebuild the walls between waves.

## 0.51.0
- Ruined Town: the left gun is now dug in on the ground floor of a gutted corner house, firing out over the broken-down front wall between two corners still standing. The walls on three sides take blasts and shrapnel that land beside or behind it, but they also narrow what the gun can reach: its crew only swing it as far as the opening, and if you take it over, shots further round than that hit the walls.

## 0.50.0
- Hill 112 is a real hill now. The line holds the summit and the attack comes up a long slope from the valley, so the guns look down on it. The three guns are placed for the ground, each at its own height:
  - **Summit** (centre): the highest, at the edge of a copse of shell-stripped trees.
  - **Forward Spur** (left): lower and further forward, out on a spur of the hill, with the wire just in front.
  - **Right Shoulder** (right): at the head of a draw that runs down the slope. The draw is dead ground the other two guns can't see into; men coming up it are hidden until they're close, unless the right gun is manned.
- Maps can now place their own nests; the other maps keep the usual line.

## 0.49.18
- More French voices for the Vichy French attackers: "Charge!" from men as they rush your line (mixed with "Attaque!"), and "Retraite!" when the attack breaks and falls back.

## 0.49.17
- French voices for the Vichy French attackers in the Syria campaign missions: "Attaque!" from an officer as each wave goes in, and from men as they charge your line.

## 0.49.16
- Italian voices for the attackers in the Italian campaign missions: "Attacca!" from an officer as each wave goes in, "Avanti!" and "Attacca!" from men as they charge your line, and "Ritirata!" when the attack breaks and falls back.
- "Banzai!": Japanese men now shout it as they charge your line, mixed with "Kougekida!".

## 0.49.15
- "Tettai!": when a Japanese attack breaks and falls back (on the island in Endless and Arcade; banzai attacks in the campaign never do), their officer or the nearest man calls the retreat.

## 0.49.14
- Japanese voices for the attackers on the island and in the Pacific campaign: "Kougekida!" from an officer as each wave goes in, and from men as they charge your line. Recorded, pitched to the man, fainter and duller with distance.

## 0.49.13
- German voices for the attackers (on maps where they're German, including the Afrika Korps):
  - "Angriff!" from somewhere out on the field as each wave goes in.
  - "Angreifen!" and "Angriff!" from men as they charge your line.
  - "Rückzug!" from their officer (or the nearest man) when the attack breaks and they fall back.
- Each is recorded, pitched to the man, and fainter and duller the farther off he is. Italian, Japanese, Iraqi and Vichy French attackers still use the synthesized cry.

## 0.49.12
- Flamethrowers roar with a recorded flame sound, enemy flamethrower men and flame tanks alike. It swells while they spray, dies away when they stop, comes from their direction and is muffled with distance.
- Fires crackle: anything burning near you (wrecks, flame patches, burning bodies) can be heard, louder the closer and bigger the fire.

## 0.49.11
- Falling bombs, mortar bombs and shells whistle down with seven recorded whistles. Each is timed to end the instant it lands, so the whistle runs straight into the blast. When there isn't time for the whole whistle, you hear its last part. Louder and sharper the closer it's coming down.
- Mortars launching, both the enemy's teams and our own pits, use seven recorded launches.

## 0.49.10
- Rain is recorded: two different recordings of falling rain play together at slightly different speeds, so the sound never repeats exactly. It rises and falls with the weather.

## 0.49.9
- Tank engines are recorded: tanks and flame tanks use one of five recorded engines, louder and less muffled as they close in, revving harder as they speed up. Aircraft engines now muffle with distance too. Jeeps still use the generated engine.

## 0.49.8
- Aircraft engines are recorded: fighters, Stukas, kamikazes, our fighter-bombers, the transports dropping paratroopers and the bomber formations overhead use one of five recorded engines. The engine swells and fades with distance, pans across as the plane comes over, and drops in pitch as it passes. Bombers drone deeper. Gliders still only whistle through the air.

## 0.49.7
- Enemy machine guns, submachine guns and strafing fighters now use the recorded machine gun. It is louder and sharper than our own guns at the same range, so it sounds aimed at you. Submachine guns are pitched up and lighter. Enemy submachine-gun bursts used to sound like rifle shots.
- Rounds striking the ground and your sandbags now use 32 recorded impacts, and rounds glancing off rock, steel and tanks use 11 recorded ricochets. Enemy rounds hitting your parapet thud next to you, with the odd ricochet among them.
- The belt change is recorded too: five takes, each cut to fit the reload (quicker with a loader, slower alone). The other nests' belt changes can be heard faintly when you're close.

## 0.49.6
- Explosions are recorded too: shells, mortar bombs, grenades, bombs and wrecks going up use one of eight recorded blasts, each pitched a little differently. Farther off they sound duller and arrive later. A low thump still sits under each one.

## 0.49.5
- All the recorded sounds are now MP3s instead of WAVs: 1.5 MB instead of 6.3 MB, so the app is smaller and the sounds load faster. They sound the same. The game trims off any silence the decoder leaves at either end, so shots still start on time and the battle loop has no gap.

## 0.49.4
- Rounds passing close by now whizz with a recorded sound (ten takes).
- More of the battle around you: rifles crack away in ones and twos somewhere off to the sides, and every so often a firefight flares up farther along the line. There is more of it while an attack is on, it is muffled by distance, and it is fainter at sea.

## 0.49.3
- Yells: 18 recorded cries of pain and rage. A wounded or dying attacker often gives one instead of the synthesized cry, pitched to his voice. While an attack is on, a yell rings out now and then from a man out on the field. Like the shouts, they are fainter, duller and later the farther off he is, and come from his direction.

## 0.49.2
- "Enemy armor!" and "Enemy tank!" when a tank or flame tank comes up, and "Enemy jeep!" when a jeep does. The nest nearest the vehicle's line of advance calls it out. A second vehicle following right behind doesn't get a second call.

## 0.49.1
- More voices:
  - "Fire!" when the first men of a wave come into range, from one of the nests along the line.
  - "Fire!" from the battery commander a moment before our field guns fire a strike you called.
  - "Fire at will!" from a nest about to be overrun, with attackers at its sandbags. Your own loader shouts it at your nest.

## 0.49.0
- Voices. The men on the line now shout:
  - "Reloading!" when a gunner changes belts: your own loader right beside you, and the other nests from across the field.
  - "Incoming!" from the nest that shells, mortar bombs or a diving kamikaze are about to land on.
  - "I'm hit!" when you, a nest's gunner or one of our riflemen is wounded (a wound, not a graze, and not every time).
- Each call is one of several recorded takes, never the same one twice in a row. The farther away the man is, the fainter, more muffled and later it sounds, and it comes from his side. Out of earshot you hear nothing. Only one man shouts at a time.

## 0.48.4
- The rest of the battle can be heard: a recording of a battle in full swing plays quietly under everything, as the fight going on along the rest of the front. It grows louder while an attack is on and dies down to a mutter between waves, softer at night and farther off at sea. Every so often a flare-up swells somewhere off to the left or right and fades away. It goes quiet when you pause.

## 0.48.3
- Gunfire from the big guns is recorded too: tank guns, our field-gun battery firing a barrage you call, and the enemy's guns firing from far off. Each is a deep roll in the distance and a hard crack up close, varied a little in pitch. Flak high overhead uses it too, faint and muffled. From the BBC Sound Effects archive.

## 0.48.2
- Rifle fire is recorded too: every enemy rifleman, our own riflemen along the line and the nests' crews firing at aircraft use a real shot, each rifle pitched a little differently, duller and later the further off it is, with the report rolling across the field from far away. Snipers fire a heavier version of it followed by its echo. From the BBC Sound Effects archive.

## 0.48.1
- Your gun now sounds like a real machine gun: each round is a recorded shot (one of five takes, varied a little in pitch and level), and when you let go of the trigger the report rolls away across the field. The other nests' guns use the same recording, quieter and duller the further off they are. The recording is from the BBC Sound Effects archive. If it can't load, the old synthesized sound plays.

## 0.48.0
- Pacific. A new historical campaign: Alligator Creek, Edson's Ridge and Henderson Field on Guadalcanal in 1942, and Off Okinawa in 1945. Two new maps, also playable in Endless and Arcade:
  - **Pacific Island**: palms and jungle in front, the line on a ridge above the beach, the fleet offshore. The attackers wear Japanese tropical kit, and their banzai attacks in the campaign never fall back.
  - **Battleship**: the three guns are anti-aircraft mounts on a battleship's deck, a turret forward and the bridge tower aft, escorts all round. Every wave is an air raid that ends when the last aircraft is down or gone; a ship's alarm sounds at the start.
- Kamikazes: at sea (and on the island from wave 3) some aircraft come in high and dive straight into a nest. Shoot them down before they reach you; a badly hit one goes wide. Aircraft and bombs that miss the ship go into the sea.
- Our side of the line: foxholes and sandbag walls between the nests (our riflemen fight from them, and are much harder to hit there), two of our own mortar pits behind the line that bomb bunched-up attackers, and a battery of field guns dug in on a flank. When you call artillery, you see and hear those guns fire it.
- The air war overhead: flak bursts, far-off dogfights, and bomber formations droning over with flak around them.
- Trees take visible damage: rounds through a crown bring leaves and twigs fluttering down, then whole branches, and the crown thins out. Rounds striking rock, concrete, brick and steel throw sparks, chips and dust, and many ricochet with a whine and a skipping streak of light.
- A reload timer for flares: at night spent flares are brought up one at a time (20, 40, 60 or 90 s on the Options page, or off; 40 s by default, up to 3), with a countdown on the FLARE button.

## 0.47.1
- Reload timers on the ARTY and AIR buttons: a clock (m:ss) under the number of strikes in hand, and the button filling from the bottom (amber for artillery, blue for air) as the next strike gets ready. It shows in Arcade too, and goes away when the battery or the squadron has all it can hold. An empty button stays bright enough to read while its timer runs.

## 0.47.0
- Air support reloads too. The squadron has another pair of fighters ready a set time after you use a strike (choose 1, 1.5, 2 or 3 minutes on the Options page, or off; 2 minutes by default), holding up to 3. The AIR button shows the countdown, and the radio tells you when they're ready. You still earn one for every second wave won; Arcade keeps its 45 s.
- Crawling and lying prone look right. A crawling man used to kick each lower leg straight up into the air in turn. Now he does a proper low crawl: one knee drawn up along the ground beside him while the opposite elbow reaches forward, then a pull and a push and the other side, his hips rolling a little with it. The crawl keeps pace with how fast he's moving, and he stops crawling when he stops moving instead of crawling on the spot. Lying still, his legs rest flat and slightly apart.

## 0.46.0
- Gliders. From wave 4, by day or night, a flight of 1 to 2 gliders (3 in Arcade) may come in silently over our line and land on open ground behind the nests. Each carries a section of 9 men (11 from wave 7) who jump out and attack the nests from behind. The gliders take damage: every hit tears splinters out of the plywood and can kill a man sitting inside; a wing tip can be shot away, so the glider drops a wing, slews off line and lands hard; hits on the cockpit can kill the pilot and send it diving into the ground; shot to pieces it breaks up and falls with everyone aboard. A badly damaged glider crash-lands, wing snapped, killing some of the men inside. Shells on a landed glider kill the men still in it. Our other crews fire at them too, but it's mostly up to your gun.
- Artillery reloads. After a strike the battery has another ready a set time later (choose 30 s, 45 s, 60 s, 90 s or 2 minutes on the Options page, or off; 60 s by default), holding up to 3. The ARTY button shows the countdown, and the radio tells you when the guns are ready. Rationed battles reload at half speed. Arcade keeps its own faster battery.
- Fixed: on short screens (a phone on its side, a small laptop window) menus could be taller than the window, cutting off the title and the buttons at the bottom. Every screen now scrolls when it doesn't fit, and is centred when it does.

## 0.45.0
- Arcade: *Unlimited ammo* and *No barrel heating* are now on the Arcade screen itself, next to the difficulty, so you can switch them before each fight (they stay in step with the same switches on the Options page).
- Keeping the action going: once the whole wave is in, the next one comes up when fewer than 3 men are still pressing the attack (and no tank is still coming on), a few seconds later, instead of waiting for the last stragglers. They fight on among the new wave.
- On the last wave of a battle, if only one or two attackers are left and they haven't moved for 15 s (pinned down or stuck), the position is held and the battle is won.
- The attackers decide when the attack has failed. Its morale drops with its losses, its officers going down, its tanks knocked out, and artillery or air strikes coming down on it. When it breaks, the radio calls "They're falling back!" and each man decides by his own courage: the timid go first, officers and the brave may stay, berserkers never go. Men who fall back keep going back to their own lines (shooting them in the back still counts). A man left on his own, badly hurt and pinned down may also decide to pull out.

## 0.44.0
- Paratroopers. On night battles from wave 3, transports come over low in the dark and drop sticks of paratroopers behind our line: 1 aircraft at first, up to 3 (4 in Arcade), each with 6–8 men. You hear the engines; then pale canopies open overhead and the men steer down between and behind the nests. They land, roll and attack the nests from the flanks and rear. Shoot them in the air (the empty chute sinks after the man), swing round, or switch nests. Our riflemen turn round to fight them, and the searchlights swing up to catch canopies in their beams.
- Air support. AIR (or C) calls in two of our fighters. They dive in from behind our line and strafe an 80 m strip running out along your line of fire, cutting down men, shooting up jeeps and pinning the rest. You earn one strike for every second wave won (up to 3 held); Arcade starts with 2 and adds one every 45 s.
- Arcade difficulty levels: Recruit, Regular, Veteran and Hell, picked on the Arcade screen. They scale the number of men, how many are on the field at once, their toughness, aim and speed, the extra armour, mortars, snipers and planes, and the breaks between waves. Hell sends up to 240 men a wave. Each level keeps its own best score.
- A new app icon: a water-cooled machine gun firing over sandbags against a night sky lit by the battle. It's used for the Android launcher (adaptive and round), the splash screen and the web icon.

## 0.43.0
- Flame tanks attack at night. On night battles, from wave 3, 1 to 3 flame tanks come up (4 in Arcade), with a pilot flame flickering at the nozzle of a short projector. They close to about 35 m and hose the nest with long ropes of fire that set the sandbags burning and roast the crew; fuel that falls short burns on the ground. The radio warns when one opens up. Knocked out, its fuel goes up in a huge fireball and leaves the ground round it burning.
- Flamethrower men carry about ten seconds of fuel and head back when they run dry. Hit one anywhere while his tanks hold fuel and they explode like a bomb (bigger the fuller they are), killing the men round him. He survives it for a few seconds as a running torch, screaming and flailing, veering blindly across the field and setting anyone he runs into alight, before he falls, still burning. A shot puts him down sooner.
- Attackers use cover. They dash from cover to cover: trees, fallen logs, shell holes, house walls, wrecked and burning vehicles, and the back of an advancing tank or jeep. They crouch or kneel on the far side to fire, or throw themselves down behind it. Under heavy fire, men near cover run and dive for it. Cover stops bullets, and men lying flat, in a hole or behind something solid survive blasts much closer than men in the open.
- Attackers rush when a gun goes quiet. While you reload, overheat or switch nests, the men facing that gun get up out of cover and charge it, and crawlers crawl faster. They go to ground again when it fires. AI crews' guns draw the same rush when they reload or run dry.
- Fixed: shell-hole hoppers picked holes behind them instead of ahead.

## 0.42.0
- Overrun cinematic. When you go down the camera leaves the gun and pulls up and back over your nest, then wanders the battlefield in slow motion behind letterbox bars, cutting between shots. It looks over the shoulder of an attacker running at our guns, tracks low along the trench past the silent nests, circles a burning wreck or house, and looks down on the whole field from high above. It loops behind a lighter overrun screen until you try again.
- Enemy tanks shell our nests at night. On night battles tanks come from wave 3, up to 4 of them, earlier in the wave. They open fire from further out in the dark: all you see is the gun's flash and the glowing streak of the shell. The radio warns when a tank starts firing on us from the dark.
- Each gun overheats on its own. Every nest's card at the top of the screen now has a small heat bar for its gun, blinking red when it has overheated. Firing one gun never heats the others, and switching nests leaves each gun as hot as it was.
- Weather and heat. Barrels cool off faster in rain and faster still in snow. In the desert they heat up about a third faster and cool more slowly.
- Bigger waves. Waves start at 30 men and grow to 90. In Arcade they start at 50 and grow to 160, with up to 80 men on the field at once and groups following each other faster.

## 0.41.0
- Enemy artillery shells our trenches. From the second wave an enemy battery opens up on our line every 40-80 s at first, and every 25-45 s in later waves. Each shoot picks one nest, most often the one you are on, and brings down 4-10 shells.
- You get warning: the radio calls the incoming fire and which nest it is on, and the guns thump far off a couple of seconds before each salvo lands. The first round lands wide while their observer ranges in; then the salvos walk onto the nest and the trench either side of it. Each shell coming in close is announced by a rising shriek.
- A shell in the nest tears the sandbags apart and wounds the crew, so it pays to run to another gun when they range on yours. At night their gun flashes flicker red on the horizon. The guns lift once their own infantry gets close to our wire.

## 0.40.0
- Bigger attacks. A wave now brings 20 men in the first wave, growing by about 6 a wave to 60 (the most in any wave, nights included). They come on in groups of 10–15 men from one part of the field, a new group every 5–14 s (sooner in later waves), and many more can be on the field at once.
- Aircraft hit harder. From wave 3 most aircraft carry a stick of 2–4 bombs, dropped one after another to straddle the nest they attack. Their strafing runs walk through the nest, hitting the crew and tearing up the sandbags. A plane that survives its run banks round over our lines and comes back for a second pass from behind.
- Aircraft take damage. The other nests turn their guns on a plane as it dives in, with tracers climbing after it, and can shoot it down. A hit plane trails smoke; a badly hit one burns, wallows and climbs out of its dive, dumps its bombs and heads home.
- Artillery comes down where you aim. ARTY now drops the barrage on the spot your gun is pointing at (never on our own line), spreading wider the further out it is.
- Barrels soak up heat. Every round fired soaks a little more heat into the gun, which drains away only slowly (a couple of minutes). A soaked barrel heats up faster with each shot and cools more slowly, so a gun that has been firing all battle runs hot far sooner. The heat label shows WARM, then SOAKED. The AI crews' guns soak up heat too.

## 0.39.0
- Burning buildings. A shell bursting in or beside a house can set it alight (about one in three; an incendiary nearly always does), and on a night battle a house or two out on the field is already burning when it begins. The fire catches over a few seconds, then the whole house is ablaze: flames leaping inside the walls and out over them, sparks and embers whirling up on the wind, and a thick column of smoke. After two or three minutes (a little sooner in rain) it dies down to a glowing, smoking ruin and then goes dark; a burnt-out house won't catch again.
- At night a burning house lights up the ground, its own walls, the houses beside it and anyone nearby in a wide, flickering orange glow. The two biggest and nearest blazes are lit (one on Low quality).
- Radio messages now appear in the lower centre of the screen, out of the way of the stations and the feed.

## 0.38.0
- Star shells. At night the guns far behind our line fire an illuminating star shell over the field every 30-60 s, aimed where the enemy is. You hear the gun, then a dull crack high overhead: a puff of smoke, and a big flare comes down slowly on its parachute, carried by the wind, burning for about half a minute.
- A star shell lights far more of the field than a flare: the whole battlefield brightens, your crews can see much further, and men caught in the open beneath it throw themselves flat. Up above, the clouds are lit pale from below, the sky lifts a little, and the stars fade out in the glare.
- One more flare can burn at once (four), and a star shell is never cut short by a Very light.

## 0.37.0
- Searchlights. At night two big lamps on sandbagged posts, one on each flank of our line, switch on and sweep their beams slowly back and forth across the field, each reaching nearer and further in turn. The beam is a shaft of light in the night air, faint on a clear night and strong in fog, rain and snow, with a bright pool where it meets the ground. Look back at a lamp and its lens glares.
- Caught in the beam: when the light falls on an enemy the crew hold it on him for a few seconds. All our crews can see him at any range, he is dazzled (his aim is halved), and he often throws himself flat.
- A shell bursting close to a lamp smashes it, and it stays dark until the next battle. The lamps switch on at dusk and off at dawn.

## 0.36.0
- Burning vehicles light up the ground at night. A jeep set on fire, a jeep or tank wreck in flames and the burning hulks left on the map each throw a wide, flickering orange glow over the ground, the wreck itself and anyone nearby; the light leaps and sags with the flames. When the flames die, the wreck smoulders a dull red for a minute or two before going dark.
- The three biggest and nearest blazes are lit at once; when a new one flares up nearer you, the light passes to it smoothly without popping. Small fires on the ground keep their own lights. By day the glow hardly shows; at dusk it is stronger.
- On Low quality one burning vehicle is lit.

## 0.35.0
- Flares light up the battlefield more. Each burning flare now hangs in a wide halo of light in the night air, seen from far off and through fog and smoke; it is white while the flare burns well and turns orange as it dies.
- While flares burn, the night haze and horizon turn a pale grey and the whole field brightens a little, so the land far out no longer sinks into black.
- Parachute flares hang under a visible canopy and swing, so their light and colour rock gently across the ground.
- Caught in the light: when a flare bursts, most enemies on their feet beneath it throw themselves flat (the bravest keep coming), which costs them time.

## 0.34.0
- Explosions light up the ground at night. Each blast throws a hard white-orange flash across the ground, the sandbags and anyone nearby, then sinks to a flickering red glow as the fireball burns out. By day the flash is modest; at night it is far stronger and reaches much further, so a shell landing out in the dark lights up the field for a moment. Several blasts can be lit at once.
- Shellfire too far away to light anything still shows: at night the clouds, the horizon and the haze glow red for a moment.
- The fires that blasts and wrecks leave behind light the ground round them at night (the two nearest you). On Low quality only one blast light is used, and the fires are not lit.

## 0.33.0
- Tracers glow at night. Every tracer now carries a soft streak of light along its path and a glowing head: ours burn orange-red, the enemy's green. At night they stand out as bright lines across the dark field and the fog no longer swallows them; at dawn and dusk they glow less, and by day only faintly. The streak keeps about the same width on screen near or far, so a round cracking past stays a thin line.
- Ricochets. About a third of the tracers that hit the ground or a wall skip off it and go spinning up into the sky, from your gun and the other nests'.

## 0.32.0
- Muzzle flash lights up the ground at night. Every round from your gun throws a strobing orange light over the parapet and out across the field in front of you, reaching further and brighter the darker it is (some at dawn and dusk, little by day). The falloff is gentler, so it no longer just whites out the sandbags.
- The other nests' guns light up their own sandbags, crews and the ground round them as they fire, so at night you can see where the line is shooting from. (Their lights are on at High quality only.)

## 0.31.0
- Heat shimmer. Once the barrel is hot the air rising off it wavers: whatever you see through the column above the barrel (the field, the wire, the stream) ripples and bends, with the ripples rising. It strengthens as the barrel heats, is strongest close over the metal, and fades as the barrel cools. Part of the same post-processing pass as depth of field; off at Low quality.

## 0.30.0
- Smoke from a hot barrel. After a long burst (more than about 15 rounds) the barrel gives off a column of smoke that curls up off the cooling jacket and the muzzle and drifts away downwind. The longer the burst and the hotter the barrel, the thicker it is and the longer it lasts, thinning over ten seconds or so as the barrel cools; a little trails from the gun while it keeps firing.
- In rain a hot barrel steams: whiter and fuller. The other nests' guns smoke after their long bursts too.

## 0.29.0
- Spent brass piles up round the guns. Every round throws a casing out to the right of the gun; it tumbles, bounces off the ground with a tinkle (the first hop of fresh brass sometimes trails a thread of smoke) and stays where it lands. Steel belt links drop under the gun.
- Over a fight the brass heaps up in the pit beside each gun, the other nests' too, and slides out sideways as the pile grows. Casings vary from bright new brass to dull and smoked. A long fight's oldest are tidied away once there are a couple of thousand.

## 0.28.0
- Arcade opens a setup screen: pick the battlefield (map, weather, time of day) for endless arcade waves, or fight any historical battle with arcade rules. Every battle is open; arcade wins keep their own best score and don't count toward campaign progress.
- More artillery in arcade: the battery starts with 5 strikes, adds one every 4 s (up to 5), and each strike drops 16 shells instead of 8.
- Pausing is easier to find: the pause button is bigger on phones and labelled on larger screens, Esc pauses as well as P, and a phone's back button pauses the battle instead of closing the game (back again resumes). The pause screen shows the battle and score, and adds RESTART next to QUIT TO MENU.

## 0.27.0
- Bullet holes. Rounds that hit walls, buildings, rocks and wrecks leave a dark hole with a ring of chipped plaster, stone or bare metal round it and a few cracks. Rounds into sandbags tear the sacking, on enemy MG nests' bags and on your own parapet when the enemy's fire comes in.
- Scorch marks. A shell bursting near a wall or a nest blackens the face toward it with soot, peppered with fragment pocks and glowing for a moment after the burst.
- Marks lie on the face that was hit, are shaded to match it, stay for the rest of the fight, and go when the bag bursts or the wall, wreck or nest they were on is gone.

## 0.26.0
- Blood on the ground. A hit throws a spray of drops onto the ground beyond the man, along the line of the shot. The dead bleed out into a pool that spreads beneath them; dogs too. Wounded men leave a trail of drips as they stagger on, and smears where they crawl or are dragged away by a medic, and a stain where they lie waiting.
- Fresh blood is wet red and dries to brown over a minute or so. It shows brightest on snow and darkest in mud, washes away in water and puddles, dims at night except under flares, and fades after a few minutes (longer in snow).

## 0.25.0
- Tracks on the ground. Soldiers on both sides leave alternating boot prints as they walk and run, men crawling leave drag marks, attack dogs leave paw prints, tanks leave the cleated tread of both tracks, and jeeps leave tyre tracks. Marks lie on the slope of the ground and fade with time.
- The ground decides how they look: deep blue-grey prints in snow that last for minutes, dark wet ruts in mud, soft prints in sand, faint ones on dry earth and rubble. None in water or on the bridge.

## 0.24.1
- Bullets that hit a puddle throw up a spray of muddy water and set rings spreading across it, instead of kicking up dirt. Shells bursting in a puddle throw a sheet of water. Raindrops falling into puddles ring the water instead of splashing.

## 0.24.0
- Rain on the ground: drops splash all around you, and spreading rings dimple the streams, flooded craters and puddles.
- Puddles: as rain soaks the field, water collects in the bottoms of shell holes (the pool widens as it rises up the bowl) and in hollows and ruts near the line. They mirror the grey sky when seen low from the gun, glint where the sun or moon reflects, light up in lightning flashes, and shrink away as the ground dries after the rain. Desert sand holds little water and frozen ground none.

## 0.23.0
- Motion blur when you turn the gun quickly: the field and sky smear along the swing, easing in and out with the speed of the turn. Slow, careful aiming stays sharp, and the gun, belt and loader at your side never blur. Switch it off on the Options page under Graphics; it is off at Low quality.

## 0.22.0
- Depth of field: the near field and the wire stay sharp while the far distance (hills, tree lines, smoke columns, clouds) goes soft. Looking through the sights moves the focus out to where you are aiming. Switch it off on the Options page under Graphics; it is off at Low quality.

## 0.21.0
- Trees of the place and season. Every tree is grown on its own, with its own trunk, limbs and crown: spreading oaks, maples, tall poplars, white birches, Scots and umbrella pines, snow-laden firs, dark cypresses, grey olives, flat-topped acacias and date palms. Each campaign has its own mix (birch and pine in Russia, olive and cypress in Italy and Sicily, palms and acacias in the desert, oak and poplar in Normandy). Broadleaf trees stand bare in winter and turn red and gold in autumn missions.
- Trees move: each sways at its own pace, gusts roll across the field, a hit tree shudders, and rounds through the crown bring down leaves. Trees already felled lie as bare deadwood.
- Bigger waves: about half as many men again in every wave and more on the field at once (up to 46). From wave 2 groups of men rush together, from a section of four up to a platoon of twelve later on.
- Field radio: the observation post calls out enemy positions by clock bearing and range from your gun ("Platoon strength, 12 men, moving up at eleven o'clock, 140 yards"): tanks, armoured cars, mortars, machine guns, snipers, dogs and men round the flank. The other guns call in when they change belts, run dry, are pinned down, have wounded, or have the enemy at their wire. Calls come with a burst of static in a radio panel on the left.
- Spare belts: each gun has three spare belts, topped up between waves. A gun that runs dry falls silent ("OUT OF AMMO" on its card) until an ammunition runner gets through, 11-18 s later.

## 0.20.0
- HISTORICAL: one button on the home page opens a list of every historical campaign, with how many missions each has and how many you have won.
- Seven new campaigns of four missions each: France 1940-44 (Stonne, Calais, Dunkirk, Hill 317), North Africa (Tobruk, Bir Hakeim, Thala, El Guettar), Middle East 1941 (Habbaniya, Fallujah, Merdjayoun, Mezze), Russia (Brest Fortress, Pulkovo Heights, Volokolamsk, Kursk), El Alamein (Ruweisat Ridge, Alam Halfa, Outpost Snipe, Tel el Aqqaqir), Sicily (Ponte Grande, Gela, Biazzo Ridge, Primosole Bridge) and Italy (Salerno, Monte Castellone, Anzio, Castle Hill). Dated orders for every wave and an epilogue for each.
- Allied kits by army: British battledress and Brodie helmets, desert khaki drill, Australian slouch hats, Indian pagris and beards, Free French Adrian helmets. Crews and riflemen get British, Australian, Indian, French or Russian names.
- Enemy kits by army: Afrika Korps tan with field caps, Italian M33 helmets (grey-green or desert khaki), Vichy French, and the Iraqi army. Some missions change enemy between waves.
- New map, Monte Cassino: a ruined town under a mountain, with the abbey on the summit. Also playable in endless mode.

## 0.19.0
- New historical campaign: Stalingrad, five missions on the Volga from September to November 1942. Mamayev Kurgan, The Grain Elevator, Pavlov's House (with Sgt. Pavlov in your nest), The Tractor Factory and Uranus, with dated orders for every wave and an epilogue. Opens from its own button on the home page.
- New map, Stalingrad: rubble, craters and gutted blocks of flats, the grain elevator and factory chimneys on the skyline, and behind the line the bank drops to the Volga, with barges on the crossing. Also playable in endless mode.
- Red Army kit and names: in these missions (and on the Stalingrad map) our men wear khaki tunics with SSh-40 helmets (some with a red star) or side caps, and quilted jackets and fur ushankas in the cold. Crews and riflemen get Russian names.
- Katyusha rockets: in three missions a battery across the Volga fires a ripple of 14 rockets about every 40-55 s on the thickest group of attackers.
- Supplies come across the river at night in two missions. In the snow of November the enemy has no white smocks.
- Beach obstacles now stay on the Omaha beach.

## 0.18.0
- New historical campaign: Pegasus Bridge, four missions in Normandy from 6 to 12 June 1944. Ham and Jam (holding the canal bridge in the night after the gliders land), Le Port (the villages west of the bridge at dawn, with snipers in the church tower), The Piper (holding the bridge in daylight until the commandos arrive) and The Orne Ridge (a week on the high ground at Bréville and Le Mesnil). Dated orders for every wave, and an epilogue. Opens from its own button on the home page.
- New map, Caen Canal: a deep canal across the front with one lifting bridge (deck, girders, lifting frame and counterweight), Horsa gliders in invasion stripes on our bank and a cafe at the far end. Most attackers make for the bridge and rush across it; the rest wade the canal slowly. The bridge's girders stop bullets. Also playable in endless mode.
- British airborne kit: in these missions (and on the canal map) our men wear camouflaged Denison smocks, rimless para helmets with or without nets, or the maroon beret.

## 0.17.0
- New historical campaign: Omaha Beach, four missions in Normandy from 6 to 8 June 1944. Easy Red: The Crest, Colleville, The Hedgerows (Formigny) and Pointe du Hoc, with dated orders for every wave and an epilogue. Opens from its own button on the home page.
- New map, Omaha Bluffs: the line holds the crest of the bluff. Behind it the ground drops to the beach, with obstacles, burning landing craft, and ships and barrage balloons offshore. Captured concrete bunkers stand on the crest. Also playable in endless mode.
- Naval gunfire: in most Omaha missions, destroyers fire a four-shell salvo about every half minute on tanks and men well out in the field.
- Pointe du Hoc: cut off on the headland with artillery rationed, until a landing craft brings in food, ammunition and reinforcements.

## 0.16.0
- New historical campaign: Battle of the Bulge, six missions in the Ardennes from 16 to 26 December 1944. The Losheim Gap, Lanzerath Ridge, The Twin Villages, St. Vith, Bastogne: The Perimeter and Christmas Day, each with its own map, weather, time of day and strength, unlocked in turn. Opens from its own button on the home page.
- Dated orders open each wave ("05:30, 16 December: the barrage lifts...").
- Winter war: snow on every map, and most attackers wear white snow smocks over their uniforms.
- The Losheim Gap opens with a barrage along the whole line, then infantry out of the fog, with no armour or air support yet.
- Bastogne: the town is surrounded and artillery is rationed, so no extra strike is earned between waves, until the skies clear and supplies come down by parachute (artillery, flares, medical kit).
- An epilogue on the relief of Bastogne ends the campaign.

## 0.15.1
- Difficulty ramps every wave, now that the line has a rifle squad, wider-traversing guns and replacements. More men per wave (13 at wave 1, about 90 by wave 10), more on the field at once, arriving faster; from wave 5 whole sections of 3-6 men rush together.
- Attackers get tougher, quicker and better shots wave by wave; more grenadiers and flamethrowers.
- More support as the war goes on: up to 4 jeeps, 3 tanks, 4 mortar teams, 3 sniper teams, 3 MG teams and 4 dog packs, and air attacks come more often. Enemy smoke screens are more frequent.
- The break between waves shortens from 10 s to 6 s.
- Each wave announces its strength as it starts, for example "Heavy assault: 49 men, 1 tank, 2 mortars, 1 MG team".

## 0.15.0
- Night flares: our line keeps the field lit with flares every 5-12 s, mostly Very-pistol stars that arc out over one section of the battlefield, sometimes a parachute flare. Each catches, burns white, then dims, turns orange, sputters and fizzles out as it comes down, shedding sparks; the light on the ground and how far everyone can see follow it.
- Up to three flares can burn at once, and each lights its own part of the field.
- Nights last longer: a night usually holds for a second wave, and night attacks bring about a third more men.
- Rifle squad: 4 to 8 riflemen join you on the line. They fire aimed single shots, lie prone, kneel or stand, run and crawl between firing spots, duck under fire and draw enemy fire. Gaps are filled between waves. Shown on the mini map; can be turned off in Options.

## 0.14.1
- Our defenders have their own faces and uniforms too: varied faces as on the attackers, olive drab in several shades, helmets bare, netted or with hessian scrim, knitted caps and side caps, pale canvas webbing with chest pouches, leather jerkins, greatcoats, scarves, rolled sleeves and respirator bags.
- Corporals and sergeants wear chevrons on their sleeves.
- A replacement keeps his face and kit when he takes over the gun.
- Fixed the top of the head showing through our men's shallow helmets.

## 0.14.0
- Every attacker has his own face: skin tone, eyes, brows, nose, mouth and ears, and some have moustaches, beards, scars or glasses. Veterans run older and greyer.
- Every attacker's uniform differs too: tunic and trouser shades; helmet bare, cloth-covered, netted or with foliage; field caps and officers' peaked caps; webbing, pouches, greatcoats, scarves, rolled sleeves, packs, bedrolls, bread bags and gas-mask canisters.
- The barrel keeps smoking a little after you stop firing: thin wisps curl from the muzzle and jacket. The AI guns do the same.
- When you reload, the feed cover on top of the gun pops up while the new belt goes in, then slams shut. The AI guns do it too.
- Guns traverse about 100° either side (up from 66°) so each nest can help defend the others. AI gunners turn on attackers closing on a neighbouring nest and hold fire when one of our own nests is in the way.

## 0.13.0
- Every attacker is different: much wider spread of height and bulk (visible on the model), speed that follows from his build, his own stride and lean, and one of five ways of advancing: straight at you, weaving, rushing and dropping to fire, creeping bent double, or hopping from shell hole to shell hole.
- New attacker types: scouts and marksmen.
- Our gunners vary in height and build too, and each has a trait shown on his nest's card: steady, eagle-eyed, quick hands, tough, trigger-happy or fast traverse.

## 0.12.2
- Our nests give covering fire for replacements: they switch to the riflemen shooting at him and hose the area with long bursts, pinning them down. Pinned men don't shoot at the runner. Shown on the mini map as blue streaks.

## 0.12.1
- Enemy riflemen shoot at replacements running up to the nests, more often once a nest has gone quiet. A wounded runner goes down, then limps on; a second hit usually kills him, and another is sent.

## 0.12.0
- Reinforcements: when a nest's gunner is killed, a replacement runs up from the rear to take over the gun (straight away between waves). Shells can kill him on the way; then another is sent.
- Mini map shows them in blue, heading for their nest, plus your artillery strikes (target circles while the shells fall), enemy shells about to land on our line, and a flash at every impact.

## 0.11.0
- Mini map in the top-right corner: terrain, nests, the direction you are looking, and every attacker in red. Men close to a nest, tanks and approaching jeeps pulse; new arrivals ping. Hidden snipers appear only when they give themselves away. Tap it (or press M) to enlarge; it can be turned off in Options.

## 0.10.3
- Jeeps take damage where you hit them. Shoot the bonnet and the engine starts smoking, coughs and loses power, then dies in black smoke; the jeep rolls to a stop and may catch fire.
- Shoot the back (or the jerrycan on the tailgate) and the fuel tank leaks, may catch light, and finally explodes: a fireball, a small blast wave that kills men close by, burning petrol and a column of smoke.
- A jeep riddled with bullets burns and its crew bail out before the fuel cooks off.

## 0.10.2
- Jeep crews push their stuck jeep out of the mud: passengers jump down, put their shoulders to the tailgate and heave until it comes free, then climb back aboard. Pushers are standing targets, and heavy fire sends them diving for cover.

## 0.10.1
- Tanks get stuck in mud, shell craters and stream beds: tracks spinning, mud flying, engine roaring. A bogged tank keeps firing but is a sitting duck for artillery, and may break free after a while.
- Jeeps can get stuck in shell craters too.

## 0.10.0
- Options page: map, weather, time of day, fog and attack dogs for endless and arcade; arcade toggles; sensitivity, volume; graphics quality, clouds, sun glare.
- Arcade mode: endless ammo, no overheating, quick belt changes, artillery every 8 s, unlimited flares, health regenerates.
- Dawn and dusk with a low sun and glare in your eyes; moon and stars at night; fog levels and ground mist.
- Sky with drifting clouds.
- Streams, a canal, a frozen creek and flooded shell holes: wading, splashes, the sound of running water.
- Rain turns the ground to mud: attackers slow down, slip and fall; jeeps get bogged down.
- Attack dogs that leap the sandbags.

## 0.9.3 (build 13)
- Signed with the permanent key (build 12 was not, by mistake): from this build on, updates install in-game.
- Older builds must be uninstalled once first (this also clears saved progress).

## 0.9.2 (build 12)
- Release notes show the signing key; the APK itself was still signed with a throwaway key.

## 0.9.1 (build 11)
- Version number and build shown on the home page; tap it for this changelog.
- Updates show the new version and what changed.

## 0.9.0 (build 10)
- Campaign: five missions on new maps (fields, desert, forest, town, hill).
- Endless mode options: map, weather and night.
- Gales, blizzards, sandstorms and storms, with gusty wind.
- Shrapnel and shockwaves that throw dirt, bodies and limbs.
- Incoming enemy tracers.
- Sandbags that get shot away; trees that splinter, fall and crush enemies.

## 0.8.0 (build 9)
- In-game update check, download and install on Android.

## 0.7.0
- Enemy sniper teams and machine-gun nests.

## 0.6.0
- Weather, night battles with flares, and mortar teams.

## 0.5.0
- Three nests with AI crews, medics, jeeps, tanks and aircraft.

## 0.4.0
- Wounds by hit location, enemy personalities, pain and death voices.

## 0.3.0
- Positional sounds for enemy movement.

## 0.2.0
- Belt feed and recoil animation, barrel heat and smoke, flamethrowers, more enemy poses.

## 0.1.0
- First version: low-poly machine-gun defence with ragdoll physics.
