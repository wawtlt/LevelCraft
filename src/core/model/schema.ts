import { z } from 'zod';
import { CONNECTION_KINDS, validateConnection } from './connectionRules';

/**
 * Project document schema.
 *
 * Every breaking change bumps SCHEMA_VERSION and adds a migration in serialization.ts.
 *   1: floors, objects, connections (v0.1.0)
 *   2: image library (`assets`) and optional `image` on objects
 *   3: notes and link lines (`notes`, `links`)
 */
export const SCHEMA_VERSION = 3;

export const LINK_TYPES = ['relation', 'trigger', 'dependency', 'route', 'custom'] as const;
export const LINE_STYLES = ['solid', 'dashed', 'dotted'] as const;
export const LINK_END_KINDS = ['object', 'note'] as const;

export const IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'] as const;
export const IMAGE_FITS = ['stretch', 'contain', 'cover'] as const;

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
 * An image in the project's library (top-down artwork for pixel view).
 * The image bytes live outside the document, under `blobId` (IndexedDB in the browser,
 * embedded in exported JSON files). Replacing the picture assigns a new `blobId`, so undo
 * can bring the previous picture back.
 */
export const PixelAssetSchema = z.object({
  id: Id,
  name: z.string(),
  blobId: Id,
  mimeType: z.enum(IMAGE_MIME_TYPES),
  /** Natural size in pixels. */
  width: Positive,
  height: Positive,
  /** Nearest-neighbour scaling: crisp pixel art instead of smoothed edges. */
  pixelated: z.boolean(),
});

/**
 * The picture drawn in an object's box in pixel / combined view. Everything is relative to
 * the object, so moving, resizing or rotating the object carries the picture with it and
 * switching the view mode never changes positions or sizes.
 */
export const ObjectImageSchema = z.object({
  assetId: Id,
  /** How the picture fills the object's box before `scale` is applied. */
  fit: z.enum(IMAGE_FITS),
  /** Shift from the box center, in map units, in the object's own (rotated) frame. */
  offsetX: Finite,
  offsetY: Finite,
  scale: Positive,
  /** Extra rotation of the picture inside the box, degrees clockwise. */
  rotation: Finite,
  opacity: z.number().min(0).max(1),
  /** Cut the picture off at the object's box. */
  clip: z.boolean(),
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
  /** Optional picture for pixel view. */
  image: ObjectImageSchema.optional(),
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

/**
 * A note on the map (gimmick / spec memo). Separate from objects: it never takes part in
 * engine data, only in design. Axis-aligned; x / y is the center like objects. A collapsed
 * note shows only its title bar (the stored size is kept for expanding again).
 */
export const NoteSchema = z.object({
  id: Id,
  floorId: Id,
  x: Finite,
  y: Finite,
  width: Positive,
  height: Positive,
  title: z.string(),
  body: z.string(),
  color: HexColor,
  /** Free label for grouping and filtering ("" = none). */
  category: z.string(),
  collapsed: z.boolean(),
});

/** One end of a link line: an object or a note, by id (any floor). */
export const LinkEndSchema = z.object({
  kind: z.enum(LINK_END_KINDS),
  id: Id,
});

/**
 * A line between two objects / notes describing how they relate (gimmick design). Not the
 * same as `connections`, which are walkable routes between floors. Direction: from → to.
 */
export const LinkSchema = z.object({
  id: Id,
  from: LinkEndSchema,
  to: LinkEndSchema,
  type: z.enum(LINK_TYPES),
  /** Short text on the line (the type name is shown when empty). */
  label: z.string(),
  description: z.string(),
  color: HexColor,
  style: z.enum(LINE_STYLES),
  /** Arrowhead at the `to` end. */
  arrow: z.boolean(),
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
    assets: z.array(PixelAssetSchema),
    notes: z.array(NoteSchema),
    links: z.array(LinkSchema),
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

    const assetIds = new Set<string>();
    project.assets.forEach((asset, index) => {
      if (assetIds.has(asset.id)) {
        ctx.addIssue({ code: 'custom', message: `Duplicate asset id "${asset.id}"`, path: ['assets', index, 'id'] });
      }
      assetIds.add(asset.id);
    });
    project.objects.forEach((object, index) => {
      if (object.image && !assetIds.has(object.image.assetId)) {
        ctx.addIssue({
          code: 'custom',
          message: `Object image refers to unknown asset "${object.image.assetId}"`,
          path: ['objects', index, 'image', 'assetId'],
        });
      }
    });

    const noteIds = new Set<string>();
    project.notes.forEach((note, index) => {
      if (noteIds.has(note.id) || objectIds.has(note.id)) {
        ctx.addIssue({ code: 'custom', message: `Duplicate note id "${note.id}"`, path: ['notes', index, 'id'] });
      }
      noteIds.add(note.id);
      if (!floorIds.has(note.floorId)) {
        ctx.addIssue({ code: 'custom', message: `Note refers to unknown floor "${note.floorId}"`, path: ['notes', index, 'floorId'] });
      }
    });
    const linkIds = new Set<string>();
    project.links.forEach((link, index) => {
      if (linkIds.has(link.id)) {
        ctx.addIssue({ code: 'custom', message: `Duplicate link id "${link.id}"`, path: ['links', index, 'id'] });
      }
      linkIds.add(link.id);
      for (const end of ['from', 'to'] as const) {
        const { kind, id } = link[end];
        if (!(kind === 'object' ? objectIds : noteIds).has(id)) {
          ctx.addIssue({ code: 'custom', message: `Link refers to unknown ${kind} "${id}"`, path: ['links', index, end] });
        }
      }
      if (link.from.kind === link.to.kind && link.from.id === link.to.id) {
        ctx.addIssue({ code: 'custom', message: 'A link cannot connect an item to itself', path: ['links', index] });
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
export type PixelAsset = z.infer<typeof PixelAssetSchema>;
export type ImageMimeType = PixelAsset['mimeType'];
export type ObjectImage = z.infer<typeof ObjectImageSchema>;
export type ImageFit = ObjectImage['fit'];
export type Note = z.infer<typeof NoteSchema>;
export type LinkEnd = z.infer<typeof LinkEndSchema>;
export type Link = z.infer<typeof LinkSchema>;
export type LinkType = Link['type'];
export type LineStyle = Link['style'];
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
