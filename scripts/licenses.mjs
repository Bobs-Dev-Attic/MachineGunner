// Writes public/licenses.txt: the notices of the open-source software shipped in the game and in
// the Android app. Run it (node scripts/licenses.mjs) after adding or upgrading a dependency.
import { readFileSync, writeFileSync } from 'node:fs';

const pkg = (name) => JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8'));
const text = (path) => readFileSync(path, 'utf8').trim();
const part = (title, body) => `${'='.repeat(78)}\n${title}\n${'='.repeat(78)}\n\n${body}\n`;

const out = [
  'Machine Gunner: Hold the Line uses the following open-source software. Their licences and',
  'copyright notices follow. The game itself, its code, art and recordings are not open source',
  '(see LICENSE in the repository).',
  '',
  'The game\'s sound effects and radio voices are machine-generated (AI) audio, made with',
  'MiniMax H3 (MiniMax H3 Community License Agreement).',
  '',
];
// JavaScript, bundled into the game.
for (const name of ['three', 'cannon-es', '@capacitor/core', '@capacitor/android', '@capacitor/app']) {
  const p = pkg(name);
  out.push(part(`${name} ${p.version} (${p.license})${p.homepage ? ` · ${p.homepage}` : ''}`, text(`node_modules/${name}/LICENSE`)));
}
// The Android app's libraries (Gradle), all under the Apache License 2.0.
const apache = text('node_modules/elementtree/LICENSE.txt');
out.push(part('Android libraries (Apache License 2.0)', [
  'AndroidX (Android Jetpack) libraries: appcompat, core, core-splashscreen, activity, fragment,',
  'coordinatorlayout, webkit and the AndroidX libraries they depend on. Copyright The Android Open',
  'Source Project. https://developer.android.com/jetpack/androidx',
  '',
  'Kotlin standard library. Copyright JetBrains s.r.o. and Kotlin Programming Language',
  'contributors. https://kotlinlang.org',
  '',
  apache.slice(0, apache.indexOf('END OF TERMS AND CONDITIONS') + 'END OF TERMS AND CONDITIONS'.length),
].join('\n')));
writeFileSync('public/licenses.txt', out.join('\n'));
console.log('public/licenses.txt written');
