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
import { distanceToSegment } from '@/core/geometry/linkGeometry';
import { linkIdsOf, noteIdsOf, routeIdsOf, type ItemRefs, type StopRef } from '@/core/model/edit';
import { routeSegments, routesOnFloor } from '@/core/model/routes';
import { NOTE_TITLE_HEIGHT, noteRect } from '@/core/model/notes';
import { objectsOnFloor } from '@/core/model/project';
import type { LinkEnd, MapObject, Note, Project, Route } from '@/core/model/schema';
import { MARKER_RADIUS } from '@/features/connections/connectionStyle';
import { layoutLinks } from '@/features/links/linkLayout';

/** Half size of a resize handle square, in screen pixels. */
export const HANDLE_SIZE = 4;
/** Extra pointer tolerance around handles and markers, in screen pixels. */
export const HIT_SLOP = 3;
/** Distance of the rotation handle above the top edge, in screen pixels. */
export const ROTATE_OFFSET = 22;

/** Pointer distance that still hits a link line, in screen pixels. */
export const LINK_HIT_DISTANCE = 5;
/** Radius of the marker at a link's far end (other floor), in screen pixels. */
export const FAR_END_RADIUS = 5;

export type Hit =
  | { type: 'resize'; objectId: string; handle: ResizeHandle }
  | { type: 'rotate'; objectId: string }
  | { type: 'stop'; ref: StopRef }
  | { type: 'object'; objectId: string }
  | { type: 'noteResize'; noteId: string; handle: ResizeHandle }
  | { type: 'noteToggle'; noteId: string }
  | { type: 'note'; noteId: string }
  | { type: 'link'; linkId: string }
  | { type: 'farEnd'; linkId: string; end: LinkEnd }
  | { type: 'route'; routeId: string }
  /** A point of the selected route (drag to move, double-click to delete). */
  | { type: 'routePoint'; routeId: string; index: number }
  /** The middle of a segment of the selected route: drag to add a point there. */
  | { type: 'routeInsert'; routeId: string; index: number };

/** Pointer distance that still hits a route line, in screen pixels. */
export const ROUTE_HIT_DISTANCE = 5;
/** Radius of a route point handle, in screen pixels. */
export const ROUTE_POINT_RADIUS = 4.5;
/** Segments shorter than this (screen px) get no "add point" handle. */
export const MIN_INSERT_SEGMENT = 24;

export interface HitContext {
  project: Project;
  floorId: string;
  viewport: Viewport;
  selection: ItemRefs;
  /** Notes and link lines are shown (and can be hit). Default true. */
  annotations?: boolean;
}

/** The one selected object, when exactly one object (and nothing else) is selected. */
export function singleSelectedObject(project: Project, selection: ItemRefs): MapObject | null {
  if (selection.objectIds.length !== 1 || selection.stops.length > 0) return null;
  if (noteIdsOf(selection).length > 0 || linkIdsOf(selection).length > 0 || routeIdsOf(selection).length > 0) return null;
  return project.objects.find((o) => o.id === selection.objectIds[0]) ?? null;
}

/** The one selected note (expanded notes only can be resized). */
export function singleSelectedNote(project: Project, selection: ItemRefs): Note | null {
  const noteIds = noteIdsOf(selection);
  if (
    noteIds.length !== 1 ||
    selection.objectIds.length > 0 ||
    selection.stops.length > 0 ||
    linkIdsOf(selection).length > 0 ||
    routeIdsOf(selection).length > 0
  ) {
    return null;
  }
  return project.notes.find((n) => n.id === noteIds[0]) ?? null;
}

/** The one selected route (its points can be edited). */
export function singleSelectedRoute(project: Project, selection: ItemRefs): Route | null {
  const routeIds = routeIdsOf(selection);
  if (
    routeIds.length !== 1 ||
    selection.objectIds.length > 0 ||
    selection.stops.length > 0 ||
    noteIdsOf(selection).length > 0 ||
    linkIdsOf(selection).length > 0
  ) {
    return null;
  }
  return project.routes.find((r) => r.id === routeIds[0]) ?? null;
}

/** Screen positions of a route's point handles and "add point" handles (segment middles). */
export function routeHandles(route: Route, viewport: Viewport) {
  const points = route.points.map((p, index) => ({ index, point: worldToScreen(viewport, p) }));
  const inserts = routeSegments(route).flatMap(([a, b], i) => {
    const sa = worldToScreen(viewport, a);
    const sb = worldToScreen(viewport, b);
    if (Math.hypot(sb.x - sa.x, sb.y - sa.y) < MIN_INSERT_SEGMENT) return [];
    return [{ index: i + 1, point: { x: (sa.x + sb.x) / 2, y: (sa.y + sb.y) / 2 } }];
  });
  return { points, inserts };
}

/** The route line under the pointer (topmost first). */
export function hitRouteLine(screen: Point, project: Project, floorId: string, viewport: Viewport): Route | null {
  const routes = routesOnFloor(project, floorId);
  for (let i = routes.length - 1; i >= 0; i--) {
    const route = routes[i]!;
    for (const [a, b] of routeSegments(route)) {
      if (distanceToSegment(screen, worldToScreen(viewport, a), worldToScreen(viewport, b)) <= ROUTE_HIT_DISTANCE) return route;
    }
  }
  return null;
}

/** Screen positions of a note's resize handles (no rotation handle). */
export function noteHandles(note: Note, viewport: Viewport) {
  const rect = noteRect(note);
  return RESIZE_HANDLES.map((handle) => ({ handle, point: worldToScreen(viewport, toWorld(rect, handleLocal(rect, handle))) }));
}

export function notesOnFloor(project: Project, floorId: string): Note[] {
  return project.notes.filter((n) => n.floorId === floorId);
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

/** The object or note under the pointer (link tool), ignoring handles, stops and lines. */
export function hitLinkable(screen: Point, ctx: HitContext): LinkEnd | null {
  const hit = hitTest(screen, { ...ctx, selection: { objectIds: [], stops: [] }, skipLinks: true });
  if (hit?.type === 'object') return { kind: 'object', id: hit.objectId };
  if (hit?.type === 'note' || hit?.type === 'noteToggle') return { kind: 'note', id: hit.noteId };
  return null;
}

/**
 * What is under the pointer (screen coordinates), in priority order: transform handles of
 * the single selected object or note → connection stops → far-end markers → link lines →
 * notes → objects (topmost first).
 */
export function hitTest(screen: Point, ctx: HitContext & { skipLinks?: boolean }): Hit | null {
  const annotations = ctx.annotations ?? true;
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

  const note = annotations ? singleSelectedNote(ctx.project, ctx.selection) : null;
  if (note && note.floorId === ctx.floorId && !note.collapsed) {
    for (const { handle, point } of noteHandles(note, ctx.viewport)) {
      const reach = HANDLE_SIZE + HIT_SLOP;
      if (Math.abs(screen.x - point.x) <= reach && Math.abs(screen.y - point.y) <= reach) {
        return { type: 'noteResize', noteId: note.id, handle };
      }
    }
  }

  const route = singleSelectedRoute(ctx.project, ctx.selection);
  if (route && route.floorId === ctx.floorId) {
    const { points, inserts } = routeHandles(route, ctx.viewport);
    for (let i = points.length - 1; i >= 0; i--) {
      const { index, point } = points[i]!;
      if (Math.hypot(screen.x - point.x, screen.y - point.y) <= ROUTE_POINT_RADIUS + HIT_SLOP) {
        return { type: 'routePoint', routeId: route.id, index };
      }
    }
    for (const { index, point } of inserts) {
      if (Math.hypot(screen.x - point.x, screen.y - point.y) <= ROUTE_POINT_RADIUS + HIT_SLOP) {
        return { type: 'routeInsert', routeId: route.id, index };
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

  if (annotations && !ctx.skipLinks) {
    const links = layoutLinks(ctx.project, ctx.floorId);
    for (let i = links.length - 1; i >= 0; i--) {
      const { link, start, end, far } = links[i]!;
      const a = worldToScreen(ctx.viewport, start);
      const b = worldToScreen(ctx.viewport, end);
      if (far) {
        const marker = far.at === 'to' ? b : a;
        if (Math.hypot(screen.x - marker.x, screen.y - marker.y) <= FAR_END_RADIUS + HIT_SLOP) {
          return { type: 'farEnd', linkId: link.id, end: far.end };
        }
      }
      if (distanceToSegment(screen, a, b) <= LINK_HIT_DISTANCE) return { type: 'link', linkId: link.id };
    }
  }

  if (!ctx.skipLinks) {
    const line = hitRouteLine(screen, ctx.project, ctx.floorId, ctx.viewport);
    if (line) return { type: 'route', routeId: line.id };
  }

  if (annotations) {
    const notes = notesOnFloor(ctx.project, ctx.floorId);
    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i]!;
      const rect = noteRect(n);
      if (!rectContainsPoint(rect, world)) continue;
      const left = n.x - n.width / 2;
      const top = n.y - n.height / 2;
      // The chevron square at the left of the title bar folds / unfolds the note.
      if (world.x <= left + NOTE_TITLE_HEIGHT && world.y <= top + NOTE_TITLE_HEIGHT) return { type: 'noteToggle', noteId: n.id };
      return { type: 'note', noteId: n.id };
    }
  }

  const objects = objectsOnFloor(ctx.project, ctx.floorId);
  for (let i = objects.length - 1; i >= 0; i--) {
    if (rectContainsPoint(objects[i]!, world)) return { type: 'object', objectId: objects[i]!.id };
  }
  return null;
}

/** Items touched by a selection box (world bounds) on a floor. */
export function itemsInBounds(project: Project, floorId: string, bounds: Bounds, annotations = true): ItemRefs {
  return {
    routeIds: routesOnFloor(project, floorId)
      .filter((r) => boundsIntersect(pointsBounds(r.points), bounds))
      .map((r) => r.id),
    noteIds: annotations
      ? notesOnFloor(project, floorId)
          .filter((n) => boundsIntersect(rectBounds(noteRect(n)), bounds))
          .map((n) => n.id)
      : [],
    objectIds: objectsOnFloor(project, floorId)
      .filter((o) => boundsIntersect(rectBounds(o), bounds))
      .map((o) => o.id),
    stops: stopsOnFloor(project.connections, floorId)
      .filter(({ stop }) => boundsContainPoint(bounds, stop))
      .map(({ connection, index }) => ({ connectionId: connection.id, index })),
  };
}

function pointsBounds(points: readonly Point[]): Bounds {
  return {
    minX: Math.min(...points.map((p) => p.x)),
    minY: Math.min(...points.map((p) => p.y)),
    maxX: Math.max(...points.map((p) => p.x)),
    maxY: Math.max(...points.map((p) => p.y)),
  };
}

/**
 * Point that snapping aligns while dragging: an object's / note's top-left, a stop itself, or
 * a route's first point.
 */
export function moveAnchor(project: Project, hit: Hit): Point | null {
  if (hit.type === 'route') {
    const first = project.routes.find((r) => r.id === hit.routeId)?.points[0];
    return first ? { x: first.x, y: first.y } : null;
  }
  if (hit.type === 'stop') {
    const stop = project.connections.find((c) => c.id === hit.ref.connectionId)?.stops[hit.ref.index];
    return stop ? { x: stop.x, y: stop.y } : null;
  }
  if (hit.type === 'note' || hit.type === 'noteToggle') {
    const note = project.notes.find((n) => n.id === hit.noteId);
    return note ? { x: note.x - note.width / 2, y: note.y - note.height / 2 } : null;
  }
  if (hit.type !== 'object') return null;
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

/** Every object, connection stop, note and route on a floor (Ctrl+A). */
export function allItemsOnFloor(project: Project, floorId: string, annotations = true): ItemRefs {
  return {
    routeIds: routesOnFloor(project, floorId).map((r) => r.id),
    noteIds: annotations ? notesOnFloor(project, floorId).map((n) => n.id) : [],
    objectIds: objectsOnFloor(project, floorId).map((o) => o.id),
    stops: stopsOnFloor(project.connections, floorId).map(({ connection, index }) => ({
      connectionId: connection.id,
      index,
    })),
  };
}
