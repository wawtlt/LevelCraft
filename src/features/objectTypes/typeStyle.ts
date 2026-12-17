import { fieldValue } from '@/core/model/objectTypes';
import type { MapObject, ObjectShape, ObjectType } from '@/core/model/schema';
import { canvasTheme } from '@/styles/theme';

/**
 * How typed objects look. Shared by the canvas (Konva) and SVG export so both draw the same.
 * Sizes are in map units unless named `...Px` (screen pixels, constant at any zoom).
 */
export const SHAPE_FILL_ALPHA: Record<ObjectShape, number> = {
  box: canvasTheme.objectFillAlpha,
  zone: 0.12,
  marker: 0.4,
};
/** Dash of area outlines, screen px. */
export const ZONE_DASH_PX = [6, 4] as const;
export const ICON_STROKE_PX = 1.6;
/** Icons are hidden below this on-screen size (too small to read). */
export const MIN_ICON_PX = 9;
/** Icons inside boxes and areas never grow beyond this on screen. */
export const MAX_BOX_ICON_PX = 26;
export const BADGE_FONT_PX = 10.5;
/** Marker icons are light on the tinted disc; box / area icons use the object color. */
export const MARKER_ICON_COLOR = canvasTheme.noteText;

/** Icon size in map units for an object at `scale` px per unit (0 = do not draw). */
export function iconSize(object: Pick<MapObject, 'width' | 'height'>, shape: ObjectShape, scale: number): number {
  const side = Math.min(object.width, object.height);
  const size = shape === 'marker' ? side * 0.62 : Math.min(side * 0.7, MAX_BOX_ICON_PX / scale);
  return size * scale >= MIN_ICON_PX ? size : 0;
}

/** Number shown on the object: the value of the type's first sequence field (checkpoint order). */
export function sequenceBadge(object: MapObject, type: ObjectType | undefined): string | null {
  const field = type?.fields.find((f) => f.kind === 'number' && f.sequence);
  if (!field) return null;
  const value = fieldValue(object, field);
  return typeof value === 'number' ? String(value) : null;
}
