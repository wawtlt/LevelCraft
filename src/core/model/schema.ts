import { z } from 'zod';
import { CONNECTION_KINDS, validateConnection } from './connectionRules';

/**
 * Project document schema.
 *
 * Version 1 is still unstable: it may change without a migration until the first public
 * release. After that, every breaking change bumps SCHEMA_VERSION and adds a migration.
 */
export const SCHEMA_VERSION = 1;

const Id = z.string().min(1);
const Finite = z.number();
const Positive = z.number().positive();
const HexColor = z.string().regex(/^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, 'Expected #RRGGBB or #RRGGBBAA');

/**
 * A floor (level) of the building.
 * `id` is immutable and is the only thing other data refers to.
 * `name` is a free display label ("B1F", "1F", "RF", ...): renaming never breaks references.
 * `level` is the vertical position: 0 = ground, negative = basement, positive = above.
 * `kind: 'roof'` marks the roof, which is always the topmost floor (at most one).
 */
export const FloorSchema = z.object({
  id: Id,
  name: z.string(),
  level: z.number().int(),
  kind: z.enum(['floor', 'roof']),
});

/**
 * A placed object. Position is the **center** in logical map units (fractions allowed),
 * size is in map units, rotation is in degrees, clockwise (y axis points down).
 */
export const MapObjectSchema = z.object({
  id: Id,
  floorId: Id,
  kind: z.literal('rect'),
  name: z.string(),
  x: Finite,
  y: Finite,
  width: Positive,
  height: Positive,
  rotation: Finite,
  fill: HexColor,
  /** Free-form, engine-specific data. LevelCraft never interprets it. */
  properties: z.record(z.string(), z.unknown()),
});

/** One end (or stop) of a connection: a point on a floor, in map units. */
export const ConnectionStopSchema = z.object({
  floorId: Id,
  x: Finite,
  y: Finite,
});

/**
 * A link between floors (stairs, elevator, ...). Rules per kind live in connectionRules.ts.
 * One-way connections go from stops[0] to stops[1].
 */
export const ConnectionSchema = z.object({
  id: Id,
  kind: z.enum(CONNECTION_KINDS),
  name: z.string(),
  oneWay: z.boolean(),
  stops: z.array(ConnectionStopSchema).min(2),
  /** Free-form, engine-specific data. LevelCraft never interprets it. */
  properties: z.record(z.string(), z.unknown()),
});

export const GridSettingsSchema = z.object({
  /** Grid cell size in map units. */
  size: Positive,
});

export const ProjectSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    id: Id,
    name: z.string(),
    grid: GridSettingsSchema,
    floors: z.array(FloorSchema).min(1),
    objects: z.array(MapObjectSchema),
    connections: z.array(ConnectionSchema),
  })
  .superRefine((project, ctx) => {
    const floorIds = new Set<string>();
    const levels = new Set<number>();
    project.floors.forEach((floor, index) => {
      if (floorIds.has(floor.id)) {
        ctx.addIssue({ code: 'custom', message: `Duplicate floor id "${floor.id}"`, path: ['floors', index, 'id'] });
      }
      floorIds.add(floor.id);
      if (levels.has(floor.level)) {
        ctx.addIssue({ code: 'custom', message: `Duplicate floor level ${floor.level}`, path: ['floors', index, 'level'] });
      }
      levels.add(floor.level);
    });

    const roofs = project.floors.filter((floor) => floor.kind === 'roof');
    if (roofs.length > 1) {
      ctx.addIssue({ code: 'custom', message: 'At most one roof is allowed', path: ['floors'] });
    }
    const maxLevel = Math.max(...project.floors.map((floor) => floor.level));
    roofs.forEach((roof) => {
      if (roof.level !== maxLevel) {
        const index = project.floors.indexOf(roof);
        ctx.addIssue({ code: 'custom', message: 'The roof must be the topmost floor', path: ['floors', index, 'level'] });
      }
    });

    const objectIds = new Set<string>();
    project.objects.forEach((object, index) => {
      if (objectIds.has(object.id)) {
        ctx.addIssue({ code: 'custom', message: `Duplicate object id "${object.id}"`, path: ['objects', index, 'id'] });
      }
      objectIds.add(object.id);
      if (!floorIds.has(object.floorId)) {
        ctx.addIssue({
          code: 'custom',
          message: `Object refers to unknown floor "${object.floorId}"`,
          path: ['objects', index, 'floorId'],
        });
      }
    });

    const connectionIds = new Set<string>();
    project.connections.forEach((connection, index) => {
      if (connectionIds.has(connection.id)) {
        ctx.addIssue({
          code: 'custom',
          message: `Duplicate connection id "${connection.id}"`,
          path: ['connections', index, 'id'],
        });
      }
      connectionIds.add(connection.id);
      for (const problem of validateConnection(project.floors, connection)) {
        ctx.addIssue({ code: 'custom', message: problem, path: ['connections', index] });
      }
    });
  });

export type Floor = z.infer<typeof FloorSchema>;
export type FloorKind = Floor['kind'];
export type ConnectionStop = z.infer<typeof ConnectionStopSchema>;
export type Connection = z.infer<typeof ConnectionSchema>;
export type MapObject = z.infer<typeof MapObjectSchema>;
export type MapObjectKind = MapObject['kind'];
export type GridSettings = z.infer<typeof GridSettingsSchema>;
export type Project = z.infer<typeof ProjectSchema>;

export type ParseResult = { ok: true; project: Project } | { ok: false; errors: string[] };

/** Validates untrusted data (imported JSON, stored data) as a project document. */
export function parseProject(data: unknown): ParseResult {
  const result = ProjectSchema.safeParse(data);
  if (result.success) return { ok: true, project: result.data };
  return {
    ok: false,
    errors: result.error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`),
  };
}
