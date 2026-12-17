import { z } from 'zod';
import { createId, type IdGenerator } from './project';
import {
  FIELD_KEY_PATTERN,
  ObjectTypeSchema,
  type FieldValue,
  type MapObject,
  type ObjectType,
  type ObjectTypeField,
  type Project,
} from './schema';

/**
 * Object types: what kind of thing an object is (spawn, checkpoint, wall, a user's own type).
 * Pure functions; every change returns a new project and never mutates the input.
 */

export class ObjectTypeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ObjectTypeError';
  }
}

export const DEFAULT_TYPE_COLOR = '#a78bfa';

export type ObjectTypeInput = Partial<Omit<ObjectType, 'id'>> & { name: string };

export function createObjectType(input: ObjectTypeInput, newId: IdGenerator = createId): ObjectType {
  return {
    id: newId(),
    name: input.name,
    category: input.category ?? '',
    shape: input.shape ?? 'marker',
    icon: input.icon ?? '',
    color: input.color ?? DEFAULT_TYPE_COLOR,
    description: input.description ?? '',
    width: input.width ?? 1,
    height: input.height ?? 1,
    fields: input.fields ?? [],
    source: input.source ?? '',
    blocksSight: input.blocksSight ?? false,
  };
}

export function findObjectType(project: Project, typeId: string | undefined): ObjectType | undefined {
  return typeId === undefined ? undefined : project.objectTypes.find((t) => t.id === typeId);
}

function requireType(project: Project, typeId: string): ObjectType {
  const type = findObjectType(project, typeId);
  if (!type) throw new ObjectTypeError(`Unknown object type "${typeId}"`);
  return type;
}

export function addObjectType(project: Project, type: ObjectType): Project {
  if (project.objectTypes.some((t) => t.id === type.id)) throw new ObjectTypeError(`Duplicate object type "${type.id}"`);
  return { ...project, objectTypes: [...project.objectTypes, type] };
}

export type ObjectTypePatch = Partial<Omit<ObjectType, 'id' | 'source'>>;

/**
 * Changes a type. Objects of the type that still have the type's old color follow a color
 * change (objects colored on purpose keep their color).
 */
export function updateObjectType(project: Project, typeId: string, patch: ObjectTypePatch): Project {
  const type = requireType(project, typeId);
  const next = { ...type, ...patch };
  const recolor = patch.color !== undefined && patch.color.toLowerCase() !== type.color.toLowerCase();
  return {
    ...project,
    objectTypes: project.objectTypes.map((t) => (t.id === typeId ? next : t)),
    objects: recolor
      ? project.objects.map((o) =>
          o.typeId === typeId && o.fill.toLowerCase() === type.color.toLowerCase() ? { ...o, fill: next.color } : o,
        )
      : project.objects,
  };
}

/** Removes a type. Its objects stay as plain objects and keep their property values. */
export function removeObjectType(project: Project, typeId: string): Project {
  requireType(project, typeId);
  return {
    ...project,
    objectTypes: project.objectTypes.filter((t) => t.id !== typeId),
    objects: project.objects.map((o) => {
      if (o.typeId !== typeId) return o;
      const { typeId: _removed, ...rest } = o;
      return rest;
    }),
  };
}

export function objectsOfType(project: Project, typeId: string): MapObject[] {
  return project.objects.filter((o) => o.typeId === typeId);
}

/** Stored value of a field, or its default when the object has none of the right kind. */
export function fieldValue(object: MapObject, field: ObjectTypeField): FieldValue {
  const value = object.properties[field.key];
  switch (field.kind) {
    case 'number':
      return typeof value === 'number' && Number.isFinite(value) ? value : field.default;
    case 'boolean':
      return typeof value === 'boolean' ? value : field.default;
    default:
      return typeof value === 'string' ? value : field.default;
  }
}

/** Next value of a `sequence` field among the type's objects (1 when there are none). */
export function nextSequenceValue(project: Project, typeId: string, key: string): number {
  const values = objectsOfType(project, typeId)
    .map((o) => o.properties[key])
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return values.length === 0 ? 1 : Math.floor(Math.max(...values)) + 1;
}

/** Property values for a new object of the type (defaults; sequence fields count up). */
export function initialProperties(project: Project, type: ObjectType): Record<string, FieldValue> {
  return Object.fromEntries(
    type.fields.map((field) => [
      field.key,
      field.kind === 'number' && field.sequence ? nextSequenceValue(project, type.id, field.key) : field.default,
    ]),
  );
}

/**
 * Gives objects a type (or none). Objects take the type's color; property values they
 * already have are kept, missing ones get the field defaults.
 */
export function setObjectsType(project: Project, objectIds: readonly string[], typeId: string | null): Project {
  const type = typeId === null ? null : requireType(project, typeId);
  const ids = new Set(objectIds);
  let current = project;
  const objects = project.objects.map((o) => {
    if (!ids.has(o.id)) return o;
    if (!type) {
      const { typeId: _removed, ...rest } = o;
      return rest;
    }
    if (o.typeId === type.id) return o;
    const defaults = initialProperties(current, type);
    const properties = { ...defaults, ...o.properties };
    const next: MapObject = { ...o, typeId: type.id, fill: type.color, properties };
    // Later objects of the same assignment continue the sequence.
    current = { ...current, objects: current.objects.map((c) => (c.id === o.id ? next : c)) };
    return next;
  });
  return { ...project, objects };
}

/** Sets one property value of an object (custom field or any engine property). */
export function setObjectProperty(project: Project, objectId: string, key: string, value: FieldValue): Project {
  if (!project.objects.some((o) => o.id === objectId)) throw new ObjectTypeError(`Unknown object "${objectId}"`);
  return {
    ...project,
    objects: project.objects.map((o) => (o.id === objectId ? { ...o, properties: { ...o.properties, [key]: value } } : o)),
  };
}

/**
 * Renames a field's key and moves the stored values of the type's objects with it, so no
 * value is orphaned. Rejects invalid or duplicate keys.
 */
export function renameFieldKey(project: Project, typeId: string, oldKey: string, newKey: string): Project {
  const type = requireType(project, typeId);
  if (oldKey === newKey) return project;
  if (!FIELD_KEY_PATTERN.test(newKey)) throw new ObjectTypeError(`Invalid field key "${newKey}"`);
  if (type.fields.some((f) => f.key === newKey)) throw new ObjectTypeError(`Duplicate field key "${newKey}"`);
  if (!type.fields.some((f) => f.key === oldKey)) throw new ObjectTypeError(`Unknown field "${oldKey}"`);
  return {
    ...project,
    objectTypes: project.objectTypes.map((t) =>
      t.id === typeId ? { ...t, fields: t.fields.map((f) => (f.key === oldKey ? { ...f, key: newKey } : f)) } : t,
    ),
    objects: project.objects.map((o) => {
      if (o.typeId !== typeId || !Object.hasOwn(o.properties, oldKey)) return o;
      const { [oldKey]: value, ...rest } = o.properties;
      return { ...o, properties: { ...rest, [newKey]: value } };
    }),
  };
}

/** A key not used by any other field of the type, based on `base` ("field", "field_2", ...). */
export function uniqueFieldKey(fields: readonly ObjectTypeField[], base = 'field'): string {
  const used = new Set(fields.map((f) => f.key));
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) if (!used.has(`${base}_${n}`)) return `${base}_${n}`;
}

export function createField(fields: readonly ObjectTypeField[], label: string): ObjectTypeField {
  return { key: uniqueFieldKey(fields), label, kind: 'text', options: [], default: '', sequence: false };
}

/** Default value that fits a field's kind (used when the kind changes). */
export function defaultForKind(field: Pick<ObjectTypeField, 'kind' | 'options'>): FieldValue {
  switch (field.kind) {
    case 'number':
      return 0;
    case 'boolean':
      return false;
    case 'color':
      return '#ffffff';
    case 'select':
      return field.options[0] ?? '';
    default:
      return '';
  }
}

// ---------------------------------------------------------------------------
// Sharing types between projects: a small JSON file with the type definitions only.

export const TYPE_LIBRARY_FORMAT = 'levelcraft-object-types';

const TypeLibrarySchema = z.object({
  format: z.literal(TYPE_LIBRARY_FORMAT),
  version: z.literal(1),
  // Libraries written before sight lines existed have no `blocksSight`.
  types: z.array(ObjectTypeSchema.extend({ blocksSight: z.boolean().default(false) })),
});

export function serializeTypeLibrary(types: readonly ObjectType[]): string {
  return `${JSON.stringify({ format: TYPE_LIBRARY_FORMAT, version: 1, types }, null, 2)}\n`;
}

export function parseTypeLibrary(text: string): { ok: true; types: ObjectType[] } | { ok: false; errors: string[] } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { ok: false, errors: [`(root): invalid JSON — ${error instanceof Error ? error.message : String(error)}`] };
  }
  const result = TypeLibrarySchema.safeParse(data);
  if (!result.success) {
    return { ok: false, errors: result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`) };
  }
  return { ok: true, types: result.data.types };
}

/**
 * Adds imported types. A type whose id (or built-in source) is already in the project is
 * skipped, so importing the same file twice changes nothing. Imported types get fresh ids
 * when their id is taken by something else.
 */
export function importObjectTypes(
  project: Project,
  types: readonly ObjectType[],
  newId: IdGenerator = createId,
): { project: Project; added: number; skipped: number } {
  let objectTypes = project.objectTypes;
  let added = 0;
  for (const type of types) {
    const same = objectTypes.some(
      (t) =>
        (t.source !== '' && t.source === type.source) ||
        (t.id === type.id && t.name === type.name && t.source === type.source),
    );
    if (same) continue;
    const id = objectTypes.some((t) => t.id === type.id) ? newId() : type.id;
    objectTypes = [...objectTypes, { ...type, id }];
    added++;
  }
  return { project: added === 0 ? project : { ...project, objectTypes }, added, skipped: types.length - added };
}
