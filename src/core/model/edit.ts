import { clean } from '../geometry/transform';
import { validateConnection } from './connectionRules';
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

/** A set of editable items: objects and individual connection stops. */
export interface ItemRefs {
  objectIds: readonly string[];
  stops: readonly StopRef[];
}

export const EMPTY_ITEMS: ItemRefs = { objectIds: [], stops: [] };

export function isEmptyItems(items: ItemRefs): boolean {
  return items.objectIds.length === 0 && items.stops.length === 0;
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

/** Moves objects and stops by (dx, dy) map units. */
export function translateItems(project: Project, items: ItemRefs, dx: number, dy: number): Project {
  if (isEmptyItems(items) || (dx === 0 && dy === 0)) return project;
  const objectIds = new Set(items.objectIds);
  const stops = stopKeysByConnection(items.stops);
  return {
    ...project,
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
 * Deletes objects and connection stops. A connection that would keep fewer than two stops is
 * deleted as a whole (a staircase with one end connects nothing).
 */
export function removeItems(project: Project, items: ItemRefs): Project {
  if (isEmptyItems(items)) return project;
  const objectIds = new Set(items.objectIds);
  const stops = stopKeysByConnection(items.stops);
  return {
    ...project,
    objects: project.objects.filter((o) => !objectIds.has(o.id)),
    connections: project.connections.flatMap((c) => {
      const indexes = stops.get(c.id);
      if (!indexes) return [c];
      const remaining = c.stops.filter((_, i) => !indexes.has(i));
      return remaining.length >= 2 ? [{ ...c, stops: remaining }] : [];
    }),
  };
}

/** Drops references to items that no longer exist (e.g. after undo). */
export function pruneItems(project: Project, items: ItemRefs, floorId: string): ItemRefs {
  const objectIds = items.objectIds.filter((id) => project.objects.some((o) => o.id === id && o.floorId === floorId));
  const stops = items.stops.filter(
    (ref) => project.connections.find((c) => c.id === ref.connectionId)?.stops[ref.index]?.floorId === floorId,
  );
  return objectIds.length === items.objectIds.length && stops.length === items.stops.length
    ? items
    : { objectIds, stops };
}
