import { describe, expect, it } from 'vitest';
import { addObject, createProject, objectsOnFloor, UnknownFloorError } from './project';
import { parseProject, SCHEMA_VERSION, type MapObject, type Project } from './schema';

function sequentialIds(): () => string {
  let n = 0;
  return () => `id-${++n}`;
}

function sampleProject(): Project {
  return createProject({ name: 'Test', floorName: '1F', newId: sequentialIds() });
}

function rect(overrides: Partial<MapObject> = {}): MapObject {
  return {
    id: 'obj-1',
    floorId: 'id-2',
    kind: 'rect',
    name: 'Rectangle 1',
    x: 1.25,
    y: -3.5,
    width: 2,
    height: 0.75,
    rotation: 0,
    fill: '#4c8dff',
    properties: {},
    ...overrides,
  };
}

describe('createProject', () => {
  it('creates a valid project with one ground floor', () => {
    const project = sampleProject();
    expect(project.schemaVersion).toBe(SCHEMA_VERSION);
    expect(project.floors).toEqual([{ id: 'id-2', name: '1F', level: 0 }]);
    expect(parseProject(project)).toEqual({ ok: true, project });
  });
});

describe('addObject', () => {
  it('appends without mutating the input', () => {
    const before = sampleProject();
    const after = addObject(before, rect());
    expect(before.objects).toHaveLength(0);
    expect(after.objects).toHaveLength(1);
    expect(objectsOnFloor(after, 'id-2')).toHaveLength(1);
    expect(objectsOnFloor(after, 'other')).toHaveLength(0);
  });

  it('rejects objects on an unknown floor', () => {
    expect(() => addObject(sampleProject(), rect({ floorId: 'nope' }))).toThrow(UnknownFloorError);
  });
});

describe('parseProject', () => {
  it('keeps fractional coordinates exactly', () => {
    const project = addObject(sampleProject(), rect({ x: 0.1 + 0.2, y: 1 / 3 }));
    const result = parseProject(JSON.parse(JSON.stringify(project)));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.project.objects[0]?.x).toBe(0.1 + 0.2);
      expect(result.project.objects[0]?.y).toBe(1 / 3);
    }
  });

  it('keeps references valid when a floor is renamed', () => {
    const project = addObject(sampleProject(), rect());
    const renamed: Project = { ...project, floors: project.floors.map((f) => ({ ...f, name: 'B1F' })) };
    expect(parseProject(renamed).ok).toBe(true);
  });

  it('rejects an unknown schema version', () => {
    const result = parseProject({ ...sampleProject(), schemaVersion: 999 });
    expect(result.ok).toBe(false);
  });

  it('rejects objects that reference a missing floor', () => {
    const project = { ...sampleProject(), objects: [rect({ floorId: 'missing' })] };
    const result = parseProject(project);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join('\n')).toContain('objects.0.floorId');
  });

  it('rejects duplicate ids', () => {
    const project = sampleProject();
    const floor = project.floors[0]!;
    expect(parseProject({ ...project, floors: [floor, { ...floor, name: '2F', level: 1 }] }).ok).toBe(false);
    expect(parseProject({ ...project, objects: [rect(), rect()] }).ok).toBe(false);
  });

  it('rejects invalid values', () => {
    const base = sampleProject();
    expect(parseProject({ ...base, objects: [rect({ width: 0 })] }).ok).toBe(false);
    expect(parseProject({ ...base, objects: [rect({ x: Number.POSITIVE_INFINITY })] }).ok).toBe(false);
    expect(parseProject({ ...base, objects: [rect({ fill: 'blue' })] }).ok).toBe(false);
    expect(parseProject({ ...base, floors: [] }).ok).toBe(false);
    expect(parseProject({ ...base, grid: { size: -1 } }).ok).toBe(false);
    expect(parseProject(null).ok).toBe(false);
  });
});
