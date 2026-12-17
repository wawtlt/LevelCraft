import { describe, expect, it } from 'vitest';
import { rectFromCorners } from './rect';
import { snapPoint, snapValue } from './snap';
import {
  BASE_SCALE,
  clampScale,
  MAX_ZOOM,
  MIN_ZOOM,
  panBy,
  screenToWorld,
  wheelZoomFactor,
  worldToScreen,
  zoomAt,
  zoomOf,
  type Viewport,
} from './viewport';

describe('snap', () => {
  it('rounds to the nearest grid line', () => {
    expect(snapValue(1.4, 1)).toBe(1);
    expect(snapValue(1.6, 1)).toBe(2);
    expect(snapValue(-1.6, 1)).toBe(-2);
    expect(snapValue(7, 4)).toBe(8);
  });

  it('avoids floating point noise and negative zero', () => {
    expect(snapValue(0.31, 0.1)).toBe(0.3);
    expect(Object.is(snapValue(-0.2, 1), 0)).toBe(true);
  });

  it('leaves values alone for an invalid grid size', () => {
    expect(snapValue(1.234, 0)).toBe(1.234);
    expect(snapValue(1.234, Number.NaN)).toBe(1.234);
  });

  it('keeps fractional points untouched when snapping is off', () => {
    const p = { x: 1.234567, y: -9.87654 };
    expect(snapPoint(p, 1, false)).toBe(p);
    expect(snapPoint(p, 1, true)).toEqual({ x: 1, y: -10 });
  });
});

describe('viewport', () => {
  const vp: Viewport = { offsetX: 100, offsetY: 50, scale: 32 };

  it('converts between screen and world coordinates', () => {
    expect(screenToWorld(vp, { x: 164, y: 50 })).toEqual({ x: 2, y: 0 });
    expect(worldToScreen(vp, { x: 2, y: 0 })).toEqual({ x: 164, y: 50 });
    const world = { x: 1.2345, y: -6.789 };
    const roundTrip = screenToWorld(vp, worldToScreen(vp, world));
    expect(roundTrip.x).toBeCloseTo(world.x, 10);
    expect(roundTrip.y).toBeCloseTo(world.y, 10);
  });

  it('zooms around the anchor point', () => {
    const anchor = { x: 300, y: 200 };
    const before = screenToWorld(vp, anchor);
    const zoomed = zoomAt(vp, anchor, 64);
    expect(zoomed.scale).toBe(64);
    const after = screenToWorld(zoomed, anchor);
    expect(after.x).toBeCloseTo(before.x, 10);
    expect(after.y).toBeCloseTo(before.y, 10);
  });

  it('clamps the zoom range', () => {
    expect(clampScale(1e9)).toBe(BASE_SCALE * MAX_ZOOM);
    expect(clampScale(0)).toBe(BASE_SCALE * MIN_ZOOM);
    expect(zoomOf(zoomAt(vp, { x: 0, y: 0 }, 1e9))).toBe(MAX_ZOOM);
  });

  it('pans by a screen delta', () => {
    expect(panBy(vp, 10, -5)).toEqual({ offsetX: 110, offsetY: 45, scale: 32 });
  });

  it('turns wheel deltas into zoom factors', () => {
    expect(wheelZoomFactor(-100)).toBeGreaterThan(1);
    expect(wheelZoomFactor(100)).toBeLessThan(1);
    expect(wheelZoomFactor(0)).toBe(1);
    // Huge deltas are clamped so one event never jumps too far.
    expect(wheelZoomFactor(10_000)).toBe(wheelZoomFactor(100));
  });
});

describe('rectFromCorners', () => {
  it('normalizes any corner order into center + size', () => {
    const expected = { x: 2, y: 1.5, width: 2, height: 1 };
    expect(rectFromCorners({ x: 1, y: 1 }, { x: 3, y: 2 })).toEqual(expected);
    expect(rectFromCorners({ x: 3, y: 2 }, { x: 1, y: 1 })).toEqual(expected);
    expect(rectFromCorners({ x: 1, y: 2 }, { x: 3, y: 1 })).toEqual(expected);
  });
});
