import { clean, normalizeDegrees } from '../geometry/transform';
import type { Point } from '../geometry/types';
import { routeIdsOf, type ItemRefs } from './edit';
import { createId, type IdGenerator } from './project';
import type { MapObject, Project, Route, Symmetry } from './schema';

/**
 * Map symmetry (competitive maps are often mirrored so both teams get the same layout):
 * mirroring points and rotations, mirrored copies, and finding objects without a counterpart.
 */

/** Distance (map units) within which a mirrored object counts as matching. */
export const SYMMETRY_TOLERANCE = 0.05;

export function mirrorPoint(point: Point, symmetry: Symmetry): Point {
  switch (symmetry.mode) {
    case 'vertical':
      return { x: clean(2 * symmetry.x - point.x), y: point.y };
    case 'horizontal':
      return { x: point.x, y: clean(2 * symmetry.y - point.y) };
    case 'point':
      return { x: clean(2 * symmetry.x - point.x), y: clean(2 * symmetry.y - point.y) };
    case 'none':
      return point;
  }
}

/**
 * Rotation of a mirrored object, so that its "up" (a marker's facing notch) mirrors too.
 * Rotation is clockwise with y down: a vertical axis turns r into −r, a horizontal axis into
 * 180° − r, and a point half-turns it.
 */
export function mirrorRotation(rotation: number, symmetry: Symmetry): number {
  switch (symmetry.mode) {
    case 'vertical':
      return normalizeDegrees(-rotation);
    case 'horizontal':
      return normalizeDegrees(180 - rotation);
    case 'point':
      return normalizeDegrees(rotation + 180);
    case 'none':
      return rotation;
  }
}

export function mirrorObject(object: MapObject, symmetry: Symmetry): Pick<MapObject, 'x' | 'y' | 'rotation'> {
  const p = mirrorPoint(object, symmetry);
  return { x: p.x, y: p.y, rotation: mirrorRotation(object.rotation, symmetry) };
}

/**
 * Adds mirrored copies of the selected objects and routes (new ids; type, color, picture and
 * values kept). Returns the copies as a selection.
 */
export function mirrorCopy(
  project: Project,
  items: ItemRefs,
  newId: IdGenerator = createId,
): { project: Project; items: ItemRefs } {
  const { symmetry } = project;
  if (symmetry.mode === 'none') return { project, items: { objectIds: [], stops: [] } };
  const objectIds = new Set(items.objectIds);
  const routeIds = new Set(routeIdsOf(items));
  const objects: MapObject[] = project.objects
    .filter((o) => objectIds.has(o.id))
    .map((o) => ({ ...o, ...mirrorObject(o, symmetry), id: newId(), properties: structuredClone(o.properties) }));
  const routes: Route[] = project.routes
    .filter((r) => routeIds.has(r.id))
    .map((r) => ({ ...r, id: newId(), points: r.points.map((p) => mirrorPoint(p, symmetry)) }));
  return {
    project: { ...project, objects: [...project.objects, ...objects], routes: [...project.routes, ...routes] },
    items: { objectIds: objects.map((o) => o.id), stops: [], routeIds: routes.map((r) => r.id) },
  };
}

const close = (a: number, b: number, tolerance: number) => Math.abs(a - b) <= tolerance;

/**
 * Objects on a floor whose mirror image has no matching object (same type, same size, at the
 * mirrored position). An object on the axis can match itself.
 */
export function unmatchedObjects(project: Project, floorId: string, tolerance = SYMMETRY_TOLERANCE): string[] {
  const { symmetry } = project;
  if (symmetry.mode === 'none') return [];
  const objects = project.objects.filter((o) => o.floorId === floorId);
  return objects
    .filter((object) => {
      const mirrored = mirrorPoint(object, symmetry);
      return !objects.some(
        (other) =>
          other.typeId === object.typeId &&
          close(other.x, mirrored.x, tolerance) &&
          close(other.y, mirrored.y, tolerance) &&
          ((close(other.width, object.width, tolerance) && close(other.height, object.height, tolerance)) ||
            (close(other.width, object.height, tolerance) && close(other.height, object.width, tolerance))),
      );
    })
    .map((o) => o.id);
}
