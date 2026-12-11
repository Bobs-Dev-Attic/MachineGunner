import { describe, it, expect } from 'vitest';
import { rollTemper, rollFoeTemper } from '../src/officers.js';

describe('officers', () => {
  it('rolls steady about half the time, then green, then nervous', () => {
    expect(rollTemper(0)).toBe('steady');
    expect(rollTemper(0.49)).toBe('steady');
    expect(rollTemper(0.5)).toBe('green');
    expect(rollTemper(0.77)).toBe('green');
    expect(rollTemper(0.78)).toBe('nervous');
    expect(rollTemper(0.999)).toBe('nervous');
  });
  it("calls the enemy's steady officers veterans", () => {
    expect(rollFoeTemper(0.1)).toBe('veteran');
    expect(rollFoeTemper(0.6)).toBe('green');
    expect(rollFoeTemper(0.9)).toBe('nervous');
  });
});
