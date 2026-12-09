// The radio's choices that don't depend on the game: which recorded cues fit a call, how often
// a cue may come up again, and how a position is called out. Pure, so they can be tested
// (test/radiocues.test.js); radio.js applies them.

const CLOCK = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];

/**
 * The cues for `event` that are loaded (`loaded(file)`) and fit `want`: a range in yards, a
 * callsign in the file name, or one file by name.
 */
export function matchCues(cues, event, want = {}, loaded = () => true) {
  let opts = cues.filter((c) => c.event === event && loaded(c.file));
  if (want.yards != null) opts = opts.filter((c) => c.yards === want.yards);
  if (want.sign) opts = opts.filter((c) => c.file.includes('_' + want.sign));
  if (want.file) opts = opts.filter((c) => c.file === want.file);
  return opts;
}

/**
 * How a cue may repeat, from the sheet's "repeat" and "note" columns: `oncePerWave`, `every`
 * (at most once in so many seconds, or 0), and `minor` (skipped if any other line is on air).
 */
export function repeatRule(c) {
  const rep = String(c.repeat || '');
  const every = /every (\d+)/.exec(rep);
  return { oncePerWave: /once per wave/.test(rep), every: every ? +every[1] : 0, minor: /Skip if any other/.test(c.note || '') };
}

/**
 * "ten o'clock, 180 yards": bearing and range of a point `dx`, `dz` metres from the gun, whose
 * twelve o'clock is `facing` radians round. The Commonwealth and the Americans range in yards;
 * the Red Army and the French in metres.
 */
export function clockCall(dx, dz, facing = 0, kit = 'us') {
  const a = Math.atan2(dx, -dz) + facing;
  const h = ((Math.round(a / (Math.PI / 6)) % 12) + 12) % 12;
  const m = Math.hypot(dx, dz);
  const yards = !['soviet', 'french'].includes(kit);
  const d = Math.max(10, Math.round((yards ? m * 1.094 : m) / 10) * 10);
  return `${CLOCK[h]} o'clock, ${d} ${yards ? 'yards' : 'metres'}`;
}
