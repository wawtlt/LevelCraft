import { SCHEMA_VERSION, type MapObject, type Project } from './schema';

export type IdGenerator = () => string;

export const createId: IdGenerator = () => crypto.randomUUID();

export const DEFAULT_GRID_SIZE = 1;
export const DEFAULT_OBJECT_FILL = '#4c8dff';

/**
 * A new project with a single ground floor.
 * Provisional until Phase 2 decides the default floor set (see docs/ARCHITECTURE.md).
 */
export function createProject(options: { name: string; floorName: string; newId?: IdGenerator }): Project {
  const newId = options.newId ?? createId;
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId(),
    name: options.name,
    grid: { size: DEFAULT_GRID_SIZE },
    floors: [{ id: newId(), name: options.floorName, level: 0 }],
    objects: [],
  };
}

export class UnknownFloorError extends Error {
  constructor(floorId: string) {
    super(`Unknown floor "${floorId}"`);
    this.name = 'UnknownFloorError';
  }
}

/** Returns a new project with the object appended. Never mutates the input. */
export function addObject(project: Project, object: MapObject): Project {
  if (!project.floors.some((floor) => floor.id === object.floorId)) {
    throw new UnknownFloorError(object.floorId);
  }
  return { ...project, objects: [...project.objects, object] };
}

export function objectsOnFloor(project: Project, floorId: string): MapObject[] {
  return project.objects.filter((object) => object.floorId === floorId);
}
