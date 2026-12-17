import { describe, expect, it } from 'vitest';
import { allowedNextFloors, resolveOneWay, validateConnection, type ConnectionKind } from './connectionRules';
import { addConnection, addConnectionStop, ConnectionOperationError, removeConnection, stopsOnFloor } from './connections';
import { addFloor, duplicateFloor, removeFloor, renameFloor } from './floors';
import { createProject } from './project';
import { parseProject, type Connection, type Project } from './schema';

function ids(prefix = 'id'): () => string {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

/** B1F, 1F, 2F, RF. Returns the floor ids by name. */
function building() {
  const newId = ids();
  let project = createProject({ name: 'B', newId });
  project = addFloor(project, 'above', newId).project;
  project = addFloor(project, 'basement', newId).project;
  project = addFloor(project, 'roof', newId).project;
  const byName = (name: string) => project.floors.find((f) => f.name === name)!.id;
  return { project, f: { b1: byName('B1F'), g: byName('1F'), f2: byName('2F'), rf: byName('RF') } };
}

function connection(kind: ConnectionKind, floorIds: string[], overrides: Partial<Connection> = {}): Connection {
  return {
    id: `c-${kind}`,
    kind,
    name: kind,
    oneWay: resolveOneWay(kind, false),
    stops: floorIds.map((floorId, i) => ({ floorId, x: i + 0.5, y: 2.25 })),
    properties: {},
    ...overrides,
  };
}

function expectValid(project: Project) {
  const result = parseProject(project);
  expect(result.ok ? [] : result.errors).toEqual([]);
}

describe('validateConnection', () => {
  const { project, f } = building();

  it('accepts two-way links between two different floors', () => {
    for (const kind of ['stairs', 'ladder', 'ramp'] as const) {
      expect(validateConnection(project.floors, connection(kind, [f.g, f.f2]))).toEqual([]);
    }
  });

  it('accepts elevators with many stops but not other kinds', () => {
    expect(validateConnection(project.floors, connection('elevator', [f.b1, f.g, f.f2, f.rf]))).toEqual([]);
    expect(validateConnection(project.floors, connection('stairs', [f.b1, f.g, f.f2]))).not.toEqual([]);
  });

  it('rejects stops on the same floor except for warps', () => {
    expect(validateConnection(project.floors, connection('stairs', [f.g, f.g]))).not.toEqual([]);
    expect(validateConnection(project.floors, connection('elevator', [f.g, f.f2, f.g]))).not.toEqual([]);
    expect(validateConnection(project.floors, connection('warp', [f.g, f.g]))).toEqual([]);
  });

  it('requires drops to be one-way and downwards', () => {
    expect(validateConnection(project.floors, connection('drop', [f.f2, f.b1]))).toEqual([]);
    expect(validateConnection(project.floors, connection('drop', [f.b1, f.f2]))).not.toEqual([]);
    expect(validateConnection(project.floors, connection('drop', [f.f2, f.b1], { oneWay: false }))).not.toEqual([]);
  });

  it('fixes the direction per kind; warps may be either', () => {
    expect(validateConnection(project.floors, connection('stairs', [f.g, f.f2], { oneWay: true }))).not.toEqual([]);
    expect(validateConnection(project.floors, connection('warp', [f.g, f.rf], { oneWay: true }))).toEqual([]);
    expect(resolveOneWay('stairs', true)).toBe(false);
    expect(resolveOneWay('drop', false)).toBe(true);
    expect(resolveOneWay('warp', true)).toBe(true);
  });

  it('rejects unknown floors and single stops', () => {
    expect(validateConnection(project.floors, connection('stairs', [f.g, 'missing']))).not.toEqual([]);
    expect(validateConnection(project.floors, connection('warp', [f.g]))).not.toEqual([]);
  });
});

describe('allowedNextFloors', () => {
  const { project, f } = building();
  const at = (floorId: string) => ({ floorId, x: 0, y: 0 });
  const names = (floors: { name: string }[]) => floors.map((x) => x.name).sort();

  it('offers every other floor for stairs, then nothing after the second stop', () => {
    expect(names(allowedNextFloors(project.floors, 'stairs', [at(f.g)]))).toEqual(['2F', 'B1F', 'RF']);
    expect(allowedNextFloors(project.floors, 'stairs', [at(f.g), at(f.f2)])).toEqual([]);
  });

  it('offers only lower floors for drops', () => {
    expect(names(allowedNextFloors(project.floors, 'drop', [at(f.f2)]))).toEqual(['1F', 'B1F']);
    expect(allowedNextFloors(project.floors, 'drop', [at(f.b1)])).toEqual([]);
  });

  it('offers the same floor for warps', () => {
    expect(names(allowedNextFloors(project.floors, 'warp', [at(f.g)]))).toEqual(['1F', '2F', 'B1F', 'RF']);
  });

  it('keeps offering unused floors for elevators', () => {
    expect(names(allowedNextFloors(project.floors, 'elevator', [at(f.g), at(f.f2)]))).toEqual(['B1F', 'RF']);
    expect(allowedNextFloors(project.floors, 'elevator', [at(f.b1), at(f.g), at(f.f2), at(f.rf)])).toEqual([]);
  });

  it('returns nothing without a first stop', () => {
    expect(allowedNextFloors(project.floors, 'stairs', [])).toEqual([]);
  });
});

describe('connection operations', () => {
  it('adds valid connections and keeps fractional stop positions', () => {
    const { project, f } = building();
    const next = addConnection(project, connection('stairs', [f.g, f.f2]));
    expect(next.connections[0]?.stops[0]).toEqual({ floorId: f.g, x: 0.5, y: 2.25 });
    expect(project.connections).toEqual([]);
    expectValid(next);
  });

  it('refuses invalid or duplicate connections', () => {
    const { project, f } = building();
    expect(() => addConnection(project, connection('drop', [f.b1, f.rf]))).toThrow(ConnectionOperationError);
    const once = addConnection(project, connection('stairs', [f.g, f.f2]));
    expect(() => addConnection(once, connection('stairs', [f.g, f.f2]))).toThrow(ConnectionOperationError);
  });

  it('adds elevator stops but never a second stop on the same floor', () => {
    const { project, f } = building();
    const withElevator = addConnection(project, connection('elevator', [f.g, f.f2]));
    const extended = addConnectionStop(withElevator, 'c-elevator', { floorId: f.rf, x: 1, y: 1 });
    expect(extended.connections[0]?.stops).toHaveLength(3);
    expect(() => addConnectionStop(extended, 'c-elevator', { floorId: f.g, x: 0, y: 0 })).toThrow(
      ConnectionOperationError,
    );
    const withStairs = addConnection(project, connection('stairs', [f.g, f.f2]));
    expect(() => addConnectionStop(withStairs, 'c-stairs', { floorId: f.rf, x: 0, y: 0 })).toThrow(
      ConnectionOperationError,
    );
  });

  it('removes connections', () => {
    const { project, f } = building();
    const next = removeConnection(addConnection(project, connection('ladder', [f.g, f.b1])), 'c-ladder');
    expect(next.connections).toEqual([]);
    expect(() => removeConnection(next, 'c-ladder')).toThrow(ConnectionOperationError);
  });

  it('lists stops on a floor, including both ends of a same-floor warp', () => {
    const { project, f } = building();
    let next = addConnection(project, connection('warp', [f.g, f.g]));
    next = addConnection(next, connection('stairs', [f.g, f.f2]));
    expect(stopsOnFloor(next.connections, f.g).map((s) => `${s.connection.kind}:${s.index}`)).toEqual([
      'warp:0',
      'warp:1',
      'stairs:0',
    ]);
    expect(stopsOnFloor(next.connections, f.rf)).toEqual([]);
  });
});

describe('connections and floor changes', () => {
  it('survive renaming and renumbering because they use floor ids', () => {
    const { project, f } = building();
    let next = addConnection(project, connection('stairs', [f.g, f.f2]));
    next = renameFloor(next, f.g, 'Lobby');
    next = duplicateFloor(next, f.g, { copyName: (n) => `${n} copy`, newId: ids('d') }).project;
    expect(next.connections[0]?.stops.map((s) => s.floorId)).toEqual([f.g, f.f2]);
    // Duplicating a floor does not copy its connections.
    expect(next.connections).toHaveLength(1);
    expectValid(next);
  });

  it('drop stops on a removed floor and remove connections left with one stop', () => {
    const { project, f } = building();
    let next = addConnection(project, connection('elevator', [f.b1, f.g, f.f2]));
    next = addConnection(next, connection('stairs', [f.g, f.f2]));
    next = removeFloor(next, f.f2);
    expect(next.connections.map((c) => c.kind)).toEqual(['elevator']);
    expect(next.connections[0]?.stops.map((s) => s.floorId)).toEqual([f.b1, f.g]);
    expectValid(next);
  });

  it('keeps drops valid when a floor in between is removed', () => {
    const { project, f } = building();
    const next = removeFloor(addConnection(project, connection('drop', [f.f2, f.b1])), f.g);
    expect(next.connections).toHaveLength(1);
    expectValid(next);
  });
});
