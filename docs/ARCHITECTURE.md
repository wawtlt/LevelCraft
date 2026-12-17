# Architecture

## Layers

```
┌──────────────────────────────────────────────────────────┐
│ app/ + components/      React UI (layout, panels, toolbar) │
├──────────────────────────────────────────────────────────┤
│ features/* + stores/    Feature UI, interaction hooks,     │
│                         Zustand stores                     │
├──────────────────────────────────────────────────────────┤
│ core/                   Pure TS domain: model, Zod schema, │
│                         geometry, snapping, migrations     │
└──────────────────────────────────────────────────────────┘
```

Dependencies only point downwards. `core/` never imports React, Konva, Zustand, Dexie or
the DOM, so it can be reused by CLI tools or engine-specific exporters later.
`lib/` holds small UI-side helpers (number formatting, colors).

## Coordinate system

- One **logical coordinate system** shared by every floor. `x` grows to the right, `y`
  grows downwards (screen convention). Units are abstract **map units**; exporters map
  them to engine units (studs, meters, ...).
- The **viewport** (`core/geometry/viewport.ts`, state in `features/canvas/viewportStore.ts`)
  converts map units to screen pixels: `screen = offset + world * scale`.
  At 100% zoom, 1 map unit = 32 px (`BASE_SCALE`). Zoom range 10%–800%.
- Positions are stored unrounded. **Snapping is a correction at input time**
  (`core/geometry/snap.ts`): with snap on, placement snaps to the grid; with snap off (or
  Alt held) the exact fractional value is stored.

## Project document (`core/model/schema.ts`)

Validated with Zod; `parseProject()` is the entry point for any untrusted data.
`schemaVersion` 1 is **unstable** until the first public release (it may still change
without a migration); afterwards every breaking change bumps the version and adds a
migration.

```ts
{
  schemaVersion: 1,
  id: string,
  name: string,                       // "" = untitled (UI shows a localized label)
  grid: { size: number },             // map units per cell
  floors: Array<{ id; name; level }>, // name = display only; level: 0 ground, <0 basement
  objects: Array<{
    id; floorId;                      // floor referenced by id only
    kind: 'rect'; name;
    x; y;                             // CENTER of the object, map units, fractions allowed
    width; height;                    // map units, > 0
    rotation;                         // degrees, clockwise
    fill;                             // #RRGGBB[AA]
    properties: Record<string, unknown>; // engine-specific data, never interpreted
  }>,
}
```

Cross-reference rules checked by the schema: unique floor ids, unique object ids, every
object's `floorId` exists. Inter-floor `connections` are added in Phase 3.

## Interaction (Phase 1)

| Input | Action |
| --- | --- |
| V / H / R | Select / Pan / Rectangle tool |
| Rectangle tool: drag | Draw a rectangle (corners snapped when snap is on) |
| Rectangle tool: click | Place one grid cell (snap on) or a 1-cell square centered on the pointer (snap off) |
| Alt (while drawing) | Temporarily disable snapping |
| Esc (while drawing) | Cancel |
| Wheel | Zoom around the pointer |
| Pan tool drag, middle-button drag, Space + drag | Pan |
| Toolbar − / % / + | Zoom out / reset view / zoom in |

Pointer handling is in `features/canvas/useCanvasInteraction.ts`; placement math is in
`features/objects/placement.ts` (pure, unit-tested). Konva only renders.

## Current state

- Phase 0: layout, theme, i18n (en/ja).
- Phase 1: grid, snap, free placement, zoom/pan, rectangle placement, object list,
  pointer position in the status bar.
- Not yet: selecting / moving / editing objects (Phase 4), floors management (Phase 2),
  saving (Phase 5 — reloading the page loses the project for now).

## Provisional decisions (confirm or change)

- Map unit is abstract; default grid size = 1 unit; 1 unit = 32 px at 100%.
- Object position = center (matches most engines' transforms).
- A new project starts with a single floor "1F" (level 0) until Phase 2 defines presets.
- Default object names are generated in the current UI language ("Rectangle 1" / "矩形 1")
  and stored as normal user data.

## Open questions

- License for the open-source release (MIT / Apache-2.0 / ...).
- Floor presets: which floors a new project starts with (e.g. B1F / 1F / RF).
