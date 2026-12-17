import { findKitTypeBySource } from '../kits/kits';
import { parseProject, SCHEMA_VERSION, type Project } from './schema';

/**
 * Project files: JSON text with a `schemaVersion`. Loading = parse JSON → migrate to the
 * current version → validate with Zod. Anything invalid is rejected with readable errors,
 * never half-loaded.
 */

export type LoadResult = { ok: true; project: Project; migratedFrom: number | null } | { ok: false; errors: string[] };

/** A migration turns a document of version `n` into version `n + 1`. */
type Migration = (doc: Record<string, unknown>) => Record<string, unknown>;

/**
 * Migrations keyed by the version they upgrade FROM. Each one only adds or reshapes data so
 * that nothing a user made is lost; validation runs after the last step.
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  /** v1 → v2: image library. Existing objects have no picture. */
  1: (doc) => ({ ...doc, assets: Array.isArray(doc.assets) ? doc.assets : [] }),
  /** v2 → v3: notes and link lines. Nothing existing changes. */
  2: (doc) => ({
    ...doc,
    notes: Array.isArray(doc.notes) ? doc.notes : [],
    links: Array.isArray(doc.links) ? doc.links : [],
  }),
  /** v3 → v4: genres, game modes and object types. Existing objects stay untyped. */
  3: (doc) => ({
    ...doc,
    genres: Array.isArray(doc.genres) ? doc.genres : [],
    modes: Array.isArray(doc.modes) ? doc.modes : [],
    objectTypes: Array.isArray(doc.objectTypes) ? doc.objectTypes : [],
  }),
  /**
   * v4 → v5: routes, units, symmetry; types learn whether they block sight (built-in walls /
   * cover do, as in the current kits; everything else does not).
   */
  4: (doc) => ({
    ...doc,
    routes: Array.isArray(doc.routes) ? doc.routes : [],
    units: isRecord(doc.units) ? doc.units : { name: '', scale: 1, speed: 0 },
    symmetry: isRecord(doc.symmetry) ? doc.symmetry : { mode: 'none', x: 0, y: 0 },
    objectTypes: Array.isArray(doc.objectTypes)
      ? doc.objectTypes.map((type: unknown) =>
          isRecord(type) && typeof type.blocksSight !== 'boolean'
            ? { ...type, blocksSight: findKitTypeBySource(typeof type.source === 'string' ? type.source : '')?.blocksSight ?? false }
            : type,
        )
      : [],
  }),
  /**
   * v5 → v6: one unnamed layer holding everything; image library entries get no category,
   * tags or favorite mark and an unknown hash.
   */
  5: (doc) => {
    const layers = Array.isArray(doc.layers) && doc.layers.length > 0 ? doc.layers : [{ id: 'layer-1', name: '', visible: true, locked: false }];
    const first = isRecord(layers[0]) && typeof layers[0].id === 'string' ? layers[0].id : 'layer-1';
    const onLayer = (items: unknown) =>
      Array.isArray(items) ? items.map((item: unknown) => (isRecord(item) && item.layerId === undefined ? { ...item, layerId: first } : item)) : items;
    return {
      ...doc,
      layers,
      objects: onLayer(doc.objects),
      notes: onLayer(doc.notes),
      routes: onLayer(doc.routes),
      assets: Array.isArray(doc.assets)
        ? doc.assets.map((asset: unknown) =>
            isRecord(asset) ? { category: '', tags: [], favorite: false, hash: '', ...asset } : asset,
          )
        : doc.assets,
    };
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Brings any supported older document up to SCHEMA_VERSION. Does not validate. */
export function migrate(
  data: unknown,
  migrations: Readonly<Record<number, Migration>> = MIGRATIONS,
  target: number = SCHEMA_VERSION,
): { ok: true; doc: Record<string, unknown>; from: number } | { ok: false; errors: string[] } {
  if (!isRecord(data)) return { ok: false, errors: ['(root): not a LevelCraft project (expected a JSON object)'] };
  const version = data.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, errors: ['schemaVersion: missing or invalid — not a LevelCraft project file'] };
  }
  if (version > target) {
    return {
      ok: false,
      errors: [`schemaVersion: file version ${version} is newer than this app supports (${target}). Update LevelCraft.`],
    };
  }
  let doc = data;
  for (let v = version; v < target; v++) {
    const step = migrations[v];
    if (!step) return { ok: false, errors: [`schemaVersion: no migration from version ${v}`] };
    doc = { ...step(doc), schemaVersion: v + 1 };
  }
  return { ok: true, doc, from: version };
}

/** Validates already-parsed data (e.g. from IndexedDB), migrating older versions first. */
export function loadProjectData(data: unknown): LoadResult {
  const migrated = migrate(data);
  if (!migrated.ok) return migrated;
  const parsed = parseProject(migrated.doc);
  if (!parsed.ok) return parsed;
  return { ok: true, project: parsed.project, migratedFrom: migrated.from === SCHEMA_VERSION ? null : migrated.from };
}

/** Parses project file text (JSON import). */
export function deserializeProject(text: string): LoadResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { ok: false, errors: [`(root): invalid JSON — ${error instanceof Error ? error.message : String(error)}`] };
  }
  return loadProjectData(data);
}

/**
 * Image bytes embedded in project files, keyed by `PixelAsset.blobId`, as base64 data URLs.
 * The browser keeps them in IndexedDB instead; files carry them so one file is a whole project.
 */
export type EmbeddedImages = Record<string, string>;

const IMAGE_DATA_URL = /^data:image\/(?:png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/]*={0,2}$/;

export function isImageDataUrl(value: unknown): value is string {
  return typeof value === 'string' && IMAGE_DATA_URL.test(value);
}

export type FileLoadResult =
  | { ok: true; project: Project; migratedFrom: number | null; images: EmbeddedImages; missingImages: string[] }
  | { ok: false; errors: string[] };

/** Project file text with the images the project uses embedded under `images`. */
export function serializeProjectFile(project: Project, images: EmbeddedImages): string {
  const used = new Set(project.assets.map((a) => a.blobId));
  const embedded = Object.fromEntries(
    Object.entries(images)
      .filter(([blobId]) => used.has(blobId))
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  return serializeProject(Object.keys(embedded).length > 0 ? ({ ...project, images: embedded } as Project) : project);
}

/**
 * Parses a project file. Embedded images are checked (only PNG / JPEG / WebP / SVG data URLs);
 * `missingImages` lists the names of assets whose picture is not in the file (they stay in the
 * library and can be replaced).
 */
export function deserializeProjectFile(text: string): FileLoadResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { ok: false, errors: [`(root): invalid JSON — ${error instanceof Error ? error.message : String(error)}`] };
  }
  const images: EmbeddedImages = {};
  const errors: string[] = [];
  if (isRecord(data) && data.images !== undefined) {
    if (!isRecord(data.images)) errors.push('images: expected an object of data URLs');
    else {
      for (const [blobId, value] of Object.entries(data.images)) {
        if (isImageDataUrl(value)) images[blobId] = value;
        else errors.push(`images.${blobId}: not a PNG, JPEG, WebP or SVG data URL`);
      }
    }
  }
  if (errors.length > 0) return { ok: false, errors };
  const result = loadProjectData(data);
  if (!result.ok) return result;
  const missingImages = result.project.assets.filter((a) => !(a.blobId in images)).map((a) => a.name);
  return { ...result, images, missingImages };
}

/** Project file text (JSON export). Stable key order, 2-space indent, trailing newline. */
export function serializeProject(project: Project): string {
  return `${JSON.stringify(project, null, 2)}\n`;
}
