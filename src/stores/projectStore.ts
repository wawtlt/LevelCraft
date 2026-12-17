import { create } from 'zustand';
import type { CenterRect } from '@/core/geometry/types';
import {
  addFloor,
  duplicateFloor,
  neighborFloorId,
  removeFloor,
  renameFloor,
  type FloorPosition,
} from '@/core/model/floors';
import { addConnection, addConnectionStop, removeConnection } from '@/core/model/connections';
import { addObject, createId, createProject, DEFAULT_OBJECT_FILL } from '@/core/model/project';
import type { Connection, ConnectionStop, Floor, MapObject, Project } from '@/core/model/schema';

interface ProjectState {
  /** The project document: the single source of truth for everything that gets saved. */
  project: Project;
  /** Floor currently shown on the canvas (UI state, not saved). */
  activeFloorId: string;

  setActiveFloor: (floorId: string) => void;
  /** Adds a floor and makes it active. */
  addFloor: (position: FloorPosition) => Floor;
  /** Duplicates a floor (with its objects) and makes the copy active. */
  duplicateFloor: (floorId: string, copyName: (sourceName: string) => string) => Floor;
  /** Removes a floor and its objects; the neighbor floor becomes active if needed. */
  removeFloor: (floorId: string) => void;
  renameFloor: (floorId: string, name: string) => void;

  /** Places a rectangle on the active floor and returns it. */
  addRect: (rect: CenterRect, name: string) => MapObject;

  addConnection: (connection: Connection) => void;
  addConnectionStop: (connectionId: string, stop: ConnectionStop) => void;
  removeConnection: (connectionId: string) => void;
}

function initialState(): Pick<ProjectState, 'project' | 'activeFloorId'> {
  // Project name is left empty (the UI shows a localized "Untitled").
  const project = createProject({ name: '' });
  return { project, activeFloorId: project.floors[0]!.id };
}

export const useProjectStore = create<ProjectState>()((set, get) => ({
  ...initialState(),

  setActiveFloor: (floorId) => {
    if (get().project.floors.some((f) => f.id === floorId)) set({ activeFloorId: floorId });
  },

  addFloor: (position) => {
    const result = addFloor(get().project, position);
    set({ project: result.project, activeFloorId: result.floor.id });
    return result.floor;
  },

  duplicateFloor: (floorId, copyName) => {
    const result = duplicateFloor(get().project, floorId, { copyName });
    set({ project: result.project, activeFloorId: result.floor.id });
    return result.floor;
  },

  removeFloor: (floorId) => {
    const { project, activeFloorId } = get();
    const nextActive = floorId === activeFloorId ? neighborFloorId(project.floors, floorId) : activeFloorId;
    const next = removeFloor(project, floorId);
    set({ project: next, activeFloorId: nextActive ?? next.floors[0]!.id });
  },

  renameFloor: (floorId, name) => set((s) => ({ project: renameFloor(s.project, floorId, name) })),

  addRect: (rect, name) => {
    const object: MapObject = {
      id: createId(),
      floorId: get().activeFloorId,
      kind: 'rect',
      name,
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      rotation: 0,
      fill: DEFAULT_OBJECT_FILL,
      properties: {},
    };
    set((s) => ({ project: addObject(s.project, object) }));
    return object;
  },

  addConnection: (connection) => set((s) => ({ project: addConnection(s.project, connection) })),
  addConnectionStop: (connectionId, stop) =>
    set((s) => ({ project: addConnectionStop(s.project, connectionId, stop) })),
  removeConnection: (connectionId) => set((s) => ({ project: removeConnection(s.project, connectionId) })),
}));
