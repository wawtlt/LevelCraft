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
    toolConnect: 'Connection (C)',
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
      'Delete "{{name}}"? The {{n}} object(s) on this floor will be deleted too, and {{m}} connection stop(s) will be removed. This cannot be undone.',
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
  connections: {
    title: 'Connections',
    empty: 'No connections yet. Pick the Connection tool (C) to link floors.',
    addStop: 'Add a floor to this elevator',
    delete: 'Delete connection',
    deleteMessage: 'Delete "{{name}}"? This cannot be undone.',
  },
  connectionKinds: {
    stairs: 'Stairs',
    elevator: 'Elevator',
    ladder: 'Ladder',
    ramp: 'Ramp',
    drop: 'Drop',
    warp: 'Warp',
  },
  connectTool: {
    kind: 'Connection type',
    oneWay: 'One-way',
    stepStart: 'Click the start point on {{floor}}.',
    stepFloor: 'Choose the destination floor:',
    stepEnd: 'Click the end point on {{floor}}.',
    stepMore: 'Add another floor, or finish:',
    done: 'Done',
    noDestination: 'No floor to connect to from here. Add a floor or switch floors first.',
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
