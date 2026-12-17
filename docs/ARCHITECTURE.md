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
lines (`notes`, `links`; older files get empty lists); 4 = genres, game modes and object
types (`genres`, `modes`, `objectTypes`, optional `objects[].typeId`; older files get empty
lists and untyped objects); 5 = routes, units, symmetry axis and `objectTypes[].blocksSight`
(older files get no routes, unnamed units at scale 1, no symmetry; types copied from the
built-in wall / cover / locked door block sight, every other type does not); 6 = layers
and image library fields (`layers`, optional `layerId` on objects / notes / routes,
`assets[].category / tags / favorite / hash`; older files get one unnamed layer holding
everything and library entries with no category, tags or favorite and an unknown hash).

```ts
{
  schemaVersion: 6,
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
    typeId?;                          // → objectTypes[].id (Phase 9); none = plain shape
    layerId?;                         // → layers[].id (Phase 11); none = bottom layer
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
    category; tags: string[];         // free text, "" / [] = none (Phase 11)
    favorite: boolean;
    hash;                             // SHA-256 of the bytes, "" = unknown (duplicate check)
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
    layerId?;                         // → layers[].id (Phase 11)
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
  genres: string[];                   // "fps", "racing"… or free text; may be empty (Phase 9)
  modes: string[];                    // "fps.bombDefusal"… or free text; may be empty
  objectTypes: Array<{                // kinds of objects used in this project (Phase 9)
    id; name; category; description;
    shape: 'box' | 'zone' | 'marker'; // solid box / dashed area / round point marker
    icon;                             // map icon id ("" = none, unknown ids draw nothing)
    color; width; height;             // look and size of newly placed objects
    fields: Array<{                   // custom fields; values live in objects[].properties[key]
      key; label;
      kind: 'text' | 'number' | 'boolean' | 'select' | 'color';
      options: string[]; default; sequence: boolean;   // sequence: numbered in placing order
    }>,
    source;                           // "racing.checkpoint" when copied from a built-in kit
    blocksSight: boolean;             // stops the sight-line check (walls, cover) (Phase 10)
  }>,
  routes: Array<{                     // paths on one floor (Phase 10)
    id; floorId; name; description;
    kind: 'player' | 'enemy' | 'patrol' | 'racingLine' | 'other';
    points: Array<{ x; y }>;          // 2+, in drawing order, map units
    closed: boolean;                  // last point joins the first (laps, patrol loops)
    color; style: 'solid' | 'dashed' | 'dotted'; arrow: boolean;
    layerId?;                         // → layers[].id (Phase 11)
  }>,
  units: { name; scale; speed };      // 1 map unit = `scale` `name`s; speed per second (0 = off)
  symmetry: {                         // map symmetry axis (Phase 10)
    mode: 'none' | 'vertical' | 'horizontal' | 'point';
    x; y;                             // the vertical / horizontal line, or the point
  },
  layers: Array<{                     // 1+, drawing order bottom first (Phase 11)
    id; name;                         // "" = the unnamed default layer
    visible: boolean; locked: boolean;
  }>,
}
```

Cross-reference rules checked by the schema: unique floor ids and levels, at most one
roof on the top level, unique object ids, every object's `floorId` exists, unique
connection ids, every connection satisfies its kind's rules (below), unique asset ids and
every object picture refers to an existing asset, unique note ids (also against object
ids), every note's floor exists, unique link ids, both ends of every link exist and differ,
unique object type ids, unique field keys per type, every `typeId` refers to a type,
unique route ids and every route's floor exists, at least one layer, unique layer ids and
every `layerId` refers to a layer.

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

## Genres and object types (Phase 9)

- **Kits are templates in code, types are project data.** `core/kits/kits.ts` lists the
  built-in genre kits (Common, FPS / TPS, Racing, Horror, RPG / Action) as plain data:
  shape, icon, color, default size and fields per type, keys only. The first time a kit type
  is placed it is copied into `project.objectTypes` (`ensureKitType`), with its texts in the
  current UI language. From then on it is the project's own type: editable, exportable, and
  the project file needs no kit to open. Adding a kit = one data entry + locale strings
  (a unit test checks every kit key has a text in every locale).
- **No genre-specific code paths.** A spawn, a checkpoint and a user's own "Lever" are the
  same thing: an object (`kind: 'rect'`, box geometry, hit testing, undo, export unchanged)
  with a `typeId`. Genre-specific data is custom fields whose values go into the existing
  `properties` bag, so engine exporters can read them later without schema changes.
- **Genres** only choose which kits the library offers (none chosen = all kits) and
  document the design; maps work the same without one. Several genres and game modes can
  be set; built-in ids are translated, anything else is shown as typed.
- **Shapes**: *box* (solid, walls / cover), *zone* (dashed area, bomb site / danger zone),
  *marker* (round point with a facing notch, spawns / items). Icons and sequence numbers stay
  upright and screen-sized; canvas and SVG export share `features/objectTypes/typeStyle.ts`.
- **Editing a type** applies to its objects: shape / icon at once, color for objects still
  in the old type color, renaming a field key moves the stored values. Deleting a type keeps
  its objects as plain objects with their values (one undo step).
- **Sharing types**: "Export this project's types" writes a `levelcraft-object-types` JSON
  file; importing it skips types already present (same built-in source or same id + name).

## Routes, measuring and symmetry (Phase 10)

- **Routes** (`core/model/routes.ts`) are their own entity, not objects: a polyline on one
  floor with 2+ points, optionally closed. The kind only sets a label and default look;
  changing it updates only look settings still at the old kind's defaults. Routes move,
  delete, undo, copy with their floor and box-select like other items (`ItemRefs.routeIds`).
  Length / lap length, enclosed area (closed routes) and travel time are computed, never
  stored. "Route through these objects" orders objects by their type's numbered field
  (checkpoint 1, 2, 3…) or else by name, and makes a closed racing line for racing
  checkpoints.
- **Units** are display only: stored coordinates stay map units. `scale` converts lengths,
  `scale²` areas; `speed` turns lengths into travel times. No unit is assumed (unnamed
  units read "u" / "マス").
- **Measure tool** (M): a transient ruler (not saved) with distance, Δx / Δy, travel time
  and a top-down line-of-sight check (`core/geometry/measure.ts`): the segment is clipped
  against every object whose type blocks sight (Liang–Barsky in the object's rotated
  frame); a blocker containing either end is ignored. Height and partial cover are not
  modelled.
- **Symmetry** (`core/model/symmetry.ts`): vertical / horizontal axis or point. Mirrored
  copies keep type, color, picture and values; rotation mirrors so a marker's facing
  mirrors too (vertical: −r, horizontal: 180° − r, point: r + 180°). An object has a
  counterpart when an object of the same type and size (or swapped size) sits at the
  mirrored center within 0.05 units; objects on the axis can match themselves.

## Layers, draw order and the image library (Phase 11)

- **Layers** (`core/model/layers.ts`) are project-wide, like the coordinate system: a layer
  holds objects, notes and routes on every floor. Connections (stairs, elevators…) and
  link lines are not on layers; a link line is hidden while either end is. Order in
  `layers` = drawing order of objects (bottom first); notes and routes stay above objects
  as before. Items without `layerId` count as the bottom layer; reordering layers first
  writes that layer onto them, so their place never changes silently.
- Hidden layers are not drawn, hit, box-selected or Ctrl+A-selected; locked layers are
  drawn but not hit or selected. Both drop their items from the selection. The canvas works
  on a cached projection (`layerView`), so hit testing and drawing stay pure functions.
- New items go on the **active layer** (UI state, not saved). While it is hidden or locked,
  the drawing tools refuse to draw and show a bar with "Show and unlock"; "Place on the
  map" and "Route through these objects" are disabled.
- Deleting a layer that holds items asks: move them to the layer below (above for the
  bottom layer) or delete them (with their link lines). Every layer change is one undo step.
- **Draw order** within a floor and layer is the order in `objects`: front / back / one
  step (Ctrl+Shift+] / Ctrl+Shift+[ / Ctrl+] / Ctrl+[) reorder only the selected objects
  inside their own floor and layer group.
- **Export** takes the shown layers by default; any layers can be picked, and "one file per
  layer" writes floor × layer files in the same frame so they stack. SVG objects carry
  `data-layer-id`.
- **Image library**: category, tags (comma-separated), favorite (listed first), search in
  name / category / tags, a category / favorites filter and a thumbnail grid. Imports are
  hashed (SHA-256, Web Crypto) and a picture already in the library is refused with its
  name. Entries from older files have no hash and are not compared until replaced.

## Interaction

| Input | Action |
| --- | --- |
| V / H / R / C / N / L / W / M | Select / Pan / Rectangle / Connection / Note / Link line / Route / Measure tool |
| Route tool: click / double-click or Enter | Add a point / finish (click the first point: closed loop; Backspace: remove last point; Esc: cancel) |
| Select tool, selected route: drag a point / a ⊕ / double-click a point | Move the point / add a point / delete the point |
| Measure tool: drag | Distance, travel time and line of sight (Esc clears) |
| Note tool: click / drag | Place a default-size note at the click / a note of the dragged size |
| Link tool: drag from an item onto another, or click both | Create a link line (Esc cancels) |
| Select tool: click a note's ▾ | Fold / unfold the note |
| Select tool: click a link line / its far-end marker | Select the link / jump to the item on the other floor |
| Object library: click a type | Arm it: click on the map = type's size, drag = any size; Esc stops |
| Select tool: click / Shift+click | Select / add or remove from the selection |
| Select tool: drag an item | Move the selection (snap: whole cells; Alt: free) |
| Select tool: drag empty space | Box selection (Shift: add) |
| Select tool: square / round handle | Resize / rotate the single selected object |
| Arrows / Shift+arrows | Nudge the selection by 1 / 5 grid cells |
| Delete, Backspace | Delete the selection |
| Ctrl+A | Select everything on the active floor (shown, unlocked layers) |
| Ctrl+] / Ctrl+[ (Shift: to the front / back) | Draw the selected objects one step above / below |
| Layers tab: click / double-click a layer | Make it active (new items go there) / rename |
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
- Phase 9: genres and game modes per project, object library with built-in kits (Common,
  FPS / TPS, Racing, Horror, RPG / Action; ~70 types), custom object types (shape, icon,
  color, size, custom fields), type editor, typed object drawing (box / area / marker, icon,
  sequence number), type fields in the properties, type for several objects at once, type
  library export / import, typed objects in SVG / PNG export, note search, "Event flow"
  link type, schema v4 with migration.
- Phase 10: routes (route tool, 5 kinds, point editing, closed loops, length / lap / area /
  travel time, reverse, routes through objects incl. racing lines from numbered
  checkpoints), measure tool with line-of-sight check, "blocks sight" on object types,
  project units (name, scale, speed) and real sizes in the properties, symmetry axis with
  mirrored copies and an unmatched-object check, routes in SVG / PNG export, schema v5 with
  migration. Not done: a route list panel, sectors / split times, height-aware sight lines.
- Phase 11: project layers (add above the active one, rename, show / hide, lock, move up /
  down, duplicate with items and inner link lines, delete with move-or-delete choice),
  active layer for new items, layer picker for objects / notes / routes, draw order
  buttons and shortcuts, layer selection and per-layer files in SVG / PNG export, image
  library categories / tags / favorites / search / filter / thumbnail grid / duplicate
  check, schema v6 with migration. Not done: per-floor layer visibility, layers for
  connections, drag-and-drop reordering, duplicate check for images from older files.
- Not yet: copy / paste / duplicate of objects, editing several objects' properties at
  once, moving objects to another floor; syncing the same project open in two tabs (the
  last save wins).

## Provisional decisions (confirm or change)

- Map unit is abstract; default grid size = 1 unit; 1 unit = 32 px at 100%.
- Object position = center (matches most engines' transforms).
- Default object and copied-floor names are generated in the current UI language
  ("Rectangle 1" / "矩形 1", "Lobby copy" / "Lobby のコピー") and stored as user data.
- Kit types are copied into the project in the current UI language (name, category, field
  labels, select choices), like default names; select values are stored as that text. A
  project edited in two languages can therefore mix languages in its type names.
- Typed objects keep the rectangle model (box geometry, rotation); markers are drawn round
  but are hit and resized as their box. Paths are routes (Phase 10), not objects.
- Only object types can block sight (a type setting), not single objects; plain objects
  without a type never block. Kit walls, cover and locked doors block by default.
- Mirrored copies keep the original's name and field values (e.g. a team field is not
  swapped). Below 1024 px the toolbar drops the Save and Pan buttons (autosave / Ctrl+S,
  Space-drag / middle button / H still work) to fit the Route and Measure tools.
- Layers are shared by all floors (not per floor). Layer order only orders objects; notes
  and routes are always drawn above objects. Layer visibility and locks are saved with the
  project (they are part of the document, so they also undo).
- New layers are added above the active layer and become active. The default layer has no
  stored name and shows as "Base" / "ベース".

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

The expansion brief of 2026-12 (any game genre, Stages A–J) replaces the old items 9–10
below with this order; nothing already done is redone:

9. Genres and object types (Stage B foundation) — **done (unreleased)**.
10. Routes and measurement (rest of Stage B, Stage F measuring): polyline paths (player /
    enemy / patrol routes, racing line through ordered checkpoints, course length),
    distance / length / area tool, project units with a conversion factor (no engine unit
    is assumed to be a real-world size), simple 2D sight-line and symmetry helpers —
    **done (unreleased)**; racing sectors and a route list are left for later.
11. Layers and asset management (Stages D, C): project layers with show / hide / lock /
    order / duplicate, objects and annotations assigned to layers, per-layer export, safe
    handling on delete; draw order of objects / pictures; image library categories, tags,
    favorites, search, duplicate detection, thumbnails — **done (unreleased)**.
12. Mobile and tablet (Stage E): drawers / bottom sheets on narrow screens, pinch zoom,
    two-finger pan, long-press menu, touch-sized handles, safe areas. Needs real-device checks.
13. Templates (Stage F): built-in genre templates and user templates, applied without
    breaking the open project.
14. Backup, restore and map comparison (Stage G): periodic / manual backups in IndexedDB
    with limits, restore, backup before schema migrations, diff view (added / removed /
    moved / resized objects, notes, links).
15. Languages and PWA (Stage H): zh-CN, zh-TW, ko, es, fr, de, pt, ru; settings screen;
    offline start via a service worker that never touches user data.
16. Local-network co-editing (Stage I): see the old item 10 below.
17. Release preparation (Stage J): screenshots, demo project, issue templates.

Earlier plan (kept for reference):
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
- Migrations currently upgrade stored projects in place; a backup of the pre-migration data
  is planned with backups (Phase 14). All migrations so far only add empty lists.
- Hosting the LAN session from a phone / tablet browser is not possible (a browser cannot
  open a listening socket); hosts need the Node.js server on a PC. To confirm in Phase 16.
