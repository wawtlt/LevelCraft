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
 * Migrations keyed by the version they upgrade FROM. Empty while the format is at version 1;
 * the first breaking change adds `1: (doc) => ...` here, bumps SCHEMA_VERSION and adds tests.
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {};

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

/** Project file text (JSON export). Stable key order, 2-space indent, trailing newline. */
export function serializeProject(project: Project): string {
  return `${JSON.stringify(project, null, 2)}\n`;
}
