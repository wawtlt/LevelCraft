import { describe, expect, it } from 'vitest';
import { computeGridLines, type GridParams } from './grid';

const base: GridParams = {
  width: 100,
  height: 50,
  offsetX: 0,
  offsetY: 0,
  scale: 1,
  cellSize: 10,
  majorEvery: 5,
};

describe('computeGridLines', () => {
  it('places a line every cell across the visible area', () => {
    const { vertical, horizontal } = computeGridLines(base);
    expect(vertical.map((l) => l.position)).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
    expect(horizontal.map((l) => l.position)).toEqual([0, 10, 20, 30, 40, 50]);
  });

  it('marks the origin and every majorEvery-th line', () => {
    const { vertical } = computeGridLines(base);
    expect(vertical[0]?.kind).toBe('origin');
    expect(vertical[5]?.kind).toBe('major');
    expect(vertical[10]?.kind).toBe('major');
    expect(vertical[3]?.kind).toBe('minor');
  });

  it('follows the offset, including lines left of the origin', () => {
    const { vertical } = computeGridLines({ ...base, offsetX: 25 });
    expect(vertical.map((l) => l.position)).toEqual([5, 15, 25, 35, 45, 55, 65, 75, 85, 95]);
    expect(vertical.find((l) => l.position === 25)?.kind).toBe('origin');
    // index -2 → not major (majorEvery 5)
    expect(vertical[0]?.kind).toBe('minor');
  });

  it('applies scale', () => {
    const { vertical } = computeGridLines({ ...base, scale: 2 });
    expect(vertical.map((l) => l.position)).toEqual([0, 20, 40, 60, 80, 100]);
  });

  it('thins out lines when zoomed out, keeping them aligned to major lines', () => {
    // spacing 10 * 0.2 = 2px < 6px → stride 5 cells → a line every 10px.
    // The remaining lines are the former majors; every 25th cell becomes the new major.
    const { vertical } = computeGridLines({ ...base, scale: 0.2 });
    expect(vertical.map((l) => l.position)).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
    expect(vertical[0]?.kind).toBe('origin');
    expect(vertical.filter((l) => l.kind === 'major').map((l) => l.position)).toEqual([50, 100]);
  });

  it('returns no lines for invalid sizes', () => {
    expect(computeGridLines({ ...base, width: 0 }).vertical).toEqual([]);
    expect(computeGridLines({ ...base, scale: 0 }).vertical).toEqual([]);
    expect(computeGridLines({ ...base, cellSize: -1 }).horizontal).toEqual([]);
    expect(computeGridLines({ ...base, offsetX: Number.NaN }).vertical).toEqual([]);
  });

  it('works without major lines', () => {
    const { vertical } = computeGridLines({ ...base, majorEvery: 1 });
    expect(vertical.filter((l) => l.kind === 'major')).toEqual([]);
  });
});
