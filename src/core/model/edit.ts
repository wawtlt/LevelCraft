import { clean } from '../geometry/transform';
import { validateConnection } from './connectionRules';
import { dropDanglingLinks, noteRect } from './notes';
import { MapObjectSchema, type Connection, type MapObject, type Project } from './schema';

/**
 * Editing operations on objects and connection stops. Pure: they return a new project.
 * Invalid results throw EditError, so the document never holds invalid data.
 */

export class EditError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EditError';
  }
}

export interface StopRef {
  connectionId: string;
  index: number;
}

/**
 * A set of editable items: objects, individual connection stops, notes, link lines and routes.
 * `noteIds` / `linkIds` / `routeIds` may be left out (= none).
 */
export interface ItemRefs {
  objectIds: readonly string[];
  stops: readonly StopRef[];
  noteIds?: readonly string[];
  linkIds?: readonly string[];
  routeIds?: readonly string[];
}

export const EMPTY_ITEMS: ItemRefs = { objectIds: [], stops: [] };

export const noteIdsOf = (items: ItemRefs): readonly string[] => items.noteIds ?? [];
export const linkIdsOf = (items: ItemRefs): readonly string[] => items.linkIds ?? [];
export const routeIdsOf = (items: ItemRefs): readonly string[] => items.routeIds ?? [];

/** Number of items of every kind. */
export function itemCount(items: ItemRefs): number {
  return items.objectIds.length + items.stops.length + noteIdsOf(items).length + linkIdsOf(items).length + routeIdsOf(items).length;
}

export function isEmptyItems(items: ItemRefs): boolean {
  return itemCount(items) === 0;
}

function stopKeysByConnection(stops: readonly StopRef[]): Map<string, Set<number>> {
  const map = new Map<string, Set<number>>();
  for (const { connectionId, index } of stops) {
    if (!map.has(connectionId)) map.set(connectionId, new Set());
    map.get(connectionId)!.add(index);
  }
  return map;
}

function assertConnection(project: Project, connection: Connection): void {
  const problems = validateConnection(project.floors, connection);
  if (problems.length > 0) throw new EditError(problems.join('; '));
}

/** Moves objects, stops, notes and routes by (dx, dy) map units (links follow their ends). */
export function translateItems(project: Project, items: ItemRefs, dx: number, dy: number): Project {
  if (isEmptyItems(items) || (dx === 0 && dy === 0)) return project;
  const objectIds = new Set(items.objectIds);
  const noteIds = new Set(noteIdsOf(items));
  const routeIds = new Set(routeIdsOf(items));
  const stops = stopKeysByConnection(items.stops);
  return {
    ...project,
    routes:
      routeIds.size === 0
        ? project.routes
        : project.routes.map((r) =>
            routeIds.has(r.id) ? { ...r, points: r.points.map((p) => ({ x: clean(p.x + dx), y: clean(p.y + dy) })) } : r,
          ),
    notes:
      noteIds.size === 0
        ? project.notes
        : project.notes.map((n) => (noteIds.has(n.id) ? { ...n, x: clean(n.x + dx), y: clean(n.y + dy) } : n)),
    objects: project.objects.map((o) =>
      objectIds.has(o.id) ? { ...o, x: clean(o.x + dx), y: clean(o.y + dy) } : o,
    ),
    connections: project.connections.map((c) => {
      const indexes = stops.get(c.id);
      if (!indexes) return c;
      return {
        ...c,
        stops: c.stops.map((s, i) => (indexes.has(i) ? { ...s, x: clean(s.x + dx), y: clean(s.y + dy) } : s)),
      };
    }),
  };
}

export type ObjectPatch = Partial<Pick<MapObject, 'name' | 'x' | 'y' | 'width' | 'height' | 'rotation' | 'fill'>>;

/** Updates editable fields of one object (validated: positive size, finite numbers, #hex color). */
export function updateObject(project: Project, objectId: string, patch: ObjectPatch): Project {
  const current = project.objects.find((o) => o.id === objectId);
  if (!current) throw new EditError(`Unknown object "${objectId}"`);
  const result = MapObjectSchema.safeParse({ ...current, ...patch });
  if (!result.success) throw new EditError(result.error.issues.map((i) => i.message).join('; '));
  return { ...project, objects: project.objects.map((o) => (o.id === objectId ? result.data : o)) };
}

export type ConnectionPatch = Partial<Pick<Connection, 'name' | 'oneWay'>>;

export function updateConnection(project: Project, connectionId: string, patch: ConnectionPatch): Project {
  const current = project.connections.find((c) => c.id === connectionId);
  if (!current) throw new EditError(`Unknown connection "${connectionId}"`);
  const updated = { ...current, ...patch };
  assertConnection(project, updated);
  return { ...project, connections: project.connections.map((c) => (c.id === connectionId ? updated : c)) };
}

/** Sets the exact position of one connection stop. */
export function setStopPosition(project: Project, ref: StopRef, x: number, y: number): Project {
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new EditError('Position must be finite');
  const stop = project.connections.find((c) => c.id === ref.connectionId)?.stops[ref.index];
  if (!stop) throw new EditError('Unknown connection stop');
  return translateItems(project, { objectIds: [], stops: [ref] }, x - stop.x, y - stop.y);
}

/**
 * Deletes objects, connection stops, notes, links and routes. A connection that would keep fewer than
 * two stops is deleted as a whole (a staircase with one end connects nothing). Links of deleted
 * objects / notes are deleted too, so no link ever points at nothing.
 */
export function removeItems(project: Project, items: ItemRefs): Project {
  if (isEmptyItems(items)) return project;
  const objectIds = new Set(items.objectIds);
  const noteIds = new Set(noteIdsOf(items));
  const linkIds = new Set(linkIdsOf(items));
  const routeIds = new Set(routeIdsOf(items));
  const stops = stopKeysByConnection(items.stops);
  return dropDanglingLinks({
    ...project,
    routes: routeIds.size === 0 ? project.routes : project.routes.filter((r) => !routeIds.has(r.id)),
    objects: project.objects.filter((o) => !objectIds.has(o.id)),
    notes: project.notes.filter((n) => !noteIds.has(n.id)),
    links: project.links.filter((l) => !linkIds.has(l.id)),
    connections: project.connections.flatMap((c) => {
      const indexes = stops.get(c.id);
      if (!indexes) return [c];
      const remaining = c.stops.filter((_, i) => !indexes.has(i));
      return remaining.length >= 2 ? [{ ...c, stops: remaining }] : [];
    }),
  });
}

/** Floor of a link end, or undefined when the end does not exist. */
function endFloor(project: Project, kind: 'object' | 'note', id: string): string | undefined {
  return kind === 'object' ? project.objects.find((o) => o.id === id)?.floorId : project.notes.find((n) => n.id === id)?.floorId;
}

/**
 * Drops references to items that no longer exist, are not on the floor (e.g. after undo) or
 * are on a hidden or locked layer. A link stays selectable while at least one of its ends is
 * on the floor.
 */
export function pruneItems(project: Project, items: ItemRefs, floorId: string): ItemRefs {
  const editable = new Set(project.layers.filter((l) => l.visible && !l.locked).map((l) => l.id));
  const bottom = project.layers[0]!.id;
  const usable = (item: { floorId: string; layerId?: string | undefined }) => item.floorId === floorId && editable.has(item.layerId ?? bottom);
  const objectIds = items.objectIds.filter((id) => project.objects.some((o) => o.id === id && usable(o)));
  const stops = items.stops.filter(
    (ref) => project.connections.find((c) => c.id === ref.connectionId)?.stops[ref.index]?.floorId === floorId,
  );
  const noteIds = noteIdsOf(items).filter((id) => project.notes.some((n) => n.id === id && usable(n)));
  const linkIds = linkIdsOf(items).filter((id) => {
    const link = project.links.find((l) => l.id === id);
    return (
      link !== undefined &&
      (endFloor(project, link.from.kind, link.from.id) === floorId || endFloor(project, link.to.kind, link.to.id) === floorId)
    );
  });
  const routeIds = routeIdsOf(items).filter((id) => project.routes.some((r) => r.id === id && usable(r)));
  const unchanged =
    objectIds.length === items.objectIds.length &&
    stops.length === items.stops.length &&
    noteIds.length === noteIdsOf(items).length &&
    linkIds.length === linkIdsOf(items).length &&
    routeIds.length === routeIdsOf(items).length;
  if (unchanged) return items;
  return {
    objectIds,
    stops,
    ...(items.noteIds ? { noteIds } : {}),
    ...(items.linkIds ? { linkIds } : {}),
    ...(items.routeIds ? { routeIds } : {}),
  };
}

/** The selection rectangle of a note (collapsed notes: the title bar). */
export { noteRect };
