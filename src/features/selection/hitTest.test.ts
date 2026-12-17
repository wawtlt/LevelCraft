import { describe, expect, it } from 'vitest';
import { addConnection } from '@/core/model/connections';
import { EMPTY_ITEMS } from '@/core/model/edit';
import { addFloor } from '@/core/model/floors';
import { addObject, createProject } from '@/core/model/project';
import type { MapObject, Project } from '@/core/model/schema';
import { hitTest, itemsInBounds, moveAnchor, resizeCursor, singleSelectedObject } from './hitTest';

// Viewport: origin at screen (0, 0), 10 px per unit.
const viewport = { offsetX: 0, offsetY: 0, scale: 10 };

function setup() {
  let n = 0;
  const newId = () => `id-${++n}`;
  let project: Project = createProject({ name: 'T', newId });
  project = addFloor(project, 'above', newId).project;
  const g = project.floors.find((f) => f.level === 0)!.id;
  const f2 = project.floors.find((f) => f.level === 1)!.id;
  const rect = (id: string, x: number, y: number, extra: Partial<MapObject> = {}): MapObject => ({
    id,
    floorId: g,
    kind: 'rect',
    name: id,
    x,
    y,
    width: 4,
    height: 2,
    rotation: 0,
    fill: '#4c8dff',
    properties: {},
    ...extra,
  });
  project = addObject(project, rect('bottom', 5, 5));
  project = addObject(project, rect('top', 6, 5));
  project = addObject(project, rect('upstairs', 5, 5, { floorId: f2 }));
  project = addConnection(project, {
    id: 'st',
    kind: 'stairs',
    name: 'st',
    oneWay: false,
    stops: [
      { floorId: g, x: 6, y: 5 },
      { floorId: f2, x: 1, y: 1 },
    ],
    properties: {},
  });
  return { project, g, f2 };
}

describe('hitTest', () => {
  it('prefers connection stops over objects', () => {
    const { project, g } = setup();
    expect(hitTest({ x: 61, y: 50 }, { project, floorId: g, viewport, selection: EMPTY_ITEMS })).toEqual({
      type: 'stop',
      ref: { connectionId: 'st', index: 0 },
    });
  });

  it('returns the topmost object under the pointer', () => {
    const { project, g } = setup();
    // x = 3.5 is inside "bottom" (3..7) only; x = 7.5 inside "top" (4..8) only; x = 4.5 in both.
    const at = (x: number) => hitTest({ x: x * 10, y: 45 }, { project, floorId: g, viewport, selection: EMPTY_ITEMS });
    expect(at(3.5)).toEqual({ type: 'object', objectId: 'bottom' });
    expect(at(7.5)).toEqual({ type: 'object', objectId: 'top' });
    expect(at(4.5)).toEqual({ type: 'object', objectId: 'top' });
    expect(at(20)).toBeNull();
  });

  it('only sees items on the given floor', () => {
    const { project, f2 } = setup();
    expect(hitTest({ x: 50, y: 50 }, { project, floorId: f2, viewport, selection: EMPTY_ITEMS })).toEqual({
      type: 'object',
      objectId: 'upstairs',
    });
  });

  it('finds resize and rotate handles of the single selected object first', () => {
    const { project, g } = setup();
    const selection = { objectIds: ['bottom'], stops: [] };
    const ctx = { project, floorId: g, viewport, selection };
    // "bottom" spans x 3..7, y 4..6 → east handle at (70, 50), rotate handle 22 px above (50, 40).
    expect(hitTest({ x: 71, y: 51 }, ctx)).toEqual({ type: 'resize', objectId: 'bottom', handle: 'e' });
    expect(hitTest({ x: 30, y: 60 }, ctx)).toEqual({ type: 'resize', objectId: 'bottom', handle: 'sw' });
    expect(hitTest({ x: 50, y: 18 }, ctx)).toEqual({ type: 'rotate', objectId: 'bottom' });
  });

  it('shows no handles for multi-selections', () => {
    const { project, g } = setup();
    const selection = { objectIds: ['bottom', 'top'], stops: [] };
    expect(singleSelectedObject(project, selection)).toBeNull();
    expect(hitTest({ x: 50, y: 18 }, { project, floorId: g, viewport, selection })).toBeNull();
  });
});

describe('itemsInBounds', () => {
  it('selects intersecting objects and contained stops on the floor', () => {
    const { project, g } = setup();
    expect(itemsInBounds(project, g, { minX: 0, minY: 0, maxX: 3.5, maxY: 4.5 })).toEqual({
      objectIds: ['bottom'],
      stops: [],
    });
    expect(itemsInBounds(project, g, { minX: 5.5, minY: 4.5, maxX: 6.5, maxY: 5.5 })).toEqual({
      objectIds: ['bottom', 'top'],
      stops: [{ connectionId: 'st', index: 0 }],
    });
  });
});

describe('moveAnchor / resizeCursor', () => {
  it('anchors objects at their bounds corner and stops at themselves', () => {
    const { project } = setup();
    expect(moveAnchor(project, { type: 'object', objectId: 'bottom' })).toEqual({ x: 3, y: 4 });
    expect(moveAnchor(project, { type: 'stop', ref: { connectionId: 'st', index: 1 } })).toEqual({ x: 1, y: 1 });
  });

  it('rotates resize cursors with the object', () => {
    expect(resizeCursor('e', 0)).toBe('ew-resize');
    expect(resizeCursor('e', 90)).toBe('ns-resize');
    expect(resizeCursor('se', 0)).toBe('nwse-resize');
    expect(resizeCursor('ne', 0)).toBe('nesw-resize');
  });
});
