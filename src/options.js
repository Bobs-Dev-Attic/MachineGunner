// Player options, saved on the device. Older single-key settings are carried over once.
import { getItem, getJSON, setJSON } from './storage.js';

const KEY = 'mg_opts';
// Phones and tablets start without motion blur (its 10-tap blur is the costliest pass).
const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** The device's region, from its language settings (en-LT, lt-LT, uk-UA, ...). */
function restrictedRegion() {
  try {
    const langs = (typeof navigator !== 'undefined' && (navigator.languages || [navigator.language])) || [];
    return langs.some((l) => /^(lt|lv|uk)\b|-(LT|LV|UA)\b/i.test(l || ''));
  } catch { return false; }
}

/** The device is set to French (fr, fr-FR, fr-CA, ...). */
export function frenchLocale() {
  try {
    const langs = (typeof navigator !== 'undefined' && (navigator.languages || [navigator.language])) || [];
    return langs.length > 0 && /^fr\b/i.test(langs[0] || '');
  } catch { return false; }
}

/** The arcade rules, all on by default (game.js re-exports this). */
export const ARCADE_DEFAULTS = { infAmmo: true, noHeat: true, fastReload: true, infArty: true, infFlares: true, regen: true };

export const DEFAULTS = {
  // Endless and arcade battles
  map: 'fields', weather: 'random', tod: 'random', fog: 'auto', dogs: true, squad: true, artyReload: 60, airReload: 120, flareReload: 40,
  // Arcade mode
  arcadeLevel: 'normal',
  arcade: { ...ARCADE_DEFAULTS },
  // Controls and sound
  sens: 1, invert: false, volume: 1, vfx: 1, vvo: 1, vamb: 1, haptics: true, lefty: false, btnSize: 1, btnAlpha: 1,
  // Comfort: screen shake, reduce flashing, blood and wounds, colour-blind palette, caption size (0 = no captions)
  shake: true, calm: false, gore: true, cb: false, caption: 1,
  // Before a battle you pick: its history and a fly-over (src/intro.js).
  intro: true,
  // Soviet red stars: off by default where the symbol is restricted by law (Lithuania, Latvia, Ukraine).
  stars: !restrictedRegion(),
  // Graphics
  quality: 'high', clouds: true, glare: true, minimap: true, dof: true, motionBlur: !touch,
  // Battery saver: 30 frames a second in battle, no blur passes, a lower resolution.
  // Auto quality: steps the picture down while the game can't keep up (see main.js).
  batterySaver: false, autoQuality: true,
};

/** Options are saved with a version; each step up converts the one before. */
export const OPTIONS_VERSION = 2;

/**
 * Keep what's valid: every key of `defaults` takes the saved value if it has the same type
 * (and, for a number, is finite), else the default. Keys the game no longer knows are dropped.
 */
export function validate(saved, defaults = DEFAULTS) {
  const out = {};
  for (const [k, d] of Object.entries(defaults)) {
    const v = saved ? saved[k] : undefined;
    if (d && typeof d === 'object') out[k] = validate(v && typeof v === 'object' ? v : {}, d);
    else if (typeof v === typeof d && (typeof v !== 'number' || Number.isFinite(v))) out[k] = v;
    else if (typeof d === 'number' && typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v)) out[k] = +v; // saved from a form
    else out[k] = d;
  }
  return out;
}

/** Version 1 and before: the separate old keys (mg_map, mg_wx, ...), then an unversioned object. */
export function migrate(o, get) {
  if (!o) {
    o = {};
    if (get('mg_map')) o.map = get('mg_map');
    if (get('mg_wx')) o.weather = get('mg_wx');
    if (get('mg_night') === '1') o.tod = 'night';
    if (get('mg_sens')) o.sens = +get('mg_sens');
    if (get('mg_inv')) o.invert = get('mg_inv') === '1';
  }
  return { ...o, v: OPTIONS_VERSION };
}

export function loadOptions() {
  let o = getJSON(KEY);
  if (o && typeof o !== 'object') o = null;
  const fresh = !o || o.v !== OPTIONS_VERSION;
  if (fresh) o = migrate(o, (k) => getItem(k));
  const out = { ...validate(o), v: OPTIONS_VERSION };
  if (fresh) saveOptions(out); // converted once, not on every start
  return out;
}

export function saveOptions(o) { setJSON(KEY, { ...o, v: OPTIONS_VERSION }); }
