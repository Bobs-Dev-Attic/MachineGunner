import { describe, it, expect } from 'vitest';
import { getItem, setItem, getJSON, setJSON, getNumber } from '../src/storage.js';

// Under Node there's no localStorage: everything goes to the in-memory fallback.
describe('storage', () => {
  it('stores strings and falls back when missing', () => {
    expect(getItem('s-missing', 'x')).toBe('x');
    setItem('s-a', 12);
    expect(getItem('s-a')).toBe('12');
  });
  it('parses JSON safely', () => {
    setJSON('s-j', { a: [1, 2] });
    expect(getJSON('s-j')).toEqual({ a: [1, 2] });
    setItem('s-bad', '{oops');
    expect(getJSON('s-bad', 'fb')).toBe('fb');
  });
  it('reads finite numbers only', () => {
    setItem('s-n', '42.5');
    expect(getNumber('s-n')).toBe(42.5);
    setItem('s-nan', 'abc');
    expect(getNumber('s-nan', 7)).toBe(7);
    expect(getNumber('s-none', 3)).toBe(3);
  });
});
