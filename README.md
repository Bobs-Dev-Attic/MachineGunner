# Machine Gunner: Hold the Line

A low-poly, first-person WWII defense shooter for Android. You man a belt-fed machine gun
in a sandbagged nest and hold off waves of charging infantry. Killed soldiers become
physics ragdolls that tumble, slide into craters and get thrown by explosions.

Built with **Three.js** (rendering), **cannon-es** (ragdoll physics) and **Vite**, packaged
for Android with **Capacitor**. No image or audio files: the models are built from code and
the sounds are made with WebAudio.

## Gameplay
- **Drag** anywhere to aim. Dragging the FIRE button aims while you shoot.
- **Hold FIRE** to shoot (14 rounds/s). The longer you hold it, the harder the gun is to
  control: the muzzle climbs, the aim wanders, spread grows and steering gets sluggish.
  Short bursts are more accurate.
- **Barrel heat**: sustained fire heats the barrel. It glows, starts smoking (and keeps
  smoking as it cools), and locks up if it overheats.
- **250-round belts** feed visibly from the ammo box; RELOAD swaps in a fresh belt (3.2 s).
- **SIGHTS** zooms in for long-range shots. **ARTY** calls an 8-shell barrage (one charge
  per wave cleared).
- **Enemies** run, vault the wire, hop shell holes, trip, kneel or stand to shoot, dive
  flat under fire, crawl, and fire from prone. A leg hit can drop a soldier, who then
  keeps crawling forward.
  - Riflemen: accurate at range. SMG gunners: fire bursts, deadly only up close.
  - **Flamethrowers** (from wave 2): close to about 15 m and hose the nest, setting the
    sandbags alight. Body hits can rupture the fuel tanks into a fireball.
  - **Grenadiers** throw grenades; shoot the satchel to set it off. **Officers** take more hits.
- **The battlefield** has burning tank wrecks, drifting smoke and haze carried by the
  wind, fires left in fresh craters, scorched ground, flashes on the horizon, and enemy
  smoke screens covering an assault.
- **Positional movement sounds**: nearby enemies grunt and rattle their gear when they
  jump, thud when they land or dive flat, and scrape through the dirt as they crawl
  (wounded crawlers groan).

Desktop controls (for testing): mouse to aim, left click to fire, right click for sights,
R reload, F artillery, P pause.

## Development
```bash
npm install
```
```bash
npm run dev        # http://localhost:5173, also reachable from a phone on your LAN
```

## Android build
Requirements: JDK 21 and the Android SDK (API 36), or just Android Studio.
```bash
npm run android:sync   # builds the web bundle and copies it into android/
```
```bash
npm run android:open   # opens Android Studio; then Run on a device
```
```bash
npm run android:apk    # or build android/app/build/outputs/apk/debug/app-debug.apk from the CLI
```

**CI:** every push runs `.github/workflows/android.yml`, which builds the debug APK and
uploads it as the `machine-gunner-debug-apk` artifact. A pushed `v*` tag also attaches the
APK to a GitHub release.

The app runs fullscreen in landscape (immersive mode, screen kept on). See `MainActivity.java`.

## Code map
| File | Purpose |
| --- | --- |
| `src/game.js` | Game loop, gun handling, hitscan, waves, enemy AI, grenades, artillery |
| `src/soldier.js` | Low-poly soldier rig, procedural animation, `Ragdoll` (cone-twist joints) |
| `src/terrain.js` | Height function shared by the mesh, the cannon heightfield, the AI and bullet tracing |
| `src/environment.js` | Sky, lighting, sandbag nest, hedgehogs, barbed wire, trees, ruins |
| `src/particles.js` | Instanced particle pools: dirt, blood, smoke, fire, casings |
| `src/gun.js` | Machine gun model, muzzle flash |
| `src/audio.js` | Synthesised sound effects |
| `src/main.js` | Renderer, HUD, touch, mouse and keyboard input, menus |

Performance notes: settled ragdolls are frozen (their physics bodies are removed and the
meshes stay as corpses). Corpses are capped at 28. Particles use one instanced draw call
per pool, and the pixel ratio is capped at 1.5 on touch devices.
