import { describe, it, expect } from 'vitest';
import { waveDifficulty, ARCADE_LEVELS } from '../src/difficulty.js';

describe('waveDifficulty', () => {
  it('starts with a probing attack of 30 men and no armour', () => {
    const D = waveDifficulty(1);
    expect(D.tier).toBe('Probing attack');
    expect(D.men).toBe(30);
    expect(D.tanks).toBe(0);
    expect(D.mortars).toBe(0);
  });
  it('ramps every wave and respects its caps', () => {
    let last = waveDifficulty(1);
    for (let w = 2; w <= 30; w++) {
      const D = waveDifficulty(w);
      expect(D.men).toBeGreaterThanOrEqual(last.men);
      expect(D.men).toBeLessThanOrEqual(90);
      expect(D.maxAlive).toBeLessThanOrEqual(64);
      expect(D.tanks).toBeLessThanOrEqual(3);
      expect(D.hp).toBeLessThanOrEqual(1.7);
      expect(D.gap).toBeGreaterThanOrEqual(0.22);
      last = D;
    }
    expect(waveDifficulty(12).tier).toBe('All-out assault +2');
  });
  it('brings tanks from wave 4 and mortars from wave 3', () => {
    expect(waveDifficulty(3).tanks).toBe(0);
    expect(waveDifficulty(4).tanks).toBe(1);
    expect(waveDifficulty(2).mortars).toBe(0);
    expect(waveDifficulty(3).mortars).toBe(1);
  });
  it('arcade levels scale the wave', () => {
    const easy = waveDifficulty(5, { arcade: true, level: ARCADE_LEVELS.easy });
    const normal = waveDifficulty(5, { arcade: true, level: ARCADE_LEVELS.normal });
    const hell = waveDifficulty(5, { arcade: true, level: ARCADE_LEVELS.insane });
    expect(easy.men).toBeLessThan(normal.men);
    expect(hell.men).toBeGreaterThan(normal.men);
    expect(hell.tanks).toBe(normal.tanks + 2);
    expect(normal.men).toBeGreaterThan(waveDifficulty(5).men);
    expect(hell.maxAlive).toBeLessThanOrEqual(100);
  });
  it('at sea every wave is an air raid', () => {
    const D = waveDifficulty(3, { ship: true });
    expect(D.men).toBe(0);
    expect(D.tanks).toBe(0);
    expect(D.raid).toBe(9);
    expect(D.planeGap).toBe(Infinity);
    expect(D.kamikaze).toBeGreaterThan(0);
  });
  it('the island has no dogs and at most one tank', () => {
    const D = waveDifficulty(12, { island: true });
    expect(D.dogPacks).toBe(0);
    expect(D.tanks).toBe(1);
    expect(D.kamikaze).toBe(0.2);
  });
});
