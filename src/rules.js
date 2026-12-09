// Game rules and tuning shared by game.js and the modules split from it (waves, artillery, enemy AI).
/** Arcade: strikes ready at the start (and the most the battery holds); one more every 4 s. */
export const ARCADE_ARTY = 5;
export const ARTY_HELD = 3;
// The reload timer stops at ARTY_HELD, but winning a wave or a supply drop is a reward on top
// of that (intended), up to ARTY_BANK, so a long endless run can't pile up strikes.
export const ARTY_BANK = 6;
export const FLARES_HELD = 3;        // flares in hand at most

export const FIRE_RATE = 14;        // rounds per second
export const BELT = 250;
export const RELOAD_TIME = 3.2;
export const RELOAD_LOADER = 1.9;   // with a loader feeding the new belt
export const SWITCH_TIME = 1.1;
export const HEAT_PER_SHOT = 0.0105;
export const COOL_RATE = 0.24;

export const MAX_CORPSES = 28;
export const YAW_LIMIT = 1.75, PITCH_MIN = -0.38, PITCH_MAX = 0.6;
// How much of what hits a nest gets through, by how it is built (terrain.js NEST).
export const NEST_GUARD = { hasty: 1.25, deep: 0.8, pit: 0.85, wall: 0.95 };
export const JUMP_TIME = 0.55;
// How readily each way of crossing the ground makes for cover (personality.js: gait).
export const COVER_GAIT = { hopper: 0.9, creep: 0.75, bound: 0.6, weave: 0.45, straight: 0.12 };
export const MAX_FIRES = 26;
