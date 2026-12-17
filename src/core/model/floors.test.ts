import { describe, expect, it } from 'vitest';
import {
  addFloor,
  defaultFloorName,
  duplicateFloor,
  floorCategory,
  floorsTopDown,
  FloorOperationError,
  neighborFloorId,
  removeFloor,
  renameFloor,
} from './floors';
import { addObject, createProject } from './project';
import { parseProject, type MapObject, type Project } from './schema';

function ids(prefix = 'id'): () => string {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

const copyName = (name: string) => `${name} copy`;

/** "name@level" from top to bottom, e.g. ["RF@2", "2F@1", "1F@0", "B1F@-1"]. */
function stack(project: Project): string[] {
  return floorsTopDown(project.floors).map((f) => `${f.name}@${f.level}`);
}

function expectValid(project: Project) {
  const result = parseProject(project);
  expect(result.ok ? [] : result.errors).toEqual([]);
}

function rect(floorId: string, id: string): MapObject {
  return {
    id,
    floorId,
    kind: 'rect',
    name: id,
    x: 1.5,
    y: 2.25,
    width: 1,
    height: 1,
    rotation: 0,
    fill: '#4c8dff',
    properties: { tag: ['a'] },
  };
}

function building(): { project: Project; ground: string } {
  const newId = ids();
  let project = createProject({ name: 'B', newId });
  const ground = project.floors[0]!.id;
  project = addFloor(project, 'above', newId).project;
  project = addFloor(project, 'basement', newId).project;
  project = addFloor(project, 'roof', newId).project;
  return { project, ground };
}

describe('defaultFloorName / floorCategory', () => {
  it('names levels like a building', () => {
    expect(defaultFloorName(0, 'floor')).toBe('1F');
    expect(defaultFloorName(2, 'floor')).toBe('3F');
    expect(defaultFloorName(-1, 'floor')).toBe('B1F');
    expect(defaultFloorName(5, 'roof')).toBe('RF');
  });

  it('derives the category from level and kind', () => {
    const { project } = building();
    expect(floorsTopDown(project.floors).map(floorCategory)).toEqual(['roof', 'upper', 'ground', 'basement']);
  });
});

describe('addFloor', () => {
  it('builds basement, ground, upper floors and a roof', () => {
    const { project } = building();
    expect(stack(project)).toEqual(['RF@2', '2F@1', '1F@0', 'B1F@-1']);
    expectValid(project);
  });

  it('keeps the roof on top when adding floors above', () => {
    const { project } = building();
    const { project: next, floor } = addFloor(project, 'above', ids('n'));
    expect(floor.name).toBe('3F');
    expect(stack(next)).toEqual(['RF@3', '3F@2', '2F@1', '1F@0', 'B1F@-1']);
    expectValid(next);
  });

  it('adds basements at the bottom', () => {
    const { project } = building();
    const { project: next, floor } = addFloor(project, 'basement', ids('n'));
    expect(floor.name).toBe('B2F');
    expect(stack(next).at(-1)).toBe('B2F@-2');
    expectValid(next);
  });

  it('allows only one roof', () => {
    const { project } = building();
    expect(() => addFloor(project, 'roof', ids('n'))).toThrow(FloorOperationError);
  });

  it('adds the ground floor above a basement-only building', () => {
    const newId = ids();
    let project = createProject({ name: 'B', newId });
    project = addFloor(project, 'basement', newId).project;
    project = removeFloor(project, project.floors[0]!.id);
    expect(stack(project)).toEqual(['B1F@-1']);
    const { floor } = addFloor(project, 'above', newId);
    expect(floor.level).toBe(0);
    expect(floor.name).toBe('1F');
  });
});

describe('duplicateFloor', () => {
  it('copies an above-ground floor directly above it, with its objects', () => {
    const { project, ground } = building();
    const withObject = addObject(project, rect(ground, 'obj'));
    const { project: next, floor } = duplicateFloor(withObject, ground, { copyName, newId: ids('n') });

    expect(floor.level).toBe(1);
    expect(stack(next)).toEqual(['RF@3', '3F@2', '2F@1', '1F@0', 'B1F@-1']);

    const copies = next.objects.filter((o) => o.floorId === floor.id);
    expect(copies).toHaveLength(1);
    expect(copies[0]).toMatchObject({ x: 1.5, y: 2.25, name: 'obj' });
    expect(copies[0]!.id).not.toBe('obj');
    // Deep copy: editing the copy's properties must not affect the original.
    expect(copies[0]!.properties).not.toBe(withObject.objects[0]!.properties);
    expect(copies[0]!.properties).toEqual({ tag: ['a'] });
    expectValid(next);
  });

  it('copies a basement directly below it so the ground floor stays at level 0', () => {
    const { project } = building();
    const basement = project.floors.find((f) => f.level === -1)!;
    const { project: next, floor } = duplicateFloor(project, basement.id, { copyName, newId: ids('n') });
    expect(floor.level).toBe(-2);
    expect(stack(next)).toEqual(['RF@2', '2F@1', '1F@0', 'B1F@-1', 'B2F@-2']);
    expectValid(next);
  });

  it('uses the copy name for custom-named floors and keeps custom names on shift', () => {
    const { project, ground } = building();
    const renamed = renameFloor(project, ground, 'Lobby');
    const upper = renamed.floors.find((f) => f.level === 1)!;
    const custom = renameFloor(renamed, upper.id, 'Office');

    const { project: next, floor } = duplicateFloor(custom, ground, { copyName, newId: ids('n') });
    expect(floor.name).toBe('Lobby copy');
    // "Office" moved from level 1 to 2 but keeps its custom name.
    expect(stack(next)).toEqual(['RF@3', 'Office@2', 'Lobby copy@1', 'Lobby@0', 'B1F@-1']);
  });

  it('cannot duplicate the roof', () => {
    const { project } = building();
    const roof = project.floors.find((f) => f.kind === 'roof')!;
    expect(() => duplicateFloor(project, roof.id, { copyName })).toThrow(FloorOperationError);
  });
});

describe('removeFloor', () => {
  it('removes the floor and its objects and renumbers the rest', () => {
    const { project, ground } = building();
    const withObject = addObject(project, rect(ground, 'obj'));
    const next = removeFloor(withObject, ground);
    expect(next.objects).toEqual([]);
    // 2F drops to the ground level and is renamed to 1F because it had an automatic name.
    expect(stack(next)).toEqual(['RF@1', '1F@0', 'B1F@-1']);
    expectValid(next);
  });

  it('keeps ids stable so other references survive renumbering', () => {
    const { project } = building();
    const upper = project.floors.find((f) => f.level === 1)!;
    const withObject = addObject(project, rect(upper.id, 'obj'));
    const basement = project.floors.find((f) => f.level === -1)!;
    const next = removeFloor(withObject, basement.id);
    expect(next.objects[0]?.floorId).toBe(upper.id);
    expectValid(next);
  });

  it('refuses to remove the last floor or an unknown floor', () => {
    const project = createProject({ name: 'B', newId: ids() });
    expect(() => removeFloor(project, project.floors[0]!.id)).toThrow(FloorOperationError);
    expect(() => removeFloor(building().project, 'missing')).toThrow(FloorOperationError);
  });
});

describe('renameFloor', () => {
  it('changes only the label, never the id or level', () => {
    const { project, ground } = building();
    const next = renameFloor(project, ground, '  B1F  ');
    const floor = next.floors.find((f) => f.id === ground)!;
    expect(floor).toMatchObject({ id: ground, name: 'B1F', level: 0 });
    expectValid(next);
  });

  it('rejects empty names', () => {
    const { project, ground } = building();
    expect(() => renameFloor(project, ground, '   ')).toThrow(FloorOperationError);
  });
});

describe('neighborFloorId', () => {
  it('prefers the floor below, then the one above', () => {
    const { project, ground } = building();
    const below = project.floors.find((f) => f.level === -1)!;
    const roof = project.floors.find((f) => f.kind === 'roof')!;
    expect(neighborFloorId(project.floors, ground)).toBe(below.id);
    expect(neighborFloorId(project.floors, below.id)).toBe(ground);
    expect(neighborFloorId(project.floors, roof.id)).toBe(project.floors.find((f) => f.level === 1)!.id);
  });
});

describe('schema floor rules', () => {
  it('rejects duplicate levels, two roofs and a roof that is not on top', () => {
    const { project } = building();
    const [a, b] = project.floors;
    expect(parseProject({ ...project, floors: [a!, { ...b!, level: a!.level }] }).ok).toBe(false);
    const roof = project.floors.find((f) => f.kind === 'roof')!;
    expect(parseProject({ ...project, floors: [...project.floors, { ...roof, id: 'r2', level: 9 }] }).ok).toBe(false);
    expect(
      parseProject({ ...project, floors: project.floors.map((f) => (f.kind === 'roof' ? { ...f, level: -5 } : f)) }).ok,
    ).toBe(false);
  });
});
