# Machine Gunner: Hold the Line

A low-poly, first-person WWII defense shooter for Android. You man a belt-fed machine gun
in a sandbagged nest and hold off waves of charging infantry. Killed soldiers become
physics ragdolls that tumble, slide into craters and get thrown by explosions.

Built with **Three.js** (rendering), **cannon-es** (ragdoll physics) and **Vite**, packaged
for Android with **Capacitor**. No image or audio files: the models are built from code and
the sounds are made with WebAudio.

## Gameplay
- **Drag** anywhere to aim. Dragging the FIRE button aims while you shoot.
- **Hold FIRE** to shoot (14 rounds/s). Sustained fire heats the barrel. Overheat it and
  the gun locks until it cools. The spread also grows with heat.
- **250-round belts**: RELOAD (or an empty belt) starts a 3.2 s belt change.
- **SIGHTS** zooms in for long-range shots.
- **ARTY** calls an 8-shell barrage on the enemy. You get one charge per wave cleared.
- Enemy types: riflemen stop to shoot at you. **Grenadiers** rush in and throw stick
  grenades; shoot the satchel on their belt to set it off. **Officers** take more hits and
  are worth bonus points.
- Fire near enemies to **suppress** them: they crouch and their aim gets worse.
- Headshots kill in one hit. Clearing a wave restores 25 health.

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
