// Saved data on the device, made safe. localStorage can throw: disabled by the browser or a
// policy, full, or in a private window that refuses writes. None of that may stop the game
// starting or a battle ending, so every read and write goes through here. A key that can't be
// stored is kept in memory for the session instead.

const mem = new Map();

function ls() { try { return window.localStorage; } catch { return null; } }

/** The stored string for `key`, or `fallback` if there's none or it can't be read. */
export function getItem(key, fallback = null) {
  try { const v = ls()?.getItem(key); if (v != null) return v; } catch { /* unreadable */ }
  return mem.has(key) ? mem.get(key) : fallback;
}

/** Store `value` (a string, or turned into one). Returns false if it only went to memory. */
export function setItem(key, value) {
  const v = String(value);
  mem.set(key, v);
  try { ls()?.setItem(key, v); return true; } catch { return false; }
}

/** Parsed JSON, or `fallback` if it's missing or corrupt. */
export function getJSON(key, fallback = null) {
  const s = getItem(key);
  if (s == null) return fallback;
  try { return JSON.parse(s); } catch { return fallback; }
}

export function setJSON(key, value) { return setItem(key, JSON.stringify(value)); }

/** A number (a best score, say); `fallback` if missing or not a finite number. */
export function getNumber(key, fallback = 0) {
  const s = getItem(key);
  const n = s == null ? NaN : Number(s);
  return Number.isFinite(n) ? n : fallback;
}
