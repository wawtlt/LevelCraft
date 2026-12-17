import { detachFloorFromConnections } from './connections';
import { dropDanglingLinks } from './notes';
import { createId, type IdGenerator } from './project';
import type { Floor, FloorKind, Project } from './schema';

/**
 * Floor operations. All functions are pure: they return a new project and never mutate.
 *
 * Levels are kept contiguous after every operation (see normalizeLevels):
 *   basements -1, -2, ...   ground and above 0, 1, 2, ...   roof = topmost
 * Floors are always referenced by id, so level changes never break objects / connections.
 */

export type FloorCategory = 'basement' | 'ground' | 'upper' | 'roof';
export type FloorPosition = 'above' | 'basement' | 'roof';

export type FloorErrorCode = 'unknown-floor' | 'last-floor' | 'roof-exists' | 'roof-duplicate' | 'empty-name';

export class FloorOperationError extends Error {
  readonly code: FloorErrorCode;
  constructor(code: FloorErrorCode, detail?: string) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = 'FloorOperationError';
    this.code = code;
  }
}

/** The automatic label for a level: 1F, 2F, ... B1F, B2F, ... and RF for the roof. */
export function defaultFloorName(level: number, kind: FloorKind): string {
  if (kind === 'roof') return 'RF';
  return level >= 0 ? `${level + 1}F` : `B${-level}F`;
}

/** True when the floor still carries its automatic label (then it follows level changes). */
export function hasAutoName(floor: Floor): boolean {
  return floor.name === defaultFloorName(floor.level, floor.kind);
}

export function floorCategory(floor: Floor): FloorCategory {
  if (floor.kind === 'roof') return 'roof';
  if (floor.level < 0) return 'basement';
  return floor.level === 0 ? 'ground' : 'upper';
}

/** Floors ordered like a building section: roof first, deepest basement last. */
export function floorsTopDown(floors: readonly Floor[]): Floor[] {
  return [...floors].sort((a, b) => b.level - a.level);
}

export function findFloor(project: Project, floorId: string): Floor {
  const floor = project.floors.find((f) => f.id === floorId);
  if (!floor) throw new FloorOperationError('unknown-floor', floorId);
  return floor;
}

/**
 * Renumbers levels contiguously while keeping the order. Negative levels stay basements,
 * non-negative ones start at 0, the roof goes on top. Floors with an automatic name get the
 * new automatic name; user-chosen names are never touched.
 * Accepts temporary fractional levels (used to insert between two floors).
 */
export function normalizeLevels(floors: readonly Floor[]): Floor[] {
  const regular = floors.filter((f) => f.kind !== 'roof');
  const below = regular.filter((f) => f.level < 0).sort((a, b) => b.level - a.level);
  const above = regular.filter((f) => f.level >= 0).sort((a, b) => a.level - b.level);

  const next = new Map<string, number>();
  below.forEach((f, i) => next.set(f.id, -(i + 1)));
  above.forEach((f, i) => next.set(f.id, i));
  floors.filter((f) => f.kind === 'roof').forEach((f, i) => next.set(f.id, above.length + i));

  return floors.map((floor) => {
    const level = next.get(floor.id) ?? floor.level;
    if (level === floor.level) return floor;
    const name = hasAutoName(floor) ? defaultFloorName(level, floor.kind) : floor.name;
    return { ...floor, level, name };
  });
}

function withFloors(project: Project, floors: Floor[]): Project {
  return { ...project, floors: normalizeLevels(floors) };
}

function nameNewFloor(project: Project, floorId: string, name?: string): Project {
  return {
    ...project,
    floors: project.floors.map((f) =>
      f.id === floorId ? { ...f, name: name ?? defaultFloorName(f.level, f.kind) } : f,
    ),
  };
}

export interface FloorResult {
  project: Project;
  floor: Floor;
}

/**
 * Adds a floor:
 * - 'above': on top of the highest regular floor (the roof, if any, moves up)
 * - 'basement': below the deepest floor
 * - 'roof': the roof (only one allowed)
 */
export function addFloor(project: Project, position: FloorPosition, newId: IdGenerator = createId): FloorResult {
  const regularLevels = project.floors.filter((f) => f.kind !== 'roof').map((f) => f.level);
  let level: number;
  let kind: FloorKind = 'floor';

  switch (position) {
    case 'above':
      level = Math.max(-1, ...regularLevels) + 1;
      break;
    case 'basement':
      level = Math.min(0, ...regularLevels) - 1;
      break;
    case 'roof':
      if (project.floors.some((f) => f.kind === 'roof')) throw new FloorOperationError('roof-exists');
      kind = 'roof';
      level = Math.max(0, ...project.floors.map((f) => f.level)) + 1;
      break;
  }

  const id = newId();
  const added = nameNewFloor(withFloors(project, [...project.floors, { id, name: '', level, kind }]), id);
  return { project: added, floor: findFloor(added, id) };
}

/**
 * Duplicates a floor and its objects (with new ids). The copy goes directly above the source,
 * or directly below it for basements, so the ground floor stays at level 0.
 * Connections are not copied: where a copied staircase should lead is ambiguous.
 * `copyName` is used when the source has a custom name; auto-named sources get the automatic
 * name of the copy's level.
 */
export function duplicateFloor(
  project: Project,
  floorId: string,
  options: { copyName: (sourceName: string) => string; newId?: IdGenerator },
): FloorResult {
  const newId = options.newId ?? createId;
  const source = findFloor(project, floorId);
  if (source.kind === 'roof') throw new FloorOperationError('roof-duplicate');

  const id = newId();
  const tempLevel = source.level < 0 ? source.level - 0.5 : source.level + 0.5;
  const copy: Floor = { id, name: '', level: tempLevel, kind: 'floor' };
  // Objects and notes are copied with fresh ids; links between two copied items are copied too.
  const renamed = new Map<string, string>();
  const copiedObjects = project.objects
    .filter((o) => o.floorId === source.id)
    .map((o) => {
      renamed.set(`object:${o.id}`, newId());
      return { ...o, id: renamed.get(`object:${o.id}`)!, floorId: id, properties: structuredClone(o.properties) };
    });
  const copiedNotes = project.notes
    .filter((n) => n.floorId === source.id)
    .map((n) => {
      renamed.set(`note:${n.id}`, newId());
      return { ...n, id: renamed.get(`note:${n.id}`)!, floorId: id };
    });
  const copiedRoutes = project.routes
    .filter((r) => r.floorId === source.id)
    .map((r) => ({ ...r, id: newId(), floorId: id, points: r.points.map((p) => ({ ...p })) }));
  const copiedLinks = project.links.flatMap((l) => {
    const from = renamed.get(`${l.from.kind}:${l.from.id}`);
    const to = renamed.get(`${l.to.kind}:${l.to.id}`);
    return from && to ? [{ ...l, id: newId(), from: { ...l.from, id: from }, to: { ...l.to, id: to } }] : [];
  });

  const withCopy = withFloors(
    {
      ...project,
      objects: [...project.objects, ...copiedObjects],
      notes: [...project.notes, ...copiedNotes],
      links: [...project.links, ...copiedLinks],
      routes: [...project.routes, ...copiedRoutes],
    },
    [...project.floors, copy],
  );
  const named = nameNewFloor(withCopy, id, hasAutoName(source) ? undefined : options.copyName(source.name));
  return { project: named, floor: findFloor(named, id) };
}

/**
 * Removes a floor with every object, note and route on it (and their links). Connection stops on the
 * floor are dropped, and connections left with fewer than two stops are removed. The last
 * floor cannot be removed.
 */
export function removeFloor(project: Project, floorId: string): Project {
  findFloor(project, floorId);
  if (project.floors.length <= 1) throw new FloorOperationError('last-floor');
  return withFloors(
    dropDanglingLinks({
      ...project,
      objects: project.objects.filter((o) => o.floorId !== floorId),
      notes: project.notes.filter((n) => n.floorId !== floorId),
      routes: project.routes.filter((r) => r.floorId !== floorId),
      connections: detachFloorFromConnections(project.connections, floorId),
    }),
    project.floors.filter((f) => f.id !== floorId),
  );
}

/** Renames a floor. Only the label changes; the id (and every reference) stays. */
export function renameFloor(project: Project, floorId: string, name: string): Project {
  findFloor(project, floorId);
  const trimmed = name.trim();
  if (!trimmed) throw new FloorOperationError('empty-name');
  return { ...project, floors: project.floors.map((f) => (f.id === floorId ? { ...f, name: trimmed } : f)) };
}

/** The floor to show after `removedId` is deleted: the one below it, else the one above. */
export function neighborFloorId(floors: readonly Floor[], removedId: string): string | undefined {
  const ordered = floorsTopDown(floors);
  const index = ordered.findIndex((f) => f.id === removedId);
  if (index < 0) return ordered[0]?.id;
  return (ordered[index + 1] ?? ordered[index - 1])?.id;
}
