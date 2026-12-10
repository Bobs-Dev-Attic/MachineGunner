# Code and product review — prioritized work list

Review of v0.60.14 (build 124), 2026-12-09, from five angles: senior game developer, software
engineer, Android developer, mobile UX designer, and legal/compliance (not legal advice: items
marked ⚖ are for a lawyer to confirm). Each item has an ID to refer to it by, the angle that raised
it, a rough size (S = hours, M = a day or two, L = several days), and where it is.

**✔ = checked by hand** against the code, a measurement or a screenshot during this review; the
rest were read in the code by the reviewers and are high-confidence but not re-measured.

Measured during the review:

| What | Result |
|---|---|
| Decoded audio held in memory after start-up | **312 MB** at 44.1 kHz (≈ 340 MB at 48 kHz, Android's usual rate); 743 buffers in 125 sets, all fetched and decoded at once |
| Draw calls per frame in an arcade wave | **1,700–3,100** (19–44 attackers on screen); 4,000–6,000 scene objects; ~230–270k triangles |
| Lights in the scene | **24** (every lit material loops over them, day or night) |
| JS bundle | one 2.5 MB chunk |
| Public GitHub releases with an APK | **113**; 49 of them (v0.48.1–v0.60.3) were built while BBC / YouTube audio was in the game |
| Deleted sound files still in public git history | 88 |

---

## Status

Fixed in **v0.60.15**: P0-2, P0-3 (memory 312 → 125 MB; decodes capped at 32 at a time; in
v0.60.26 fetches and decodes queue separately, the radio first, from when the game opens: the
single 32-slot queue had made loading 4-5× slower and left the radio silent on phones; the
`onRenderProcessGone` handler is not done: it needs a custom WebView client in place of
Capacitor's), P0-4, P0-5 (and P2-UX-5), P3-1, P3-2, P3-3, P2-UX-1, P2-UX-2 (no caption history
or size option yet). P0-1: the owner decided to delete the 49 releases (v0.48.1–v0.60.3,
builds 63–113 except 95–96, checked against each release's commit on 2026-12-09); the build
session may not delete releases, so it's done with a script run by the owner. Git history still
holds the files.

Fixed in **v0.60.16**: P1-1 (play/sideload flavours; `file_paths.xml` narrowed to the update's
cache folder; INTERNET kept in both until the Play build is tried on a device without it), P1-2
(release builds; the Play bundle signed with an upload key on `v*` tags; sideload releases still
publish on every push so the updater keeps working), P1-3 (LICENSE, `public/licenses.txt`, the
in-game screen), P1-4 (docs/PRIVACY.md, docs/STORE.md with the Data safety and IARC answers, the
first-launch warning; no gore toggle yet), P1-6 (scout car; the store name search is still to
do), P1-7 (Capacitor pinned at 9.1.x). P1-5 researched, see docs/STORE.md: **the MiniMax H3
licence excludes the US, EU, UK and South Korea, outputs included**: an owner decision before a
release there.

Fixed in **v0.60.17**: P2-P3 (motion blur off by default on touch, 1.25x pixel ratio, battery
saver, auto quality; the half-float targets stay, since they hold the scene before tone
mapping), P2-P7 (tested with `WEBGL_lose_context`), P2-P8 (vendor chunk, a static loading
screen).

Fixed in **v0.60.18**: P2-P4 (`src/dispose.js`: models freed on removal; the real leak was the
soldier box cache keyed on random sizes, now rounded: GPU geometries over 4 restarted battles
366→700 before, 371→411 and levelling off after), P2-P5 (voice cap 40/80, shared filter
buses, no panner when centred, engines at 10 Hz), P2-P6 in part (particle upload ranges, the
O(n²) officer check, ragdoll allocation, 6 solver iterations on touch). Still open from P2-P6:
the per-update `.filter()` calls, animateSoldier's allocations, prop raycast culling, staggered
far-soldier updates, the active-ragdoll cap.

Fixed in **v0.60.19**: P2-P2 (`src/lightpool.js`: 4 pooled point lights, 2 on Low quality or
battery saver, handed each frame to the strongest emitters by intensity × reach / distance; the
draw sees 4 lights instead of 20, a night screenshot before and after looks the same), P2-P1
in part (each soldier's kit is merged into its body parts with vertex colours, the parts keep
their boxes for raycasts: about 11 meshes a soldier instead of 38; 30 attackers 1,546 → 735
draw calls, plus 21 corpses 1,830 → 871; settled corpses stop updating their matrices). Still
open from P2-P1: one mesh or a skinned mesh per soldier, batching the corpses, a far LOD.

Fixed in **v0.60.20**: P2-UX-5 (back from an end screen goes to the battle's list; the
sub-screens were already done with P0-5), P2-UX-6 (no text under 12 px, one-line nest cards on
small phones, SCORE label), P2-UX-7 (safe-area insets on `#top`, `#stations`, `#feed`, the mini
map; no native-insets fallback, as Android's WebView has `env()`), P2-UX-9 (damage-direction
arc from `game.screenBearing()`, LOW BELT, longer markers and a ringed kill marker), P2-UX-10 in
part (health number and stripes, LOW BELT text, kill marker shape; nest states already had
text). Also the light budget of 2 now hides the spare lights, so the shader really has 2.
Still to do: P2-UX-3, UX-4, UX-8, UX-11, and a colour-blind palette.

Fixed in **v0.60.21**: P2-UX-3 (an arc of fixed slots round FIRE, SIGHTS at about 55% height on a
360 px screen; FLARE greyed by day; the big map is a centred modal that holds the battle on
screens under 500 px tall; button see-through option), P2-UX-4 (`src/hints.js`: seven one-time
hints with a pulsing button, reset from Options), P2-UX-8 (effects / voices / ambience buses in
audio.js, vibration, left-handed, button size and see-through, screen shake, reduce flashing,
blood and wounds, caption size; DONE sticky, lists fit, bigger touch controls; pause volume and
OPTIONS, two-tap RESTART / QUIT in campaign; 48 × 48 pause button), P2-UX-10 (colour-blind
palette; overrun nests crossed out on the mini map), P2-UX-11 (portrait play from 600 px wide,
with a horizontal field of view held at about 70°; a narrow-window layout; a new rotate prompt
on phones; tested in a browser at tablet, phone and split-screen sizes, not on an Android 16
device). Found on the way: tapping II on a touch screen didn't pause (the aiming handler
cancelled the tap), now fixed. With this every P2 item is done except the parts of P2-P1 and
P2-P6 listed above.

Fixed in **v0.60.22**: P3-4 (`src/storage.js`: every `localStorage` call goes through a wrapper
with an in-memory fallback; options carry a version, are converted once and saved, and are
checked key by key against DEFAULTS; bad map, weather and time of day fall back; campaign
progress is a set of won mission ids, converted from the old per-position counts once, so
missions can be inserted or reordered), P3-5 (dropped weapons are hit-tested at their world
position; the artillery bank is capped at 6: the reload still stops at 3, but supply drops and
wave wins may bank above it, which was the intended reward; the per-frame clone was already
gone with P2-P6), P3-6 (ESLint with the recommended rules, 18 findings fixed, all unused code;
Vitest tests for storage, options and campaign progress; a check job on every push and pull
request: lint, test, build; the Android build only for pull requests, manual runs, the default
branch and `v*` tags, after the check; actions pinned to commit SHAs; `window.__game` only in
dev or a `VITE_DEBUG=1` build), P3-7 in part (`ARCADE_DEFAULTS` kept once in options.js,
`src/materials.js` in place of seven copies of the material factory, `SOUND_SPEED` for the
35 sound delays; the per-sound falloff curves differ on purpose and stay), P3-8 (a red stars
option, off by default for Lithuanian, Latvian and Ukrainian language or region settings;
`dataExtractionRules` and `fullBackupContent` so backups keep the WebView's saved data and
preferences). P3-2 and P3-3 were done in v0.60.15.

Fixed in **v0.60.23**: the rest of P3-7. `game.systems` lists the battle's 20 subsystems; each
has `update(dt)` and those with `reset()` are reset for a new battle, in place of the
hand-written calls in `update()` and `reset()` (the classes that only had `clear()` or `place()`
gained a `reset()`). There is no `dispose()` in the list: the game object lives as long as the
page, and map changes rebuild what they need in `loadMap()`. Enemy AI (`src/enemyai.js`, 890
lines), the waves (`src/waves.js`) and the artillery (`src/artillery.js`) are out of game.js,
which is down from 3,150 lines to about 1,600; `update()` from 440 lines to 300, with the wave
flow, the battery reload and the shells now methods of their own. They stay methods of `Game`
(mixed into its prototype, with a check that no name is defined twice), so `this` is the same;
the shared constants are in `src/rules.js` and the scratch vectors in `src/scratch.js` (the
same objects for every file, as before). The wave difficulty (`src/difficulty.js`) and the
radio's cue matching, repeat rules and clock call-outs (`src/radiocues.js`) are pure functions
with tests (30 tests in all). Checked by running four seeded battles (open field, arcade HELL,
a campaign mission, the ship), 18,000 frames, with a fake clock: with the old update order
restored the new code gives exactly the same results as v0.60.22. The release build updates
the subsystems together after the rest of the frame instead of at four places in it, which
only shifts the random sequence. With this every P3 item is done.
 — Do first (legal exposure, security, crashes, battery)

| ID | Item | Angle | Size | Where |
|---|---|---|---|---|
| P0-1 ✔ | **Old BBC Sound Effects and a YouTube clip are still being distributed.** The repo is public; 49 release APKs (v0.48.1–v0.60.3) contain them, and the files are in git history. BBC RemArc licence is personal/educational/research only. → Delete those releases (or all pre-store releases); make the repo private or rewrite history (`git filter-repo`) and ask GitHub to purge cached refs; keep a dated record. Consider trimming the BBC/YouTube lines from the CHANGELOG shown in-game. | ⚖ Legal | S (owner decision) | GitHub releases, git history, CHANGELOG.md:79-91, 454-460 |
| P0-2 ✔ | **The APK signing key can be read by fork pull requests.** With no `ANDROID_DEBUG_KEYSTORE_B64` secret (fork PRs never get secrets), the workflow restores the key from the Actions cache onto a runner executing the PR's code; the password is hard-coded `android`. Whoever has the key can sign APKs that install over players' copies. Cache eviction after 7 days unused also silently changes the key and breaks updates. → Require the secret and fail without it; never cache the key; don't sign on `pull_request`. | Software / Android | S | .github/workflows/android.yml:36-75; android/app/build.gradle:28-35 |
| P0-3 ✔ | **All 723 recordings are decoded into ~312–340 MB of RAM at the first START.** Likely to kill the WebView renderer on 3–4 GB phones, and Capacitor crashes the app when the renderer dies. Big CPU spike at start. → Load per map / faction / weather and on demand; decode effects mono (and long loops at a lower rate or stream them); cap concurrent decodes; use `Promise.allSettled` (see P3-2); register an `onRenderProcessGone` handler that reloads. | Android / Software / Game | M | src/audio.js:60-85, 138 (`_trim` copies) |
| P0-4 ✔ | **Battery: the game never idles.** `frame()` renders every display refresh (90/120 Hz on many phones) with no cap, including the full depth-of-field pass in menus and on the pause screen; the whole simulation keeps running behind the end-of-battle screen; the AudioContext is never suspended (only some loops are muted, and engines keep playing on pause); `FLAG_KEEP_SCREEN_ON` is set for the app's whole life. → Cap play at 60 fps; menus ≤ 30 fps without DOF; pause = render once and stop; stop updates once the death cam ends; `ctx.suspend()`/`resume()` on pause, menus and background (and resume after interruptions); keep the screen on only during a battle. | Game / Android | M | src/main.js:597-625, 211-220, 498; src/audio.js:180; MainActivity.java:16 |
| P0-5 ✔ | **The Android back button doesn't work.** Back is handled through browser `history`/`popstate`, which a Capacitor app never receives, so back in a battle or a menu leaves the app instead of pausing or stepping back. → Add `@capacitor/app`, `App.addListener('backButton', …)` routed to each screen's BACK, `exitApp()` only from the home page. | Android / UX | S | src/main.js:186-202, 477-497 |

## P1 — Before publishing to Google Play

| ID | Item | Angle | Size | Where |
|---|---|---|---|---|
| P1-1 ✔ | **The self-updater will get the app rejected.** It downloads APKs from GitHub and installs them, with the restricted `REQUEST_INSTALL_PACKAGES` permission (Play's Device and Network Abuse policy). → A Play build flavour without the plugin, permission, button and startup check; keep the updater only in the sideload build. Narrow `file_paths.xml` (`external-path "."`). | Android / Legal | M | src/updater.js; AppUpdaterPlugin.java; AndroidManifest.xml:45; main.js:482 |
| P1-2 ✔ | **Only debug builds exist.** CI builds `assembleDebug` (debuggable, inspectable WebView) for every player; no release signing, no AAB; every push to the default branch publishes a release. → Release signing from secrets, `bundleRelease` for Play (Play App Signing), publish on tags only. | Android / Software | M | android.yml:95-127; app/build.gradle |
| P1-3 | **No open-source licence notices.** three.js, cannon-es, Capacitor (MIT) and AndroidX (Apache-2.0) need their notices shipped; only three's header survives in the bundle. → An "Open-source licences" screen or file. State all-rights-reserved in a LICENSE file since the repo is public. | ⚖ Legal | S | — |
| P1-4 | **Store paperwork:** a privacy policy (required for every app) and the Data safety form (likely "no data collected" once the updater is gone; then drop `INTERNET` if nothing else needs it); IARC questionnaire answered honestly (blood, dismemberment, burning, dogs shot → likely PEGI 18 / ESRB M); target audience 18+, not Families; a photosensitivity warning at first launch and in the listing. Consider a gore/blood toggle and a reduce-flashing option (see P2-UX-8). | ⚖ Legal / UX | S–M | src/blood.js; game.js gib; weather.js:272 lightning |
| P1-5 | **Verify the AI model licences** for the generated audio: the MiniMax model (and the int8-pruned third-party copy) and the Qwen text encoder; confirm commercial distribution is allowed; keep prompts/workflows privately as provenance. Metadata is already stripped from all shipped files (checked). | ⚖ Legal | S (research) | public/sfx/CREDITS.txt |
| P1-6 | **"Jeep" is a live Stellantis trademark** used in UI text, a voice line ("Enemy jeep!") and file names. → Rename to "scout car" / "light vehicle" in player-facing text (re-record or drop the shout). Search stores and trademark registers for the game's name before launch; align the app label ("Machine Gunner") with the store title. | ⚖ Legal | S–M | index.html:57,65; shout_jeep*.mp3; strings.xml |
| P1-7 ✔ | **Capacitor CLI 8.6 vs core/android 9.1.** `cap sync` in CI runs the v8 CLI on a v9 project. → Align to 9.x and pin. | Software / Android | S | package.json |

## P2 — Performance (frame rate and battery during battle)

| ID | Item | Angle | Size | Where |
|---|---|---|---|---|
| P2-P1 ✔ | **1,700–3,100 draw calls per frame.** Each soldier is 35–39 separate meshes; up to 64 (100 arcade) attackers + 28 corpses + crews. → Merge each soldier's parts into a few vertex-coloured meshes (≈ 11), or one skinned / batched mesh; merge frozen corpses into a static batch with `matrixAutoUpdate=false`; a single-mesh LOD past ~70 m. Biggest frame-rate win. | Game | L | src/soldier.js:223, 858; game.js:58, 325, 1364 |
| P2-P2 ✔ | **24 lights** evaluated per pixel even at intensity 0. → A pool of 3–4 point lights handed to the most important emitters each frame; glow sprites for the rest; constant count (no shader recompiles). | Game | M | boomlight.js, housefire.js, weather.js:122, searchlights.js, game.js:138/211, gun.js:138 |
| P2-P3 | **Desktop-grade defaults on phones**: quality High, DOF and motion blur on (10-tap blur loop), half-float targets, pixel ratio 1.5. → Low / no motion blur by default on touch, RGBA8 targets, pixel ratio 1.0–1.25, adaptive quality stepping down on sustained slow frames; a "battery saver" option. | Game / Android | M | options.js DEFAULTS; dof.js; main.js:20, 273-284 |
| P2-P4 | **GPU memory leaks across battles**: vehicles, fighters, paratroop planes, gliders, dogs and objective materials create geometry/materials per instance and never `dispose()`. → Shared caches (as soldier.js does) or a `disposeTree()` helper called from every remove. | Software | M | vehicles.js:23-36,103,1142; airsupport.js:103-147; paras.js:73-91; gliders.js:33-155; dogs.js:33-259; objective.js:329 |
| P2-P5 | **Audio node churn** (~200+ nodes/s in heavy fire, each with filter + panner) and engine automation every frame. → A few persistent panner/filter buses, a voice cap, `engine.set` at ~10 Hz. | Game | M | audio.js:404-432, 820; stations.js:510 |
| P2-P6 | **Per-frame garbage and wasted work**: allocations in `animateSoldier`, ~20 `.filter()` per update, sky matrices, house-fire sorting, per-bullet closures; particle pools re-upload full buffers every frame even when empty; per-bullet raycasts against every prop (no spatial culling); an O(n²) officer check; far soldiers animated at full rate; physics 10 iterations, ragdolls awake up to 14 s. → Scratch objects, swap-remove, ring buffers, `addUpdateRange`, a coarse grid for props, staggered far-entity updates, 5–6 iterations and ≤ 10 active ragdolls on mobile. | Game | M | soldier.js:489, 849; game.js:1150-1205, 1727, 2682-3055; particles.js:20-55; sky.js:343; housefire.js:114 |
| P2-P7 | **WebGL context loss isn't handled** (the DOF targets and minimap aren't rebuilt) → black screen after a background stint on low-memory phones. → Pause on `webglcontextlost`, rebuild on restore; test with `WEBGL_lose_context`. | Android | S | main.js / dof.js |
| P2-P8 | Bundle is one 2.5 MB chunk and the page shows nothing until it runs. → Vendor chunk for three.js; a static title / spinner in index.html. | Android / UX | S | vite.config.js; index.html |

## P2 — Usability (mobile UX)

| ID | Item | Size | Where |
|---|---|---|---|
| P2-UX-1 ✔ | **The update notice covers OPTIONS and HOW TO PLAY** on the home page (taps go to the notice). → Its own row under the menu, or a top corner. (Goes away in the Play build, P1-1.) | S | style.css `#update` |
| P2-UX-2 ✔ | **Radio captions run under the AIR button** and cover the gun and near field; no history. → Left side above the ammo count, ≤ 38% wide, above the buttons; caption size option; longer hold. | S | style.css `#radio` |
| P2-UX-3 | **Controls and mini map cover the right third of the field**; SIGHTS/ARTY sit on the horizon; the enlarged map runs under ARTY/RELOAD and is 2 px from it. → An arc around the bottom-right corner below ~55% height, fixed slots (FLARE disabled rather than hidden), the big map opening left or as a pausing modal, button opacity option. | M | style.css `#controls`, `#minimap` |
| P2-UX-4 | **No onboarding.** → One-time contextual hints in the first mission (drag to aim, bursts and heat, reload, switching nests, ARTY/AIR when first ready), pulsing the button. | M | main.js:183; game.js |
| P2-UX-5 | **Menu back navigation**: no history entry for sub-screens (back exits from Options/Arcade/Campaign); back after a battle skips the battles list. Fold into P0-5. | S | main.js:393, 477-485 |
| P2-UX-6 | **Text too small at 360 dp** (9–11 px on nest cards, radio header, mission cards, feed); score unlabeled. → Nothing under 12 px; one line per nest card; "SCORE" label. | S | style.css `@media (max-height:420px)` |
| P2-UX-7 | **Safe areas ignored at the top**: health bar and pause button use fixed offsets, so a punch-hole camera can cover them. → `calc(… + env(safe-area-inset-*))`; pass native insets as a fallback for older WebViews. | S | style.css `#top`, `#stations` |
| P2-UX-8 | **Settings gaps**: separate volumes (effects, voices/radio, ambience), screen shake off, haptics off, reduce flashing, gore off (P1-4), left-handed layout, button size/opacity, caption size, battery saver (P2-P3). Options page: DONE below the fold at 360 dp, truncated map name, tiny slider thumbs. Pause: add volume and an OPTIONS entry; confirm RESTART / QUIT in campaign; 48×48 pause button. | M | options.js; index.html `#options`, `#pause` |
| P2-UX-9 | **Feedback**: no damage direction (just a red vignette) → a red arc toward the attacker; no warning before the belt runs dry → "LOW BELT" at 40; hit marker 0.12 s → ~0.2 s and a distinct kill glyph. | S–M | game.js:1675-1686; main.js:120 |
| P2-UX-10 | **Colour alone carries meaning** (health bars, low ammo, nest states, kill marker). → Add text, shape or pattern; a colour-blind palette. | S | main.js:30-82; style.css |
| P2-UX-11 | Android 16 ignores the landscape lock on tablets and foldables (≥ 600 dp). → Test and lay out for portrait / resizable windows there; nicer rotate prompt on the web build. | M | AndroidManifest.xml:16; game.js:3114 |

## P3 — Bugs and code health

| ID | Item | Angle | Size | Where |
|---|---|---|---|---|
| P3-1 ✔ | **The "won" screen can appear after you leave the battle**: a 2.5 s `setTimeout` with no state check shows it over the menu or the next battle. → Keep the timer id, clear it in `toMenu()`/`start()`, guard on `running && game.won`. | Software | S | src/main.js:130, 141 |
| P3-2 ✔ | **One bad file silences a whole sound set** (`Promise.all` + one catch, no log). → `allSettled`, keep what loaded, warn. | Software | S | audio.js:79-85 |
| P3-3 ✔ | **A radio clip carries over into a restarted battle.** → `audio.voStop()` in `radio.reset()`. | Software | S | radio.js:20-24 |
| P3-4 ✔ | **Saved data isn't robust**: unguarded `localStorage` (can break start-up or game over), the options migration runs outside its `try` and isn't saved, no schema version, campaign progress stored by position (inserting a mission shifts unlocks). → A safe storage wrapper, versioned migrations, validation against DEFAULTS, completed mission ids. | Software | M | options.js:21-28; main.js:125,175; game.js:1704; campaign.js:716-749 |
| P3-5 ✔ | Dropped weapons can't be hit (local positions tested as world positions); artillery can bank above the 3-strike cap at wave end (decide if intended); a Vector3 clone per frame per weapon link. | Game | S | game.js:1180-1185, 2626; soldier.js:759, 849 |
| P3-6 ✔ | **Tooling**: no lint, no tests, CI runs the 10-minute Android build on every push to every branch and nothing else; actions pinned to tags, not SHAs; `window.__game` exposed in production. → ESLint, Vitest for the pure modules (campaign progress, options migration, difficulty, radio cue picking), a fast web-only check job, build Android only on the default branch / tags. | Software | M | .github/workflows; package.json |
| P3-7 ✔ | **Architecture**: game.js is 3,100 lines (`update` ~440, `updateEnemy` ~470); `reset()` hand-pokes every subsystem (the root of P2-P4 and P3-3). → A `systems[]` list with `update/reset/dispose`; split enemy AI, waves and artillery out. Duplicated `ARCADE_DEFAULTS`, the material factory copied into ~7 files, repeated audio distance constants. | Software | L | src/game.js |
| P3-8 ✔ | Low legal items: Soviet red stars on helmets (restricted in Lithuania, Latvia, Ukraine; option to hide or region-gate); no restricted Nazi symbols found; historical names (Sherman, Tiger, Pegasus Bridge, Rommel) are low risk; `allowBackup` without `dataExtractionRules`. | ⚖ Legal / Android | S | soldier.js:127, 295, 311 |

---

## Suggested order

1. **This week (owner + small fixes):** P0-1 (decide on releases/history), P0-2, P0-5, P0-4, P3-1, P3-2, P3-3, P2-UX-1, P2-UX-2.
2. **Next:** P0-3 (audio memory), P2-P3 (mobile defaults + battery saver), P2-P4 (leaks), P2-P7.
3. **Store readiness:** P1-1 … P1-7 together as a "Play build" milestone.
4. **Frame rate:** P2-P1 (soldier batching), P2-P2 (light pool), P2-P5, P2-P6 — measure draw calls and frame time before and after each.
5. **Polish:** the rest of the UX list (onboarding, controls layout, settings, feedback, accessibility), then P3-4 … P3-8.

Already in good shape (no action): no shadow maps; MSAA off and pixel ratio capped on touch; corpses, wrecks, fires and loose weapons capped; particles, casings and blood instanced; mini map at 20 Hz; cue sheets match the files on disk exactly; every recording credited; no data collection, ads or purchases; no restricted Nazi symbols; app already pauses when backgrounded; touch targets mostly ≥ 48 dp (FIRE 100×100).
