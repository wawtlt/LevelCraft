import {
  boundsContainPoint,
  boundsIntersect,
  HANDLE_DIRECTION,
  handleLocal,
  RESIZE_HANDLES,
  rectBounds,
  rectContainsPoint,
  toWorld,
  type Bounds,
  type ResizeHandle,
} from '@/core/geometry/transform';
import type { Point } from '@/core/geometry/types';
import { screenToWorld, worldToScreen, type Viewport } from '@/core/geometry/viewport';
import { stopsOnFloor } from '@/core/model/connections';
import type { ItemRefs, StopRef } from '@/core/model/edit';
import { objectsOnFloor } from '@/core/model/project';
import type { MapObject, Project } from '@/core/model/schema';
import { MARKER_RADIUS } from '@/features/connections/connectionStyle';

/** Half size of a resize handle square, in screen pixels. */
export const HANDLE_SIZE = 4;
/** Extra pointer tolerance around handles and markers, in screen pixels. */
export const HIT_SLOP = 3;
/** Distance of the rotation handle above the top edge, in screen pixels. */
export const ROTATE_OFFSET = 22;

export type Hit =
  | { type: 'resize'; objectId: string; handle: ResizeHandle }
  | { type: 'rotate'; objectId: string }
  | { type: 'stop'; ref: StopRef }
  | { type: 'object'; objectId: string };

export interface HitContext {
  project: Project;
  floorId: string;
  viewport: Viewport;
  selection: ItemRefs;
}

/** The one selected object, when exactly one object (and nothing else) is selected. */
export function singleSelectedObject(project: Project, selection: ItemRefs): MapObject | null {
  if (selection.objectIds.length !== 1 || selection.stops.length > 0) return null;
  return project.objects.find((o) => o.id === selection.objectIds[0]) ?? null;
}

/** Screen positions of the transform handles of a selected object. */
export function transformHandles(object: MapObject, viewport: Viewport) {
  const handles = RESIZE_HANDLES.map((handle) => ({
    handle,
    point: worldToScreen(viewport, toWorld(object, handleLocal(object, handle))),
  }));
  const topCenter = worldToScreen(viewport, toWorld(object, { x: 0, y: -object.height / 2 }));
  const rotate = worldToScreen(
    viewport,
    toWorld(object, { x: 0, y: -object.height / 2 - ROTATE_OFFSET / viewport.scale }),
  );
  return { handles, topCenter, rotate };
}

/**
 * What is under the pointer (screen coordinates), in priority order:
 * transform handles of the single selected object → connection stops → objects (topmost first).
 */
export function hitTest(screen: Point, ctx: HitContext): Hit | null {
  const single = singleSelectedObject(ctx.project, ctx.selection);
  if (single && single.floorId === ctx.floorId) {
    const { handles, rotate } = transformHandles(single, ctx.viewport);
    if (Math.hypot(screen.x - rotate.x, screen.y - rotate.y) <= HANDLE_SIZE + HIT_SLOP) {
      return { type: 'rotate', objectId: single.id };
    }
    for (const { handle, point } of handles) {
      const reach = HANDLE_SIZE + HIT_SLOP;
      if (Math.abs(screen.x - point.x) <= reach && Math.abs(screen.y - point.y) <= reach) {
        return { type: 'resize', objectId: single.id, handle };
      }
    }
  }

  const stops = stopsOnFloor(ctx.project.connections, ctx.floorId);
  for (let i = stops.length - 1; i >= 0; i--) {
    const { connection, stop, index } = stops[i]!;
    const p = worldToScreen(ctx.viewport, stop);
    if (Math.hypot(screen.x - p.x, screen.y - p.y) <= MARKER_RADIUS + HIT_SLOP) {
      return { type: 'stop', ref: { connectionId: connection.id, index } };
    }
  }

  const world = screenToWorld(ctx.viewport, screen);
  const objects = objectsOnFloor(ctx.project, ctx.floorId);
  for (let i = objects.length - 1; i >= 0; i--) {
    if (rectContainsPoint(objects[i]!, world)) return { type: 'object', objectId: objects[i]!.id };
  }
  return null;
}

/** Items touched by a selection box (world bounds) on a floor. */
export function itemsInBounds(project: Project, floorId: string, bounds: Bounds): ItemRefs {
  return {
    objectIds: objectsOnFloor(project, floorId)
      .filter((o) => boundsIntersect(rectBounds(o), bounds))
      .map((o) => o.id),
    stops: stopsOnFloor(project.connections, floorId)
      .filter(({ stop }) => boundsContainPoint(bounds, stop))
      .map(({ connection, index }) => ({ connectionId: connection.id, index })),
  };
}

/** Point that snapping aligns while dragging: an object's bounds top-left, or a stop itself. */
export function moveAnchor(project: Project, hit: Hit): Point | null {
  if (hit.type === 'stop') {
    const stop = project.connections.find((c) => c.id === hit.ref.connectionId)?.stops[hit.ref.index];
    return stop ? { x: stop.x, y: stop.y } : null;
  }
  const object = project.objects.find((o) => o.id === hit.objectId);
  if (!object) return null;
  const b = rectBounds(object);
  return { x: b.minX, y: b.minY };
}

const RESIZE_CURSORS = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'] as const;

/** CSS cursor for a resize handle, following the object's rotation. */
export function resizeCursor(handle: ResizeHandle, rotation: number): (typeof RESIZE_CURSORS)[number] {
  const d = HANDLE_DIRECTION[handle];
  const angle = (Math.atan2(d.y, d.x) * 180) / Math.PI + rotation;
  const bucket = ((Math.round(angle / 45) % 4) + 4) % 4;
  return RESIZE_CURSORS[bucket]!;
}

/** Every object and connection stop on a floor (Ctrl+A). */
export function allItemsOnFloor(project: Project, floorId: string): ItemRefs {
  return {
    objectIds: objectsOnFloor(project, floorId).map((o) => o.id),
    stops: stopsOnFloor(project.connections, floorId).map(({ connection, index }) => ({
      connectionId: connection.id,
      index,
    })),
  };
}
