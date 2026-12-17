/**
 * English messages. This file is the source of truth for message keys:
 * every other locale must have exactly the same shape (see Messages).
 */
export const en = {
  app: {
    name: 'LevelCraft',
  },
  common: {
    notImplemented: '{{label}} — not implemented yet',
  },
  toolbar: {
    newProject: 'New project',
    open: 'Open',
    save: 'Save',
    export: 'Export',
    undo: 'Undo',
    redo: 'Redo',
    tools: 'Tools',
    toolSelect: 'Select (V)',
    toolPan: 'Pan (H)',
    toolRect: 'Rectangle (R)',
    grid: 'Show grid',
    snap: 'Snap to grid',
    zoom: 'Zoom',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    resetView: 'Reset view (100%)',
    language: 'Language',
  },
  floors: {
    title: 'Floors',
    add: 'Add floor',
    empty: 'No floors yet.',
  },
  objects: {
    title: 'Objects',
    empty: 'No objects on this floor. Pick the Rectangle tool (R) and drag on the canvas.',
  },
  objectKinds: {
    rect: 'Rectangle',
  },
  status: {
    grid: 'Grid {{size}}',
    snapOn: 'Snap on (Alt: off)',
    snapOff: 'Snap off',
  },
  properties: {
    title: 'Properties',
    nothingSelected: 'Nothing selected',
    hint: 'Select an object on the canvas to edit its properties.',
  },
  canvas: {
    label: 'Map canvas',
  },
};

export type Messages = typeof en;
