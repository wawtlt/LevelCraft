import { describe, expect, it } from 'vitest';
import { formatNumber, withAlpha } from './format';

describe('formatNumber', () => {
  it('trims trailing zeros and limits decimals', () => {
    expect(formatNumber(2)).toBe('2');
    expect(formatNumber(1.25)).toBe('1.25');
    expect(formatNumber(1 / 3)).toBe('0.333');
    expect(formatNumber(0.1 + 0.2)).toBe('0.3');
    expect(formatNumber(-0.0001)).toBe('0');
    expect(formatNumber(1.23456, 2)).toBe('1.23');
  });
});

describe('withAlpha', () => {
  it('adds an alpha channel', () => {
    expect(withAlpha('#4c8dff', 1)).toBe('#4c8dffff');
    expect(withAlpha('#4c8dff', 0)).toBe('#4c8dff00');
    expect(withAlpha('#4c8dff', 0.25)).toBe('#4c8dff40');
    expect(withAlpha('#4c8dff80', 0.25)).toBe('#4c8dff80');
  });
});
