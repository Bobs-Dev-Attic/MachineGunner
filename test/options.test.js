import { describe, it, expect, beforeEach, vi } from 'vitest';

// Each test gets fresh modules, so the in-memory storage starts empty.
let opts, storage;
beforeEach(async () => {
  vi.resetModules();
  storage = await import('../src/storage.js');
  opts = await import('../src/options.js');
});

describe('validate', () => {
  it('keeps values of the right type and drops unknown keys', () => {
    const v = opts.validate({ sens: 1.5, invert: true, map: 'pacific', junk: 3 });
    expect(v.sens).toBe(1.5);
    expect(v.invert).toBe(true);
    expect(v.map).toBe('pacific');
    expect('junk' in v).toBe(false);
  });
  it('falls back to the default for the wrong type or a bad number', () => {
    const v = opts.validate({ sens: 'fast', volume: NaN, invert: 'yes', quality: 3 });
    expect(v.sens).toBe(opts.DEFAULTS.sens);
    expect(v.volume).toBe(opts.DEFAULTS.volume);
    expect(v.invert).toBe(opts.DEFAULTS.invert);
    expect(v.quality).toBe(opts.DEFAULTS.quality);
  });
  it('keeps caption sizes, Off (0) included', () => {
    expect(opts.validate({ caption: 0 }).caption).toBe(0);
    expect(opts.validate({ caption: '0.85' }).caption).toBe(0.85);
    expect(opts.validate({}).caption).toBe(1);
  });
  it('coerces numeric strings', () => {
    expect(opts.validate({ artyReload: '45' }).artyReload).toBe(45);
    expect(opts.validate({ artyReload: '' }).artyReload).toBe(opts.DEFAULTS.artyReload);
  });
  it('fills nested objects key by key', () => {
    const v = opts.validate({ arcade: { infAmmo: false, regen: 'no' } });
    expect(v.arcade).toEqual({ ...opts.ARCADE_DEFAULTS, infAmmo: false });
    expect(opts.validate({ arcade: 'off' }).arcade).toEqual(opts.ARCADE_DEFAULTS);
  });
  it('copes with nothing saved', () => {
    expect(opts.validate(null)).toEqual(opts.DEFAULTS);
  });
});

describe('migrate', () => {
  it('reads the old single keys when there is no saved object', () => {
    const old = { mg_map: 'winter', mg_wx: 'rain', mg_night: '1', mg_sens: '1.8', mg_inv: '1' };
    const o = opts.migrate(null, (k) => old[k] ?? null);
    expect(o).toMatchObject({ map: 'winter', weather: 'rain', tod: 'night', sens: 1.8, invert: true, v: opts.OPTIONS_VERSION });
  });
  it('stamps an unversioned object without touching it', () => {
    expect(opts.migrate({ sens: 2 }, () => null)).toEqual({ sens: 2, v: opts.OPTIONS_VERSION });
  });
});

describe('loadOptions', () => {
  it('converts once and saves the result', () => {
    storage.setItem('mg_sens', '0.7');
    const o = opts.loadOptions();
    expect(o.sens).toBe(0.7);
    expect(storage.getJSON('mg_opts').v).toBe(opts.OPTIONS_VERSION);
  });
  it('survives a corrupt save', () => {
    storage.setItem('mg_opts', '{not json');
    expect(opts.loadOptions().sens).toBe(opts.DEFAULTS.sens);
    storage.setItem('mg_opts', '42');
    expect(opts.loadOptions().quality).toBe(opts.DEFAULTS.quality);
  });
  it('round-trips a save', () => {
    opts.saveOptions({ ...opts.DEFAULTS, volume: 0.3 });
    expect(opts.loadOptions().volume).toBe(0.3);
  });
});
