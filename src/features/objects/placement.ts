import { rectFromCorners } from '@/core/geometry/rect';
import { snapPoint } from '@/core/geometry/snap';
import type { CenterRect, Point } from '@/core/geometry/types';

/** A pointer that moved less than this many screen pixels counts as a click. */
export const CLICK_TOLERANCE_PX = 4;

export interface PlacementOptions {
  gridSize: number;
  snap: boolean;
}

export function isClick(startScreen: Point, endScreen: Point): boolean {
  return Math.hypot(endScreen.x - startScreen.x, endScreen.y - startScreen.y) < CLICK_TOLERANCE_PX;
}

/**
 * Rectangle drawn by dragging from `start` to `end` (world coordinates, unsnapped).
 * With snapping both corners are snapped; otherwise the exact fractional corners are kept.
 * Returns null when the result has no area (e.g. both corners snapped to the same line).
 */
export function dragRect(start: Point, end: Point, options: PlacementOptions): CenterRect | null {
  const rect = rectFromCorners(snapPoint(start, options.gridSize, options.snap), snapPoint(end, options.gridSize, options.snap));
  return rect.width > 0 && rect.height > 0 ? rect : null;
}

/**
 * Rectangle placed by a single click at `point` (world coordinates).
 * Snap on: fills the grid cell under the pointer. Snap off: a one-cell square centered on the pointer.
 */
export function clickRect(point: Point, options: PlacementOptions): CenterRect {
  const size = options.gridSize;
  if (!options.snap) return { x: point.x, y: point.y, width: size, height: size };
  const left = Math.floor(point.x / size) * size;
  const top = Math.floor(point.y / size) * size;
  return { x: left + size / 2, y: top + size / 2, width: size, height: size };
}
