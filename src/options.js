// Player options, saved on the device. Older single-key settings are carried over once.

const KEY = 'mg_opts';

export const DEFAULTS = {
  // Endless and arcade battles
  map: 'fields', weather: 'random', tod: 'random', fog: 'auto', dogs: true, squad: true, artyReload: 60, airReload: 120, flareReload: 40,
  // Arcade mode
  arcadeLevel: 'normal',
  arcade: { infAmmo: true, noHeat: true, fastReload: true, infArty: true, infFlares: true, regen: true },
  // Controls and sound
  sens: 1, invert: false, volume: 1,
  // Graphics
  quality: 'high', clouds: true, glare: true, minimap: true, dof: true, motionBlur: true,
};

export function loadOptions() {
  let o = null;
  try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* corrupt */ }
  if (!o) {
    // First run with this version: take over the old separate settings.
    const ls = (k) => localStorage.getItem(k);
    o = {};
    if (ls('mg_map')) o.map = ls('mg_map');
    if (ls('mg_wx')) o.weather = ls('mg_wx');
    if (ls('mg_night') === '1') o.tod = 'night';
    if (ls('mg_sens')) o.sens = +ls('mg_sens');
    if (ls('mg_inv')) o.invert = ls('mg_inv') === '1';
  }
  return { ...DEFAULTS, ...o, arcade: { ...DEFAULTS.arcade, ...(o.arcade || {}) } };
}

export function saveOptions(o) { localStorage.setItem(KEY, JSON.stringify(o)); }
