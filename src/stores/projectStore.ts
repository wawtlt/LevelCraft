import { create } from 'zustand';
import type { CenterRect } from '@/core/geometry/types';
import { addObject, createId, createProject, DEFAULT_OBJECT_FILL } from '@/core/model/project';
import type { MapObject, Project } from '@/core/model/schema';

interface ProjectState {
  /** The project document: the single source of truth for everything that gets saved. */
  project: Project;
  /** Floor currently shown on the canvas (UI state, not saved). */
  activeFloorId: string;
  /** Places a rectangle on the active floor and returns it. */
  addRect: (rect: CenterRect, name: string) => MapObject;
}

function initialState(): Pick<ProjectState, 'project' | 'activeFloorId'> {
  // Project name is left empty (the UI shows a localized "Untitled"); "1F" is language-neutral.
  const project = createProject({ name: '', floorName: '1F' });
  return { project, activeFloorId: project.floors[0]!.id };
}

export const useProjectStore = create<ProjectState>()((set, get) => ({
  ...initialState(),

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
}));
