import { describe, expect, it } from 'vitest';
import { addConnection } from './connections';
import { addFloor } from './floors';
import { addObject, createProject } from './project';
import { SCHEMA_VERSION, type Project } from './schema';
import { deserializeProject, loadProjectData, migrate, serializeProject } from './serialization';

function sample(): Project {
  let n = 0;
  const newId = () => `id-${++n}`;
  let project = createProject({ name: 'Tower', newId });
  project = addFloor(project, 'above', newId).project;
  const [g, f2] = project.floors.map((f) => f.id) as [string, string];
  project = addObject(project, {
    id: 'obj',
    floorId: g,
    kind: 'rect',
    name: 'Hall',
    x: 1.125,
    y: -2,
    width: 3,
    height: 0.5,
    rotation: 30,
    fill: '#4c8dff',
    properties: { roblox: { anchored: true } },
  });
  return addConnection(project, {
    id: 'c',
    kind: 'stairs',
    name: 'Stairs',
    oneWay: false,
    stops: [
      { floorId: g, x: 0, y: 0 },
      { floorId: f2, x: 0.5, y: 0 },
    ],
    properties: {},
  });
}

describe('serializeProject / deserializeProject', () => {
  it('round-trips a project exactly, including fractions and properties', () => {
    const project = sample();
    const text = serializeProject(project);
    expect(text.endsWith('\n')).toBe(true);
    const loaded = deserializeProject(text);
    expect(loaded).toEqual({ ok: true, project, migratedFrom: null });
  });

  it('rejects invalid JSON', () => {
    const result = deserializeProject('{ nope');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toMatch(/invalid JSON/);
  });

  it('rejects files that are not projects', () => {
    expect(deserializeProject('[1, 2]').ok).toBe(false);
    expect(deserializeProject('{"name": "x"}')).toMatchObject({ ok: false, errors: [expect.stringMatching(/schemaVersion/)] });
  });

  it('rejects newer versions with a clear message', () => {
    const result = deserializeProject(JSON.stringify({ ...sample(), schemaVersion: SCHEMA_VERSION + 1 }));
    expect(result).toMatchObject({ ok: false, errors: [expect.stringMatching(/newer than this app supports/)] });
  });

  it('reports validation errors with their paths', () => {
    const broken = { ...sample(), objects: [{ ...sample().objects[0], width: -1 }] };
    const result = loadProjectData(broken);
    expect(result).toMatchObject({ ok: false, errors: [expect.stringMatching(/^objects\.0\.width/)] });
  });
});

describe('migrate', () => {
  it('applies migrations step by step up to the target version', () => {
    const migrations = {
      1: (doc: Record<string, unknown>) => ({ ...doc, renamed: doc.old, old: undefined }),
      2: (doc: Record<string, unknown>) => ({ ...doc, added: true }),
    };
    const result = migrate({ schemaVersion: 1, old: 'v' }, migrations, 3);
    expect(result).toEqual({
      ok: true,
      from: 1,
      doc: { schemaVersion: 3, renamed: 'v', old: undefined, added: true },
    });
  });

  it('fails when a migration step is missing', () => {
    expect(migrate({ schemaVersion: 1 }, {}, 2)).toMatchObject({ ok: false });
  });

  it('leaves current documents unchanged', () => {
    const doc = { schemaVersion: SCHEMA_VERSION, a: 1 };
    expect(migrate(doc)).toEqual({ ok: true, doc, from: SCHEMA_VERSION });
  });
});
