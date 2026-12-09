import { describe, it, expect, beforeEach, vi } from 'vitest';

let c, storage;
beforeEach(async () => {
  vi.resetModules();
  storage = await import('../src/storage.js');
  c = await import('../src/campaign.js');
});

const firstOf = (camp) => c.missionsOf(camp)[0];

describe('campaign progress', () => {
  it('opens only the first mission of each campaign at the start', () => {
    const p = c.loadProgress();
    const main = c.missionsOf('main');
    expect(c.isOpen(p, main[0].idx)).toBe(true);
    expect(c.isOpen(p, main[1].idx)).toBe(false);
    for (const camp of new Set(c.MISSIONS.map((m) => m.camp || 'main'))) expect(c.isOpen(p, firstOf(camp).idx)).toBe(true);
  });

  it('winning a mission opens the next one and keeps the best score', () => {
    const main = c.missionsOf('main');
    c.completeMission(main[0].idx, 500);
    let p = c.completeMission(main[0].idx, 300);
    expect(p.best[main[0].m.id]).toBe(500);
    p = c.loadProgress();
    expect(c.isOpen(p, main[1].idx)).toBe(true);
    expect(c.isOpen(p, main[2].idx)).toBe(false);
  });

  it('converts version 1 progress by position, once', () => {
    const main = c.missionsOf('main');
    storage.setJSON('mg_campaign', { unlocked: 3, best: {} });
    const p = c.loadProgress();
    expect(p.won.has(main[0].m.id)).toBe(true);
    expect(p.won.has(main[1].m.id)).toBe(true);
    expect(p.won.has(main[2].m.id)).toBe(false);
    expect(c.isOpen(p, main[2].idx)).toBe(true);
    expect(c.isOpen(p, main[3].idx)).toBe(false);
    expect(storage.getJSON('mg_campaign').v).toBe(2);
  });

  it('treats any version 1 best score as a win', () => {
    const other = [...new Set(c.MISSIONS.map((m) => m.camp || 'main'))].find((k) => k !== 'main' && c.missionsOf(k).length > 1);
    const list = c.missionsOf(other);
    storage.setJSON('mg_campaign', { unlocked: 1, camps: {}, best: { [list[0].m.id]: 900, nosuchmission: 5 } });
    const p = c.loadProgress();
    expect(p.won.has(list[0].m.id)).toBe(true);
    expect(p.won.has('nosuchmission')).toBe(false);
    expect(c.isOpen(p, list[1].idx)).toBe(true);
  });

  it('ignores a corrupt save', () => {
    storage.setItem('mg_campaign', 'garbage');
    expect(c.loadProgress().won.size).toBe(0);
  });

  it('nextMission walks a campaign and ends with -1', () => {
    const main = c.missionsOf('main');
    expect(c.nextMission(main[0].idx)).toBe(main[1].idx);
    expect(c.nextMission(main[main.length - 1].idx)).toBe(-1);
  });
});
