import { describe, expect, it } from 'vitest';
import { addConnection } from '@/core/model/connections';
import { EMPTY_ITEMS } from '@/core/model/edit';
import { addFloor } from '@/core/model/floors';
import { addObject, createProject } from '@/core/model/project';
import type { MapObject, Project } from '@/core/model/schema';
import { addLink, addNote, createLink, createNote } from '@/core/model/notes';
import { layoutLinks } from '@/features/links/linkLayout';
import { addRoute, createRoute } from '@/core/model/routes';
import { allItemsOnFloor, hitLinkable, hitTest, itemsInBounds, moveAnchor, resizeCursor, singleSelectedObject } from './hitTest';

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
      routeIds: [],
      noteIds: [],
      objectIds: ['bottom'],
      stops: [],
    });
    expect(itemsInBounds(project, g, { minX: 5.5, minY: 4.5, maxX: 6.5, maxY: 5.5 })).toEqual({
      routeIds: [],
      noteIds: [],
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

describe('notes and link lines', () => {
  /** Note at (20, 5) 6×4 on the ground floor, linked to "bottom"; another link to the floor above. */
  function annotated(withFar = true) {
    const { project, g } = setup();
    let next = addNote(project, createNote({ floorId: g, x: 20, y: 5, title: 'Memo', height: 4 }, () => 'n1'));
    next = addLink(next, createLink({ kind: 'object', id: 'bottom' }, { kind: 'note', id: 'n1' }, 'relation', () => 'l1'));
    if (withFar) next = addLink(next, createLink({ kind: 'note', id: 'n1' }, { kind: 'object', id: 'upstairs' }, 'relation', () => 'far'));
    return { project: next, g };
  }
  const ctx = (project: Project, g: string, extra = {}) => ({ project, floorId: g, viewport, selection: EMPTY_ITEMS, ...extra });

  it('hits notes, their fold toggle and resize handles of a selected note', () => {
    const { project, g } = annotated();
    expect(hitTest({ x: 200, y: 60 }, ctx(project, g))).toEqual({ type: 'note', noteId: 'n1' });
    // Title bar, left square (note left = 17, top = 3).
    expect(hitTest({ x: 173, y: 33 }, ctx(project, g))).toEqual({ type: 'noteToggle', noteId: 'n1' });
    const selected = ctx(project, g, { selection: { objectIds: [], stops: [], noteIds: ['n1'] } });
    expect(hitTest({ x: 230, y: 70 }, selected)).toEqual({ type: 'noteResize', noteId: 'n1', handle: 'se' });
    // Hidden annotations are not hit.
    expect(hitTest({ x: 200, y: 60 }, ctx(project, g, { annotations: false }))).toBeNull();
  });

  it('hits link lines between items and the far-end marker of links to other floors', () => {
    const { project, g } = annotated(false);
    // l1 runs from bottom's right edge (x = 7) to the note's left edge (x = 17) at y = 5.
    expect(hitTest({ x: 120, y: 52 }, ctx(project, g))).toEqual({ type: 'link', linkId: 'l1' });
    expect(hitTest({ x: 120, y: 62 }, ctx(project, g))).toBeNull();
    // The link to "upstairs" on the floor above ends in a marker that leads there.
    // (Without the stairs, whose stop sits on the same spot and would win.)
    const annotatedFar = annotated();
    const withFar = { ...annotatedFar, project: { ...annotatedFar.project, connections: [] } };
    const far = layoutLinks(withFar.project, withFar.g).find((l) => l.link.id === 'far')!;
    const marker = far.far!.at === 'to' ? far.end : far.start;
    expect(hitTest({ x: marker.x * 10 + 1, y: marker.y * 10 }, ctx(withFar.project, withFar.g))).toMatchObject({
      type: 'farEnd',
      end: { kind: 'object', id: 'upstairs' },
    });
  });

  it('the link tool picks objects and notes only', () => {
    const { project, g } = annotated();
    expect(hitLinkable({ x: 200, y: 60 }, ctx(project, g))).toEqual({ kind: 'note', id: 'n1' });
    expect(hitLinkable({ x: 35, y: 50 }, ctx(project, g))).toEqual({ kind: 'object', id: 'bottom' });
    expect(hitLinkable({ x: 120, y: 52 }, ctx(project, g))).toBeNull();
  });

  it('box selection and select-all include notes', () => {
    const { project, g } = annotated();
    expect(itemsInBounds(project, g, { minX: 18, minY: 4, maxX: 19, maxY: 6 }).noteIds).toEqual(['n1']);
    expect(itemsInBounds(project, g, { minX: 18, minY: 4, maxX: 19, maxY: 6 }, false).noteIds).toEqual([]);
    expect(allItemsOnFloor(project, g).noteIds).toEqual(['n1']);
  });

  it('notes move from their top-left corner', () => {
    const { project } = annotated();
    expect(moveAnchor(project, { type: 'note', noteId: 'n1' })).toEqual({ x: 17, y: 3 });
  });
});

describe('routes', () => {
  function withRoute() {
    const { project, g } = setup();
    // Far from the objects: (20, 20) → (40, 20) → (40, 30).
    const route = createRoute({ floorId: g, name: 'R', points: [{ x: 20, y: 20 }, { x: 40, y: 20 }, { x: 40, y: 30 }] }, () => 'route');
    return { project: addRoute(project, route), g };
  }

  it('hits the line, and the points and segment middles of the selected route', () => {
    const { project, g } = withRoute();
    const ctx = { project, floorId: g, viewport, selection: EMPTY_ITEMS };
    expect(hitTest({ x: 300, y: 203 }, ctx)).toEqual({ type: 'route', routeId: 'route' });
    expect(hitTest({ x: 300, y: 215 }, ctx)).toBeNull();
    const selected = { ...ctx, selection: { objectIds: [], stops: [], routeIds: ['route'] } };
    expect(hitTest({ x: 400, y: 201 }, selected)).toEqual({ type: 'routePoint', routeId: 'route', index: 1 });
    expect(hitTest({ x: 300, y: 200 }, selected)).toEqual({ type: 'routeInsert', routeId: 'route', index: 1 });
    expect(moveAnchor(project, { type: 'route', routeId: 'route' })).toEqual({ x: 20, y: 20 });
  });

  it('are boxed and selected with everything on the floor', () => {
    const { project, g } = withRoute();
    expect(itemsInBounds(project, g, { minX: 35, minY: 25, maxX: 45, maxY: 35 }).routeIds).toEqual(['route']);
    expect(itemsInBounds(project, g, { minX: 0, minY: 0, maxX: 10, maxY: 10 }).routeIds).toEqual([]);
    expect(allItemsOnFloor(project, g).routeIds).toEqual(['route']);
  });
});
