import { describe, it, expect } from 'vitest';
import { matchCues, repeatRule, clockCall } from '../src/radiocues.js';

const cues = [
  { event: 'range', file: 'vo_range_800_able.mp3', yards: 800 },
  { event: 'range', file: 'vo_range_400_baker.mp3', yards: 400 },
  { event: 'range', file: 'vo_range_400_able.mp3', yards: 400 },
  { event: 'reload', file: 'vo_reload_able.mp3', repeat: 'every 20 s', note: 'Skip if any other radio line is playing' },
  { event: 'wave', file: 'vo_wave.mp3', repeat: 'once per wave' },
];

describe('matchCues', () => {
  it('filters by event, range, callsign and file', () => {
    expect(matchCues(cues, 'range').length).toBe(3);
    expect(matchCues(cues, 'range', { yards: 400 }).map((c) => c.file)).toEqual(['vo_range_400_baker.mp3', 'vo_range_400_able.mp3']);
    expect(matchCues(cues, 'range', { yards: 400, sign: 'able' }).map((c) => c.file)).toEqual(['vo_range_400_able.mp3']);
    expect(matchCues(cues, 'range', { file: 'vo_range_800_able.mp3' }).length).toBe(1);
    expect(matchCues(cues, 'nothing').length).toBe(0);
  });
  it('skips cues that are not loaded', () => {
    expect(matchCues(cues, 'range', {}, (f) => f.includes('baker')).length).toBe(1);
  });
});

describe('repeatRule', () => {
  it('reads the sheet', () => {
    expect(repeatRule(cues[3])).toEqual({ oncePerWave: false, every: 20, minor: true });
    expect(repeatRule(cues[4])).toEqual({ oncePerWave: true, every: 0, minor: false });
    expect(repeatRule(cues[0])).toEqual({ oncePerWave: false, every: 0, minor: false });
  });
});

describe('clockCall', () => {
  it('calls bearing and range from the gun', () => {
    expect(clockCall(0, -100)).toBe("twelve o'clock, 110 yards");
    expect(clockCall(100, 0)).toBe("three o'clock, 110 yards");
    expect(clockCall(-100, 0)).toBe("nine o'clock, 110 yards");
    expect(clockCall(0, -100, 0, 'soviet')).toBe("twelve o'clock, 100 metres");
    expect(clockCall(0, -2)).toBe("twelve o'clock, 10 yards");
  });
  it('turns with the nest', () => {
    expect(clockCall(0, -100, Math.PI / 2)).toBe("three o'clock, 110 yards");
  });
});
