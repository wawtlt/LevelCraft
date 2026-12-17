import { describe, expect, it } from 'vitest';
import { resolveOneWay } from './connectionRules';
import { addConnection } from './connections';
import {
  EditError,
  pruneItems,
  removeItems,
  setStopPosition,
  translateItems,
  updateConnection,
  updateObject,
} from './edit';
import { addFloor } from './floors';
import { addObject, createProject } from './project';
import { parseProject, type Connection, type MapObject, type Project } from './schema';

function ids(prefix = 'id'): () => string {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

function setup() {
  const newId = ids();
  let project = createProject({ name: 'T', newId });
  project = addFloor(project, 'above', newId).project;
  project = addFloor(project, 'above', newId).project;
  const [g, f2, f3] = [...project.floors].sort((a, b) => a.level - b.level).map((f) => f.id) as [string, string, string];
  const rect = (id: string, x: number): MapObject => ({
    id,
    floorId: g,
    kind: 'rect',
    name: id,
    x,
    y: 1,
    width: 2,
    height: 1,
    rotation: 0,
    fill: '#4c8dff',
    properties: {},
  });
  const conn = (id: string, kind: Connection['kind'], floors: string[]): Connection => ({
    id,
    kind,
    name: id,
    oneWay: resolveOneWay(kind, false),
    stops: floors.map((floorId) => ({ floorId, x: 5, y: 5 })),
    properties: {},
  });
  project = addObject(project, rect('a', 1));
  project = addObject(project, rect('b', 4));
  project = addConnection(project, conn('stairs', 'stairs', [g, f2]));
  project = addConnection(project, conn('lift', 'elevator', [g, f2, f3]));
  project = addConnection(project, conn('warp', 'warp', [g, g]));
  return { project, g, f2, f3 };
}

function expectValid(project: Project) {
  const result = parseProject(project);
  expect(result.ok ? [] : result.errors).toEqual([]);
}

describe('translateItems', () => {
  it('moves selected objects and stops only', () => {
    const { project } = setup();
    const next = translateItems(project, { objectIds: ['a'], stops: [{ connectionId: 'stairs', index: 0 }] }, 0.5, -1);
    expect(next.objects.map((o) => [o.x, o.y])).toEqual([
      [1.5, 0],
      [4, 1],
    ]);
    expect(next.connections[0]?.stops.map((s) => [s.x, s.y])).toEqual([
      [5.5, 4],
      [5, 5],
    ]);
    expectValid(next);
  });

  it('returns the same project for an empty move', () => {
    const { project } = setup();
    expect(translateItems(project, { objectIds: ['a'], stops: [] }, 0, 0)).toBe(project);
  });
});

describe('updateObject', () => {
  it('updates fields and validates them', () => {
    const { project } = setup();
    const next = updateObject(project, 'a', { name: 'Wall', width: 3.25, rotation: 45, fill: '#ff0000' });
    expect(next.objects[0]).toMatchObject({ name: 'Wall', width: 3.25, rotation: 45, fill: '#ff0000' });
    expect(() => updateObject(project, 'a', { width: 0 })).toThrow(EditError);
    expect(() => updateObject(project, 'a', { fill: 'red' })).toThrow(EditError);
    expect(() => updateObject(project, 'missing', { name: 'x' })).toThrow(EditError);
  });
});

describe('updateConnection', () => {
  it('renames and toggles one-way where the kind allows it', () => {
    const { project } = setup();
    expect(updateConnection(project, 'stairs', { name: 'Main stairs' }).connections[0]?.name).toBe('Main stairs');
    expect(updateConnection(project, 'warp', { oneWay: true }).connections[2]?.oneWay).toBe(true);
    expect(() => updateConnection(project, 'stairs', { oneWay: true })).toThrow(EditError);
  });
});

describe('setStopPosition', () => {
  it('places one stop exactly', () => {
    const { project } = setup();
    const next = setStopPosition(project, { connectionId: 'lift', index: 2 }, 1.125, 7);
    expect(next.connections[1]?.stops[2]).toMatchObject({ x: 1.125, y: 7 });
    expect(() => setStopPosition(project, { connectionId: 'lift', index: 9 }, 0, 0)).toThrow(EditError);
  });
});

describe('removeItems', () => {
  it('removes objects', () => {
    const { project } = setup();
    expect(removeItems(project, { objectIds: ['a'], stops: [] }).objects.map((o) => o.id)).toEqual(['b']);
  });

  it('removes a single elevator stop but keeps the elevator', () => {
    const { project, g, f3 } = setup();
    const next = removeItems(project, { objectIds: [], stops: [{ connectionId: 'lift', index: 1 }] });
    expect(next.connections.find((c) => c.id === 'lift')?.stops.map((s) => s.floorId)).toEqual([g, f3]);
    expectValid(next);
  });

  it('removes a two-stop connection when one of its stops is deleted', () => {
    const { project } = setup();
    const next = removeItems(project, { objectIds: [], stops: [{ connectionId: 'stairs', index: 1 }] });
    expect(next.connections.map((c) => c.id)).toEqual(['lift', 'warp']);
    expectValid(next);
  });
});

describe('pruneItems', () => {
  it('drops references to missing items and items on other floors', () => {
    const { project, g, f2 } = setup();
    const items = {
      objectIds: ['a', 'gone'],
      stops: [
        { connectionId: 'stairs', index: 0 },
        { connectionId: 'stairs', index: 1 },
        { connectionId: 'nope', index: 0 },
      ],
    };
    expect(pruneItems(project, items, g)).toEqual({ objectIds: ['a'], stops: [{ connectionId: 'stairs', index: 0 }] });
    expect(pruneItems(project, items, f2)).toEqual({ objectIds: [], stops: [{ connectionId: 'stairs', index: 1 }] });
  });

  it('returns the same reference when nothing changed', () => {
    const { project, g } = setup();
    const items = { objectIds: ['a'], stops: [] };
    expect(pruneItems(project, items, g)).toBe(items);
  });
});
