import { snapPoint, snapValue } from './snap';
import type { Point } from './types';

/** Rectangle described by its center, size and clockwise rotation in degrees (like MapObject). */
export interface RotatedRect {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export const RESIZE_HANDLES: readonly ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

/** Direction of each handle in the rectangle's local frame (-1 = left / top). */
export const HANDLE_DIRECTION: Record<ResizeHandle, { x: -1 | 0 | 1; y: -1 | 0 | 1 }> = {
  nw: { x: -1, y: -1 },
  n: { x: 0, y: -1 },
  ne: { x: 1, y: -1 },
  e: { x: 1, y: 0 },
  se: { x: 1, y: 1 },
  s: { x: 0, y: 1 },
  sw: { x: -1, y: 1 },
  w: { x: -1, y: 0 },
};

export const ROTATION_STEP = 15;

/** Removes floating-point noise (e.g. 2.0000000000000004) without touching real fractions. */
export function clean(value: number): number {
  return Math.round(value * 1e9) / 1e9 + 0;
}

const toRadians = (deg: number) => (deg * Math.PI) / 180;

/** Rotates a vector clockwise by `deg` (screen convention, y down). */
export function rotateVector(v: Point, deg: number): Point {
  const r = toRadians(deg);
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

/** World point → the rectangle's local frame (origin at its center, unrotated). */
export function toLocal(rect: RotatedRect, point: Point): Point {
  return rotateVector({ x: point.x - rect.x, y: point.y - rect.y }, -rect.rotation);
}

/** Local point → world. */
export function toWorld(rect: RotatedRect, local: Point): Point {
  const v = rotateVector(local, rect.rotation);
  return { x: rect.x + v.x, y: rect.y + v.y };
}

export function handleLocal(rect: Pick<RotatedRect, 'width' | 'height'>, handle: ResizeHandle): Point {
  const d = HANDLE_DIRECTION[handle];
  return { x: (d.x * rect.width) / 2, y: (d.y * rect.height) / 2 };
}

/** Corners in world coordinates: nw, ne, se, sw. */
export function rectCorners(rect: RotatedRect): [Point, Point, Point, Point] {
  return [
    toWorld(rect, handleLocal(rect, 'nw')),
    toWorld(rect, handleLocal(rect, 'ne')),
    toWorld(rect, handleLocal(rect, 'se')),
    toWorld(rect, handleLocal(rect, 'sw')),
  ];
}

/** Axis-aligned bounds of a (possibly rotated) rectangle. */
export function rectBounds(rect: RotatedRect): Bounds {
  const corners = rectCorners(rect);
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

export function boundsFromPoints(a: Point, b: Point): Bounds {
  return { minX: Math.min(a.x, b.x), minY: Math.min(a.y, b.y), maxX: Math.max(a.x, b.x), maxY: Math.max(a.y, b.y) };
}

export function boundsIntersect(a: Bounds, b: Bounds): boolean {
  return a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;
}

export function boundsContainPoint(b: Bounds, p: Point): boolean {
  return p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY;
}

export function rectContainsPoint(rect: RotatedRect, point: Point): boolean {
  const local = toLocal(rect, point);
  return Math.abs(local.x) <= rect.width / 2 && Math.abs(local.y) <= rect.height / 2;
}

function isAxisAligned(rotation: number): boolean {
  const remainder = ((rotation % 90) + 90) % 90;
  return remainder < 1e-9 || 90 - remainder < 1e-9;
}

export interface ResizeOptions {
  snap: boolean;
  gridSize: number;
  /** Smallest allowed width / height in map units. */
  minSize: number;
}

/**
 * Resizes by dragging `handle` to `pointer` (world). The opposite edge / corner stays fixed,
 * the size never goes below `minSize` (no flipping).
 * Snapping: for axis-aligned rectangles the dragged edge snaps to grid lines; for other
 * rotations the changed side lengths snap to multiples of the grid size.
 */
export function resizeRect(rect: RotatedRect, handle: ResizeHandle, pointer: Point, options: ResizeOptions): RotatedRect {
  const dir = HANDLE_DIRECTION[handle];
  const aligned = isAxisAligned(rect.rotation);
  const target = options.snap && aligned ? snapPoint(pointer, options.gridSize, true) : pointer;
  const local = toLocal(rect, target);
  const min = options.minSize;

  let left = -rect.width / 2;
  let right = rect.width / 2;
  let top = -rect.height / 2;
  let bottom = rect.height / 2;
  if (dir.x === 1) right = Math.max(local.x, left + min);
  if (dir.x === -1) left = Math.min(local.x, right - min);
  if (dir.y === 1) bottom = Math.max(local.y, top + min);
  if (dir.y === -1) top = Math.min(local.y, bottom - min);

  if (options.snap && !aligned) {
    const snapSize = (size: number) => Math.max(options.gridSize, snapValue(size, options.gridSize));
    if (dir.x !== 0) {
      const width = snapSize(right - left);
      if (dir.x === 1) right = left + width;
      else left = right - width;
    }
    if (dir.y !== 0) {
      const height = snapSize(bottom - top);
      if (dir.y === 1) bottom = top + height;
      else top = bottom - height;
    }
  }

  const center = toWorld(rect, { x: (left + right) / 2, y: (top + bottom) / 2 });
  return {
    ...rect,
    x: clean(center.x),
    y: clean(center.y),
    width: clean(right - left),
    height: clean(bottom - top),
  };
}

/** Normalizes degrees into [0, 360). */
export function normalizeDegrees(deg: number): number {
  return clean(((deg % 360) + 360) % 360);
}

/**
 * Rotation that points the rectangle's top-center handle at `pointer`.
 * With `snap`, rounds to ROTATION_STEP degrees.
 */
export function rotationTowards(rect: RotatedRect, pointer: Point, snap: boolean): number {
  const deg = (Math.atan2(pointer.y - rect.y, pointer.x - rect.x) * 180) / Math.PI + 90;
  return normalizeDegrees(snap ? Math.round(deg / ROTATION_STEP) * ROTATION_STEP : deg);
}

/**
 * Movement delta for a drag. With snapping, the delta is chosen so that `anchor`
 * (e.g. the top-left of the grabbed object's bounds) lands on the grid.
 */
export function snappedMoveDelta(anchor: Point, rawDelta: Point, snap: boolean, gridSize: number): Point {
  if (!snap) return rawDelta;
  const target = snapPoint({ x: anchor.x + rawDelta.x, y: anchor.y + rawDelta.y }, gridSize, true);
  return { x: clean(target.x - anchor.x), y: clean(target.y - anchor.y) };
}
