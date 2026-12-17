import { describe, expect, it } from 'vitest';
import { ensureKitType, objectTypeFromKit, projectTypeFromKit, type KitTypeText } from '@/core/kits/kitTypes';
import { findKitType, KITS, kitsForGenres } from '@/core/kits/kits';
import { duplicateFloor } from './floors';
import {
  addObjectType,
  createObjectType,
  fieldValue,
  importObjectTypes,
  initialProperties,
  nextSequenceValue,
  parseTypeLibrary,
  removeObjectType,
  renameFieldKey,
  serializeTypeLibrary,
  setObjectProperty,
  setObjectsType,
  uniqueFieldKey,
  updateObjectType,
} from './objectTypes';
import { addObject, createProject } from './project';
import { parseProject, type MapObject, type ObjectType, type Project } from './schema';
import { deserializeProject, migrate } from './serialization';

function counter(prefix = 'id') {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

const text: KitTypeText = {
  name: 'Checkpoint',
  category: 'Track',
  description: '',
  fieldLabel: (key) => `L:${key}`,
  optionLabel: (key) => `O:${key}`,
};

function setup() {
  const newId = counter();
  let project = createProject({ name: 'T', newId });
  const floorId = project.floors[0]!.id;
  const rect = (id: string, extra: Partial<MapObject> = {}): MapObject => ({
    id,
    floorId,
    kind: 'rect',
    name: id,
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    rotation: 0,
    fill: '#4c8dff',
    properties: {},
    ...extra,
  });
  project = addObject(project, rect('a'));
  project = addObject(project, rect('b', { properties: { team: 'Blue' } }));
  const type = createObjectType(
    {
      name: 'Spawn',
      color: '#ff0000',
      fields: [
        { key: 'team', label: 'Team', kind: 'select', options: ['Red', 'Blue'], default: 'Red', sequence: false },
        { key: 'order', label: 'Order', kind: 'number', options: [], default: 1, sequence: true },
      ],
    },
    () => 'spawn',
  );
  project = addObjectType(project, type);
  return { project, floorId, rect, type };
}

const valid = (project: Project) => expect(parseProject(project)).toEqual({ ok: true, project });

describe('object types', () => {
  it('assigns a type: color, field defaults, kept values and counted sequence', () => {
    const { project } = setup();
    const next = setObjectsType(project, ['a', 'b'], 'spawn');
    const [a, b] = next.objects;
    expect(a).toMatchObject({ typeId: 'spawn', fill: '#ff0000', properties: { team: 'Red', order: 1 } });
    // b keeps its own team and continues the order.
    expect(b).toMatchObject({ typeId: 'spawn', properties: { team: 'Blue', order: 2 } });
    expect(nextSequenceValue(next, 'spawn', 'order')).toBe(3);
    valid(next);
    // Removing the type from objects keeps their values.
    const plain = setObjectsType(next, ['a'], null);
    expect(plain.objects[0]!.typeId).toBeUndefined();
    expect(plain.objects[0]!.properties).toEqual({ team: 'Red', order: 1 });
  });

  it('a color change recolors only objects still in the old type color', () => {
    const { project } = setup();
    let next = setObjectsType(project, ['a', 'b'], 'spawn');
    next = { ...next, objects: next.objects.map((o) => (o.id === 'b' ? { ...o, fill: '#00ff00' } : o)) };
    next = updateObjectType(next, 'spawn', { color: '#0000ff', name: 'Player spawn' });
    expect(next.objects.map((o) => o.fill)).toEqual(['#0000ff', '#00ff00']);
    expect(next.objectTypes[0]!.name).toBe('Player spawn');
  });

  it('removing a type leaves its objects as plain objects', () => {
    const { project } = setup();
    const next = removeObjectType(setObjectsType(project, ['a'], 'spawn'), 'spawn');
    expect(next.objectTypes).toEqual([]);
    expect(next.objects[0]).not.toHaveProperty('typeId');
    expect(next.objects[0]!.properties).toEqual({ team: 'Red', order: 1 });
    valid(next);
  });

  it('reads field values with defaults for missing or mistyped values', () => {
    const { project, type } = setup();
    const object = setObjectProperty(project, 'a', 'order', 'x').objects[0]!;
    expect(fieldValue(object, type.fields[1]!)).toBe(1);
    expect(fieldValue({ ...object, properties: { order: 4 } }, type.fields[1]!)).toBe(4);
    expect(initialProperties(project, type)).toEqual({ team: 'Red', order: 1 });
    expect(uniqueFieldKey(type.fields, 'team')).toBe('team_2');
  });

  it('the schema rejects unknown type references and duplicate field keys', () => {
    const { project, type } = setup();
    const unknown = { ...project, objects: [{ ...project.objects[0]!, typeId: 'nope' }] };
    expect(parseProject(unknown)).toMatchObject({ ok: false });
    const dup: ObjectType = { ...type, fields: [type.fields[0]!, type.fields[0]!] };
    expect(parseProject({ ...project, objectTypes: [dup] })).toMatchObject({ ok: false });
    const badKey: ObjectType = { ...type, fields: [{ ...type.fields[0]!, key: '1 bad key' }] };
    expect(parseProject({ ...project, objectTypes: [badKey] })).toMatchObject({ ok: false });
  });

  it('duplicating a floor keeps the copied objects typed', () => {
    const { project, floorId } = setup();
    const typed = setObjectsType(project, ['a'], 'spawn');
    const { project: next } = duplicateFloor(typed, floorId, { copyName: (n) => `${n} copy`, newId: counter('dup') });
    expect(next.objects.filter((o) => o.typeId === 'spawn')).toHaveLength(2);
    valid(next);
  });
});

describe('kits', () => {
  it('copies a kit type into the project once, with localized texts', () => {
    const { project } = setup();
    const first = ensureKitType(project, 'racing', 'checkpoint', text, () => 'cp');
    expect(first.type).toMatchObject({ id: 'cp', name: 'Checkpoint', category: 'Track', shape: 'box', source: 'racing.checkpoint' });
    expect(first.type.fields[0]).toMatchObject({ key: 'order', label: 'L:order', kind: 'number', sequence: true });
    const second = ensureKitType(first.project, 'racing', 'checkpoint', text, () => 'other');
    expect(second.project).toBe(first.project);
    expect(projectTypeFromKit(second.project, 'racing', 'checkpoint')?.id).toBe('cp');
    valid(first.project);
  });

  it('select options are copied as text, the default included', () => {
    const type = objectTypeFromKit('shooter', findKitType('shooter', 'defenderSpawn')!, text, () => 't');
    expect(type.fields[0]).toMatchObject({ kind: 'select', options: ['O:teamA', 'O:teamB', 'O:neutral'], default: 'O:teamB' });
  });

  it('every kit type is valid as a project type and keys are unique per kit', () => {
    for (const kit of KITS) {
      expect(new Set(kit.types.map((t) => t.key)).size, kit.id).toBe(kit.types.length);
      for (const kitType of kit.types) {
        const type = objectTypeFromKit(kit.id, kitType, { ...text, fieldLabel: (k) => k, optionLabel: (k) => k }, () => 'x');
        const { project } = setup();
        valid(addObjectType(project, type));
      }
    }
  });

  it('filters kits by genre: common always, all kits without a genre', () => {
    expect(kitsForGenres([]).map((k) => k.id)).toEqual(KITS.map((k) => k.id));
    expect(kitsForGenres(['racing']).map((k) => k.id)).toEqual(['common', 'racing']);
    expect(kitsForGenres(['tps', 'action', 'my own genre']).map((k) => k.id)).toEqual(['common', 'shooter', 'rpg']);
    expect(kitsForGenres(['my own genre']).map((k) => k.id)).toEqual(KITS.map((k) => k.id));
  });
});

describe('type library files', () => {
  it('round-trips and imports without duplicates', () => {
    const { project, type } = setup();
    const file = serializeTypeLibrary([type]);
    const parsed = parseTypeLibrary(file);
    expect(parsed).toEqual({ ok: true, types: [type] });
    // Same types again: nothing changes.
    expect(importObjectTypes(project, [type])).toMatchObject({ added: 0, skipped: 1 });
    // Another project's type with a clashing id gets a fresh id.
    const other = { ...type, name: 'Other' };
    const result = importObjectTypes(project, [other], () => 'fresh');
    expect(result.added).toBe(1);
    expect(result.project.objectTypes.map((t) => t.id)).toEqual(['spawn', 'fresh']);
    valid(result.project);
    expect(parseTypeLibrary('{"format":"nope"}').ok).toBe(false);
    expect(parseTypeLibrary('not json').ok).toBe(false);
  });
});

describe('migration v3 → v4', () => {
  it('adds empty genres, modes and object types', () => {
    const { project } = setup();
    const { genres: _g, modes: _m, objectTypes: _t, ...v3 } = { ...project, schemaVersion: 3 };
    const migrated = migrate(v3);
    expect(migrated).toMatchObject({ ok: true, from: 3, doc: { schemaVersion: 4, genres: [], modes: [], objectTypes: [] } });
    const loaded = deserializeProject(JSON.stringify(v3));
    expect(loaded).toMatchObject({ ok: true, migratedFrom: 3 });
  });
});

describe('renameFieldKey', () => {
  it('moves stored values with the key and rejects bad keys', () => {
    const { project } = setup();
    const typed = setObjectsType(project, ['a'], 'spawn');
    const next = renameFieldKey(typed, 'spawn', 'team', 'side');
    expect(next.objectTypes[0]!.fields.map((f) => f.key)).toEqual(['side', 'order']);
    expect(next.objects[0]!.properties).toEqual({ side: 'Red', order: 1 });
    // Untyped objects keep their own "team" property.
    expect(next.objects[1]!.properties).toEqual({ team: 'Blue' });
    expect(() => renameFieldKey(typed, 'spawn', 'team', 'order')).toThrow();
    expect(() => renameFieldKey(typed, 'spawn', 'team', '9 lives')).toThrow();
    valid(next);
  });
});
