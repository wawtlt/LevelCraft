import type { Point } from './types';

/**
 * Snapping is a correction applied at input time. Stored coordinates are whatever comes
 * out of here: snapped values when snapping is on, untouched fractional values when off.
 */
export function snapValue(value: number, gridSize: number): number {
  if (!(gridSize > 0) || !Number.isFinite(gridSize)) return value;
  const snapped = Math.round(value / gridSize) * gridSize;
  // Strip floating-point noise from non-integer grid sizes (e.g. 0.1 * 3 = 0.30000000000000004).
  return Number(snapped.toPrecision(12)) + 0; // "+ 0" turns -0 into 0
}

export function snapPoint(point: Point, gridSize: number, enabled: boolean): Point {
  if (!enabled) return point;
  return { x: snapValue(point.x, gridSize), y: snapValue(point.y, gridSize) };
}
