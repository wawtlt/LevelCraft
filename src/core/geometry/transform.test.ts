import { describe, expect, it } from 'vitest';
import {
  boundsIntersect,
  clean,
  normalizeDegrees,
  rectBounds,
  rectContainsPoint,
  resizeRect,
  rotationTowards,
  snappedMoveDelta,
  toLocal,
  toWorld,
  type RotatedRect,
} from './transform';

const square: RotatedRect = { x: 2, y: 2, width: 2, height: 2, rotation: 0 };
const free = { snap: false, gridSize: 1, minSize: 0.05 };
const snapped = { snap: true, gridSize: 1, minSize: 0.05 };

describe('local / world frames', () => {
  it('round-trips points through a rotated frame', () => {
    const rect = { ...square, rotation: 37 };
    const p = { x: 3.3, y: -1.2 };
    const back = toWorld(rect, toLocal(rect, p));
    expect(back.x).toBeCloseTo(p.x, 10);
    expect(back.y).toBeCloseTo(p.y, 10);
  });

  it('rotates clockwise (y down)', () => {
    const rect = { ...square, x: 0, y: 0, rotation: 90 };
    const p = toWorld(rect, { x: 1, y: 0 });
    expect(clean(p.x)).toBe(0);
    expect(clean(p.y)).toBe(1);
  });
});

describe('hit testing and bounds', () => {
  it('contains points inside a rotated rectangle only', () => {
    const rect = { x: 0, y: 0, width: 4, height: 1, rotation: 90 };
    expect(rectContainsPoint(rect, { x: 0, y: 1.9 })).toBe(true);
    expect(rectContainsPoint(rect, { x: 1.9, y: 0 })).toBe(false);
  });

  it('computes axis-aligned bounds of rotated rectangles', () => {
    const b = rectBounds({ x: 0, y: 0, width: 2, height: 2, rotation: 45 });
    expect(b.maxX).toBeCloseTo(Math.SQRT2, 10);
    expect(b.minY).toBeCloseTo(-Math.SQRT2, 10);
  });

  it('detects overlapping bounds', () => {
    const a = { minX: 0, minY: 0, maxX: 2, maxY: 2 };
    expect(boundsIntersect(a, { minX: 1, minY: 1, maxX: 3, maxY: 3 })).toBe(true);
    expect(boundsIntersect(a, { minX: 2.5, minY: 0, maxX: 3, maxY: 1 })).toBe(false);
  });
});

describe('resizeRect', () => {
  it('moves only the dragged edge and keeps the opposite one fixed', () => {
    // Square spans 1..3. Drag the east edge to 4.5.
    expect(resizeRect(square, 'e', { x: 4.5, y: 99 }, free)).toEqual({ ...square, x: 2.75, width: 3.5 });
  });

  it('moves the dragged corner', () => {
    expect(resizeRect(square, 'nw', { x: 0.5, y: 0 }, free)).toEqual({ ...square, x: 1.75, y: 1.5, width: 2.5, height: 3 });
  });

  it('snaps the dragged edge to the grid for axis-aligned rectangles', () => {
    expect(resizeRect(square, 'se', { x: 4.4, y: 3.6 }, snapped)).toEqual({ ...square, x: 2.5, y: 2.5, width: 3, height: 3 });
  });

  it('keeps fractional sizes without snapping', () => {
    expect(resizeRect(square, 's', { x: 0, y: 3.333 }, free).height).toBe(2.333);
  });

  it('never flips or goes below the minimum size', () => {
    const r = resizeRect(square, 'e', { x: -10, y: 2 }, free);
    expect(r.width).toBe(0.05);
    expect(r.x).toBeCloseTo(1.025, 10);
  });

  it('works in the local frame of rotated rectangles', () => {
    const rect = { x: 0, y: 0, width: 2, height: 2, rotation: 90 };
    // Local "east" points down in world space; drag it to y = 3.
    const r = resizeRect(rect, 'e', { x: 0, y: 3 }, free);
    expect(r.width).toBe(4);
    expect(r).toMatchObject({ x: 0, y: 1, height: 2, rotation: 90 });
  });

  it('snaps side lengths to grid multiples for non-axis-aligned rectangles', () => {
    const rect = { x: 0, y: 0, width: 2, height: 2, rotation: 30 };
    const local = toWorld(rect, { x: 1.3, y: 0 }); // would give width 2.3
    expect(resizeRect(rect, 'e', local, snapped).width).toBe(2);
  });
});

describe('rotation', () => {
  it('points the top handle at the pointer', () => {
    expect(rotationTowards(square, { x: 2, y: -5 }, false)).toBe(0);
    expect(rotationTowards(square, { x: 9, y: 2 }, false)).toBe(90);
    expect(rotationTowards(square, { x: 2, y: 9 }, false)).toBe(180);
    expect(rotationTowards(square, { x: -9, y: 2 }, false)).toBe(270);
  });

  it('snaps to 15° steps when snapping', () => {
    const p = { x: 2 + Math.sin((20 * Math.PI) / 180), y: 2 - Math.cos((20 * Math.PI) / 180) };
    expect(rotationTowards(square, p, false)).toBeCloseTo(20, 6);
    expect(rotationTowards(square, p, true)).toBe(15);
  });

  it('normalizes degrees', () => {
    expect(normalizeDegrees(-90)).toBe(270);
    expect(normalizeDegrees(720)).toBe(0);
  });
});

describe('snappedMoveDelta', () => {
  it('lands the anchor on the grid when snapping', () => {
    expect(snappedMoveDelta({ x: 1, y: 1 }, { x: 0.7, y: 1.2 }, true, 1)).toEqual({ x: 1, y: 1 });
    expect(snappedMoveDelta({ x: 0.5, y: 0 }, { x: 0.2, y: 0 }, true, 1)).toEqual({ x: 0.5, y: 0 });
  });

  it('keeps the raw delta without snapping', () => {
    expect(snappedMoveDelta({ x: 1, y: 1 }, { x: 0.7, y: 1.2 }, false, 1)).toEqual({ x: 0.7, y: 1.2 });
  });
});
