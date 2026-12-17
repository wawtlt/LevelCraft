import { toLocal, type RotatedRect } from './transform';
import type { Point } from './types';

/** Distances, lengths, areas and the 2D sight-line check. Pure functions, map units. */

export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

/** Length of a polyline; `closed` adds the segment back to the first point. */
export function polylineLength(points: readonly Point[], closed = false): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distance(points[i - 1]!, points[i]!);
  if (closed && points.length > 2) total += distance(points[points.length - 1]!, points[0]!);
  return total;
}

/** Area enclosed by a polygon (shoelace formula; self-intersecting shapes count signed parts). */
export function polygonArea(points: readonly Point[]): number {
  let twice = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    twice += a.x * b.y - b.x * a.y;
  }
  return Math.abs(twice) / 2;
}

/**
 * Where segment a→b enters a rotated rectangle, as a fraction t of the segment (0..1), or null
 * when it misses. Liang–Barsky clipping in the rectangle's local frame.
 */
export function segmentEntersRect(a: Point, b: Point, rect: RotatedRect): number | null {
  const p = toLocal(rect, a);
  const q = toLocal(rect, b);
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const hw = rect.width / 2;
  const hh = rect.height / 2;
  let t0 = 0;
  let t1 = 1;
  const edges: Array<[number, number]> = [
    [-dx, p.x + hw],
    [dx, hw - p.x],
    [-dy, p.y + hh],
    [dy, hh - p.y],
  ];
  for (const [step, room] of edges) {
    if (step === 0) {
      if (room < 0) return null;
      continue;
    }
    const t = room / step;
    if (step < 0) {
      if (t > t1) return null;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return null;
      if (t < t1) t1 = t;
    }
  }
  return t0 <= t1 ? t0 : null;
}

const inside = (rect: RotatedRect, point: Point) => {
  const local = toLocal(rect, point);
  return Math.abs(local.x) <= rect.width / 2 && Math.abs(local.y) <= rect.height / 2;
};

export interface SightResult<T> {
  /** Nothing blocks the line. */
  clear: boolean;
  /** First point where the line is blocked (null when clear). */
  blockedAt: Point | null;
  /** The blocker hit first. */
  blocker: T | null;
}

/**
 * Simple top-down line of sight from `from` to `to` against blocking rectangles (walls,
 * cover). Height is ignored. A blocker containing either end is skipped: standing inside or
 * against a wall should not hide everything.
 */
export function sightLine<T extends RotatedRect>(from: Point, to: Point, blockers: readonly T[]): SightResult<T> {
  let best: { t: number; blocker: T } | null = null;
  for (const blocker of blockers) {
    if (inside(blocker, from) || inside(blocker, to)) continue;
    const t = segmentEntersRect(from, to, blocker);
    if (t !== null && (best === null || t < best.t)) best = { t, blocker };
  }
  if (!best) return { clear: true, blockedAt: null, blocker: null };
  return {
    clear: false,
    blockedAt: { x: from.x + (to.x - from.x) * best.t, y: from.y + (to.y - from.y) * best.t },
    blocker: best.blocker,
  };
}
