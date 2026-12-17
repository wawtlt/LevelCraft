import type { Point } from './types';

/**
 * Maps logical map coordinates to screen pixels (relative to the canvas element):
 *   screen = offset + world * scale
 * `scale` is screen pixels per map unit.
 */
export interface Viewport {
  offsetX: number;
  offsetY: number;
  scale: number;
}

/** Pixels per map unit at 100% zoom. */
export const BASE_SCALE = 32;
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 8;

export function zoomOf(viewport: Viewport): number {
  return viewport.scale / BASE_SCALE;
}

export function clampScale(scale: number): number {
  return Math.min(BASE_SCALE * MAX_ZOOM, Math.max(BASE_SCALE * MIN_ZOOM, scale));
}

export function screenToWorld(viewport: Viewport, screen: Point): Point {
  return {
    x: (screen.x - viewport.offsetX) / viewport.scale,
    y: (screen.y - viewport.offsetY) / viewport.scale,
  };
}

export function worldToScreen(viewport: Viewport, world: Point): Point {
  return {
    x: viewport.offsetX + world.x * viewport.scale,
    y: viewport.offsetY + world.y * viewport.scale,
  };
}

/** Changes the scale while keeping the world point under `anchor` (screen) fixed. */
export function zoomAt(viewport: Viewport, anchor: Point, nextScale: number): Viewport {
  const scale = clampScale(nextScale);
  const world = screenToWorld(viewport, anchor);
  return {
    scale,
    offsetX: anchor.x - world.x * scale,
    offsetY: anchor.y - world.y * scale,
  };
}

export function panBy(viewport: Viewport, dx: number, dy: number): Viewport {
  return { ...viewport, offsetX: viewport.offsetX + dx, offsetY: viewport.offsetY + dy };
}

/** Converts a wheel delta (pixels) to a zoom factor. Smooth for trackpads and mice alike. */
export function wheelZoomFactor(deltaY: number): number {
  const clamped = Math.max(-100, Math.min(100, deltaY));
  return Math.exp(-clamped * 0.002);
}
