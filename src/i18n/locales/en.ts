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
    cancel: 'Cancel',
    delete: 'Delete',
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
    addAbove: 'Floor',
    addBasement: 'Basement',
    addRoof: 'Roof',
    rename: 'Rename floor',
    renameHint: 'Double-click to rename',
    nameLabel: 'Floor name',
    duplicate: 'Duplicate floor (with objects)',
    delete: 'Delete floor',
    copyName: '{{name}} copy',
    objectCount: '{{n}} object(s)',
    deleteTitle: 'Delete floor',
    deleteMessage:
      'Delete "{{name}}"? The {{n}} object(s) on this floor will be deleted too. This cannot be undone.',
    category: {
      roof: 'Roof',
      upper: 'Upper',
      ground: 'Ground',
      basement: 'Basement',
    },
  },
  objects: {
    title: 'Objects',
    empty: 'No objects on this floor. Pick the Rectangle tool (R) and drag on the canvas.',
  },
  objectKinds: {
    rect: 'Rectangle',
  },
  status: {
    floor: 'Floor: {{name}}',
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
