import { SCHEMA_VERSION, type MapObject, type Project, type Units } from './schema';

export type IdGenerator = () => string;

export const createId: IdGenerator = () => crypto.randomUUID();

export const DEFAULT_GRID_SIZE = 1;
export const DEFAULT_OBJECT_FILL = '#4c8dff';
/** No real-world unit assumed: distances read in map units until the user names one. */
export const DEFAULT_UNITS: Units = { name: '', scale: 1, speed: 0 };

/** A new project with a single ground floor "1F" (decided in Phase 2). */
export function createProject(options: { name: string; newId?: IdGenerator }): Project {
  const newId = options.newId ?? createId;
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId(),
    name: options.name,
    grid: { size: DEFAULT_GRID_SIZE },
    floors: [{ id: newId(), name: '1F', level: 0, kind: 'floor' }],
    objects: [],
    connections: [],
    assets: [],
    notes: [],
    links: [],
    genres: [],
    modes: [],
    objectTypes: [],
    routes: [],
    units: { ...DEFAULT_UNITS },
    symmetry: { mode: 'none', x: 0, y: 0 },
    layers: [{ id: newId(), name: '', visible: true, locked: false }],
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
