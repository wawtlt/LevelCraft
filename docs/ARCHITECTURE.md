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
  floors: Array<{
    id; name;                         // name = display only
    level;                            // 0 ground, <0 basement, >0 upper (contiguous)
    kind: 'floor' | 'roof';           // at most one roof, always the topmost level
  }>,
  objects: Array<{
    id; floorId;                      // floor referenced by id only
    kind: 'rect'; name;
    x; y;                             // CENTER of the object, map units, fractions allowed
    width; height;                    // map units, > 0
    rotation;                         // degrees, clockwise
    fill;                             // #RRGGBB[AA]
    properties: Record<string, unknown>; // engine-specific data, never interpreted
  }>,
  connections: Array<{
    id; name;
    kind: 'stairs' | 'elevator' | 'ladder' | 'ramp' | 'drop' | 'warp';
    oneWay: boolean;                  // one-way = stops[0] → stops[1]
    stops: Array<{ floorId; x; y }>;  // ≥ 2; floors by id; map units, fractions allowed
    properties: Record<string, unknown>;
  }>,
}
```

Cross-reference rules checked by the schema: unique floor ids and levels, at most one
roof on the top level, unique object ids, every object's `floorId` exists, unique
connection ids, and every connection satisfies its kind's rules (below).

## Floors (Phase 2, `core/model/floors.ts`)

- A new project starts with **1F only** (decided).
- Levels are renumbered after every operation (`normalizeLevels`): basements -1, -2, …;
  ground and above 0, 1, 2, …; the roof sits on top. The ground floor stays at level 0.
- **Automatic names follow levels, custom names never change.** A floor whose name equals
  its automatic label (`1F`, `B2F`, `RF`, …) is relabeled when its level changes; any
  name the user typed is kept as is. Everything refers to floors by id, so neither
  renumbering nor renaming breaks references.
- Add: "Floor" (above the highest regular floor; the roof moves up), "Basement" (below
  the deepest), "Roof" (once).
- Duplicate: copies the floor and its objects (new ids, deep-copied `properties`) directly
  above the source — directly below it for basements. The roof cannot be duplicated.
- Delete: removes the floor and its objects; asks for confirmation when objects would be
  lost. The last remaining floor cannot be deleted. The floor below becomes active.
- Rename: double-click a floor (or the pencil button). Empty names are ignored.

## Connections (Phase 3, `core/model/connectionRules.ts`, `connections.ts`)

| Kind | Stops | Same floor | Direction |
| --- | --- | --- | --- |
| stairs, ladder, ramp | exactly 2 | no | two-way |
| elevator | 2 or more, one per floor | no | two-way |
| drop | exactly 2 | no | one-way, downwards only |
| warp | exactly 2 | yes | user choice |

- `validateConnection` is the single source of these rules; the schema and every operation
  use it, so an invalid connection never enters the document.
- Creating (connection tool, C): click the first stop → choose the next floor (the view
  switches) → click the stop there. Elevators can keep adding floors until "Done"; existing
  elevators get more floors with the panel's + button. Esc ends the operation (a connection
  that already has two stops is kept). The view returns to the starting floor.
- Stops on other floors of the connection being built are shown as faint ghosts, so ends
  can be lined up in the shared coordinate system.
- Deleting a floor drops its stops; connections left with fewer than two stops are removed.
  Duplicating a floor does not copy connections.
- Markers are drawn in screen space (constant size); the label says where you can go:
  `↔ 2F`, `→ B1F`, `← 2F`.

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
- Phase 2: floors — add (floor / basement / roof), duplicate, delete, rename, switch the
  active floor; objects are placed on and shown for the active floor only.
- Phase 3: connections — 6 kinds, multi-floor elevators, one-way drops / warps, panel
  with delete and "add floor to elevator", markers and labels on the canvas.
- Not yet: selecting / moving / editing objects and connection stops, renaming
  connections, removing a single elevator stop, undo (Phase 4); saving (Phase 5 —
  reloading the page loses the project for now).

## Provisional decisions (confirm or change)

- Map unit is abstract; default grid size = 1 unit; 1 unit = 32 px at 100%.
- Object position = center (matches most engines' transforms).
- Default object and copied-floor names are generated in the current UI language
  ("Rectangle 1" / "矩形 1", "Lobby copy" / "Lobby のコピー") and stored as user data.

## Open questions

- License for the open-source release (MIT / Apache-2.0 / ...).
- Showing the floor below as a faint overlay ("onion skin") to help line floors up.
