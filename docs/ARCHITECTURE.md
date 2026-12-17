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
Every breaking change bumps `schemaVersion` and adds a migration
(`core/model/serialization.ts`, with tests). Versions: 1 = v0.1.0; 2 = image library
(`assets`, optional `objects[].image`; v1 files get `assets: []`); 3 = notes and link
lines (`notes`, `links`; older files get empty lists).

```ts
{
  schemaVersion: 3,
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
    image?: {                         // picture for pixel / combined view (Phase 7)
      assetId;                        // → assets[].id
      fit: 'stretch' | 'contain' | 'cover';
      offsetX; offsetY;               // map units, in the object's rotated frame
      scale;                          // > 0, around the box center
      rotation;                       // degrees, on top of the object's rotation
      opacity;                        // 0..1
      clip: boolean;                  // cut off at the object's box
    },
    properties: Record<string, unknown>; // engine-specific data, never interpreted
  }>,
  assets: Array<{                     // picture library (Phase 7)
    id; name;
    blobId;                           // image bytes: IndexedDB / embedded in files
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/svg+xml';
    width; height;                    // natural size in px
    pixelated: boolean;               // nearest-neighbour scaling (pixel art)
  }>,
  connections: Array<{
    id; name;
    kind: 'stairs' | 'elevator' | 'ladder' | 'ramp' | 'drop' | 'warp';
    oneWay: boolean;                  // one-way = stops[0] → stops[1]
    stops: Array<{ floorId; x; y }>;  // ≥ 2; floors by id; map units, fractions allowed
    properties: Record<string, unknown>;
  }>,
  notes: Array<{                      // design notes on the map (Phase 8)
    id; floorId;
    x; y; width; height;              // CENTER + size, map units (like objects, no rotation)
    title; body; color; category;     // category "" = none
    collapsed: boolean;               // folded: only the title bar is drawn / hit
  }>,
  links: Array<{                      // link lines between items (Phase 8)
    id;
    from: { kind: 'object' | 'note'; id };
    to:   { kind: 'object' | 'note'; id };   // may be on another floor
    type: 'relation' | 'trigger' | 'dependency' | 'route' | 'custom';
    label; description; color;
    style: 'solid' | 'dashed' | 'dotted';
    arrow: boolean;                   // arrow head at `to`
  }>,
}
```

Cross-reference rules checked by the schema: unique floor ids and levels, at most one
roof on the top level, unique object ids, every object's `floorId` exists, unique
connection ids, every connection satisfies its kind's rules (below), unique asset ids and
every object picture refers to an existing asset, unique note ids (also against object
ids), every note's floor exists, unique link ids, both ends of every link exist and differ.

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

## Editing and history (Phase 4)

- **Selection** (`features/selection/selectionStore.ts`) is UI state: object ids and
  connection stops (`{connectionId, index}`) on the active floor. It is cleared when the
  floor changes and pruned when items disappear (delete, undo).
- **Hit testing** (`features/selection/hitTest.ts`, pure): handles of the single selected
  object → connection stops → objects, topmost first. Box selection takes objects whose
  bounds touch the box and stops inside it.
- **Transform math** (`core/geometry/transform.ts`, pure): resizing works in the object's
  local (rotated) frame and keeps the opposite edge / corner fixed, never flips and never
  goes below 0.05 units. With snap on, axis-aligned objects snap the dragged edge to the
  grid; rotated ones snap side lengths to grid multiples. Rotation snaps to 15°. Moving
  snaps the grabbed item's bounds corner (or the stop itself) to the grid, so a group moves
  by whole cells while keeping fractional offsets between its members.
- **Edit operations** (`core/model/edit.ts`, pure): translate, update object / connection,
  set stop position, delete items. Deleting a stop that leaves a connection with fewer than
  two stops deletes the connection; deleting one elevator stop keeps the elevator.
- **History** (`features/history/history.ts`): whole-document snapshots (the document is
  immutable, so snapshots share structure). Every project-store action records one step;
  drags use `beginLive` / `updateLive` / `endLive`, so one drag is one step and Esc restores
  the start. Floor switching and selection are not part of history. At most 200 steps.

## Saving and export (Phase 5)

- **Files** (`core/model/serialization.ts`, pure): load = `JSON.parse` → `migrate` (chain of
  `MIGRATIONS[n]: vn → vn+1`, empty while the format is at version 1) → Zod validation.
  Files from a newer app version, non-project JSON and invalid documents are rejected with
  path-prefixed messages; nothing is half-loaded. Export writes the document as-is
  (`schemaVersion` included, 2-space JSON).
- **Browser storage** (`features/persistence`, Dexie / IndexedDB, database `levelcraft`,
  table `projects`): one row per project with a summary (name, updatedAt, counts) for the
  list. Rows are re-validated (and migrated) on every load. The last opened project id is in
  `localStorage` and is restored before the first render.
- **Autosave**: 400 ms after the last change (never mid-drag), plus Ctrl+S / the Save button
  immediately, plus a flush when the tab is hidden. An untouched new project is not stored
  until its first change or an explicit save, so reloading never piles up empty projects.
  Switching projects (New / Open / Import) saves pending changes first and clears undo history.
- **Import** creates a new local project (new id), so importing never overwrites a stored one.
- **SVG / PNG** (`features/export/svg.ts`, pure string building; PNG = the SVG rasterized
  on a canvas). The SVG user coordinate system *is* the map coordinate system; objects and
  connection markers carry `data-*` attributes (id, name, x, y, size, rotation, kind).
  Every floor is exported with the same frame (bounds of the whole project + 2 units,
  expanded to grid cells), so images of different floors overlay exactly.
  "All floors" downloads one file per floor (no zip dependency).

## Pixel images (Phase 7)

- **View modes** (`uiStore.viewMode`, remembered in localStorage): *shapes* (outlines and
  fills), *pixel* (pictures; objects without one keep their shape so nothing disappears),
  *combined* (pictures with outlines). Only the drawing changes — positions and sizes are
  the same document values in every mode. Export uses the same rules (`renderFloorSvg`
  `view` option).
- **Pictures belong to objects**: `object.image` is relative to the object (fit, offset,
  scale, rotation), so moving / resizing / rotating / duplicating the object carries its
  picture, and the picture math (`core/geometry/imageFit.ts`) is shared by canvas and export.
- **Image bytes are not in the document.** `PixelAsset.blobId` points to a row of the
  IndexedDB table `blobs` (Dexie v2, owned by one project). Saving and undo snapshots stay
  small; replacing a picture writes a new blob, so undo brings the old one back. Unused
  blobs are deleted when the project is opened again (history is empty then), when the
  project is deleted, and at start-up for projects that were never saved.
- **Files carry the images**: JSON export embeds used pictures as base64 data URLs under
  `images` (keyed by blob id); import validates them (PNG / JPEG / WebP / SVG only) and
  stores them under fresh blob ids. Files without image data still open (the library marks
  the picture as missing and offers *Replace*). SVG export stores each picture once
  (`<symbol>`) and places it per object (`<use>`).
- **Memory**: images are read and decoded only when shown, and decoded images the
  document no longer uses are released. Limits: 10 MB per file, 4096 px per side.
  SVG pictures are only drawn through `<img>` / canvas (never inlined), so their scripts
  do not run.
- **Pixel art** stays crisp when zoomed (`pixelated`, on by default for images ≤ 256 px).

## Notes and link lines (Phase 8)

- **Separate from connections.** `connections` are walkable paths between floors (stairs,
  elevators…) with their own rules; `links` are design annotations ("this switch opens
  that door") between any two objects or notes. Both stay in the document side by side.
- **Links refer to ids, never to positions.** Ends are `{kind, id}`, so lines follow
  their items when they move, resize, fold or change floor, and are re-laid out on every
  render (`features/links/linkLayout.ts`, edge-to-edge segments from
  `core/geometry/linkGeometry.ts`).
- **Referential integrity** (`core/model/notes.ts` `dropDanglingLinks`): deleting an
  object, a note or a floor removes the links that would dangle, in the same undo step.
  Duplicating a floor copies its notes and the links between copied items.
- **Links to other floors** are drawn from the item on the active floor towards the
  other item's position, dimmed, ending in a marker labelled "name (floor)"; clicking the
  marker (or an end in the properties panel / item link list) switches floor, selects the
  item and centers it (`features/links/focus.ts`).
- **Readability**: lines shorter than 70 px have no label; when something is selected,
  unrelated links fade; *focus* view fades the map to 35 % and *hidden* removes notes
  and links from the canvas and hit testing (toolbar eye button; remembered).
- **Link type defaults** (`LINK_TYPE_DEFAULTS`): each type comes with a color, line style
  and arrow; changing the type replaces only the properties still at the old type's
  default, so customised colors stay.
- **Export**: SVG / PNG draw notes (wrapped text) and links when "Include notes and link
  lines" is on; JSON always carries them.

## Interaction

| Input | Action |
| --- | --- |
| V / H / R / C / N / L | Select / Pan / Rectangle / Connection / Note / Link line tool |
| Note tool: click / drag | Place a default-size note at the click / a note of the dragged size |
| Link tool: drag from an item onto another, or click both | Create a link line (Esc cancels) |
| Select tool: click a note's ▾ | Fold / unfold the note |
| Select tool: click a link line / its far-end marker | Select the link / jump to the item on the other floor |
| Select tool: click / Shift+click | Select / add or remove from the selection |
| Select tool: drag an item | Move the selection (snap: whole cells; Alt: free) |
| Select tool: drag empty space | Box selection (Shift: add) |
| Select tool: square / round handle | Resize / rotate the single selected object |
| Arrows / Shift+arrows | Nudge the selection by 1 / 5 grid cells |
| Delete, Backspace | Delete the selection |
| Ctrl+A | Select everything on the active floor |
| Ctrl+Z / Ctrl+Shift+Z, Ctrl+Y | Undo / redo |
| Ctrl+S | Save now (also inside text fields) |
| Esc | Cancel the current drag; otherwise clear the selection |
| Rectangle tool: drag | Draw a rectangle (corners snapped when snap is on) |
| Rectangle tool: click | Place one grid cell (snap on) or a 1-cell square centered on the pointer (snap off) |
| Alt (while drawing) | Temporarily disable snapping |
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
- Phase 4: select (click, Shift+click, box, Ctrl+A), move, resize, rotate, nudge, delete;
  properties panel for objects (name, position, size, rotation, color) and connection
  points (connection name, one-way for warps, point position, remove an elevator floor);
  undo / redo for every document change.
- Phase 5: autosave in the browser (several projects, open / delete), project name,
  JSON export / import with validation and migrations, PNG (1× / 2× / 4×) and SVG export of
  the current floor or all floors.
- Phase 6: store-level unit tests (history, selection, connection tool), bundle
  splitting, MIT license, CI workflow, changelog, contributing guide, README.
- Phase 7: image library (import, drop, rename, replace, delete, pixel-art toggle,
  assign to selection, place on the map), per-object picture (fit, offset, scale,
  rotation, opacity, clip), shapes / pixel / combined view, pictures in SVG / PNG export
  and embedded in JSON files, schema v2 with migration.
- Phase 8: notes (place, edit title / body / color / category, fold, move, resize,
  duplicate, delete, list per floor or all floors with a category filter), link lines
  between objects and notes on any floors (5 types, label, description, color, style,
  arrow, reverse), focus on click, show / focus / hide toggle, notes and links in SVG /
  PNG export, schema v3 with migration.
- Not yet: copy / paste / duplicate of objects, editing several objects' properties at
  once, moving objects to another floor; syncing the same project open in two tabs (the
  last save wins).

## Provisional decisions (confirm or change)

- Map unit is abstract; default grid size = 1 unit; 1 unit = 32 px at 100%.
- Object position = center (matches most engines' transforms).
- Default object and copied-floor names are generated in the current UI language
  ("Rectangle 1" / "矩形 1", "Lobby copy" / "Lobby のコピー") and stored as user data.

## Release (Phase 6)

- License: MIT. Version 0.1.0 (0.x: the file format may still change, always with a
  migration). Changes are listed in `CHANGELOG.md`.
- The production build splits libraries into `react`, `konva` and `vendor` chunks
  (`vite.config.ts`), so app updates do not invalidate cached libraries and no chunk
  exceeds 500 kB.
- CI (`.github/workflows/ci.yml`): `npm run check` and the Playwright suite on Chromium for
  pushes to main and for pull requests.
- Hosting: `.github/workflows/pages.yml` deploys `dist/` to GitHub Pages
  (<https://wawtlt.github.io/LevelCraft/>) on every push to master. `base: './'` in
  `vite.config.ts` keeps asset URLs relative, so the same build works under any path.

## Roadmap after 0.1.0

Added on top of the finished Phases 0–6 (nothing earlier is redone):

7. Pixel images: image library, pictures on objects, shapes / pixel / combined view —
   **done (unreleased)**.
8. Notes and links: notes as their own document data (title, body, color, category,
   collapsed, size), link lines between objects and notes (relation, trigger,
   dependency, route, custom; description, color, style, arrow), focus on click, undo.
   Kept apart from the existing inter-floor `connections`. Schema v3 — **done (unreleased)**.
9. More languages: zh-CN, zh-TW, ko, es, fr, de, pt, ru in addition to en / ja; settings
   dialog, remembered choice, fallback to English, key-completeness test for every locale,
   locale-aware number / date formatting. Translations need native-speaker review.
10. Local-network co-editing: a Node.js session server started by the host
    (`npm run collab`), share key (crypto-random, expiry, re-issue, never logged), roles
    host / editor / viewer, live sync of document changes, cursors, selection, temporary
    edit locks. Transport kept behind an interface. No cloud, no accounts; the static
    GitHub Pages build keeps working without it.

## Open questions

- Showing the floor below as a faint overlay ("onion skin") to help line floors up.
