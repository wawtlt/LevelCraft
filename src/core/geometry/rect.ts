import type { CenterRect, Point } from './types';

/** Rectangle spanned by two opposite corners (any order), as center + size. */
export function rectFromCorners(a: Point, b: Point): CenterRect {
  const left = Math.min(a.x, b.x);
  const top = Math.min(a.y, b.y);
  const width = Math.abs(a.x - b.x);
  const height = Math.abs(a.y - b.y);
  return { x: left + width / 2, y: top + height / 2, width, height };
}
