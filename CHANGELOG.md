# Changelog

All notable changes to LevelCraft are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/). While the version is 0.x, the project file
format may still change; every change comes with an automatic migration.

## [Unreleased]

### Layers, draw order and image library

- Layers tab (left sidebar): add, rename, show / hide, lock, move up / down, duplicate
  (with items on every floor) and delete layers. A layer is shared by all floors and holds
  objects, notes and routes; hidden or locked layers cannot be selected or edited.
- New items go on the active layer; drawing on a hidden or locked layer is refused with a
  "Show and unlock" hint. Deleting a layer with items asks whether to move or delete them.
- Layer picker in the properties for objects, notes and routes (also several at once).
- Draw order: bring to front / forward, send backward / to back (buttons and
  Ctrl+Shift+] / Ctrl+] / Ctrl+[ / Ctrl+Shift+[).
- Export: choose the layers to include, optionally one file per layer (same frame).
- Image library: categories, tags, favorites (listed first), search, category / favorites
  filter, thumbnail view, and a check that refuses importing a picture that is already in
  the library.

### Routes, measuring and symmetry

- Route tool (W): draw player / enemy routes, patrol loops and racing lines point by point
  (double-click or Enter finishes, clicking the first point closes the loop). Selected
  routes show their points: drag to move, drag a ⊕ to add, double-click to delete.
- Route properties: kind, closed loop, color, line style, direction arrows, description,
  length (lap length for loops), enclosed area and travel time; reverse direction.
- "Route through these objects": a route through the selected objects, ordered by their
  number (checkpoints) or name; racing checkpoints make a closed racing line.
- Measure tool (M): distance, offsets and travel time, plus a top-down line-of-sight check
  against object types marked "blocks line of sight" (built-in walls, cover and locked
  doors are).
- Map settings (status bar): name a unit, how many of it one map unit is, and a travel
  speed; sizes and areas show in that unit. Symmetry axis (left / right, top / bottom or a
  point) with mirrored copies and an outline for objects without a counterpart.
- Routes are included in SVG / PNG export.
- Below 1024 px the toolbar hides the Save and Pan buttons (Ctrl+S / autosave and
  Space-drag / H still work).

### Genres and object types

- Project genres and game modes (FPS, TPS, racing, horror, RPG, action and more, or your
  own). The genre chooses which kits the object library offers; maps work without one.
- Object library (right sidebar, next to the image library) with built-in kits: Common,
  FPS / TPS (spawns per team, bomb sites, capture points, cover, choke points, danger /
  safe zones…), Racing (start / finish line, numbered checkpoints and track points, pit
  area, boost pads…), Horror (killer / survivor spawns, patrol points, traps, hiding spots,
  key items…), RPG / Action (NPC / enemy / boss spawns, quests, treasure, teleports…).
- Pick a type and click (type's size) or drag on the map; Esc stops. Objects of a type are
  drawn as solid boxes, dashed areas or round markers with an icon; numbered types show
  their number.
- Your own object types: name, category, shape, icon, color, default size, description and
  custom fields (text, number, yes / no, choice, color; optional numbering). Types can be
  exported and imported between projects.
- Type and field values in the properties panel; one type for several objects at once.
- Note search; "Event flow" link line type.

### Pixel images

- Image library (right sidebar): import PNG, JPEG, WebP and SVG images (button or drag
  and drop), rename, replace, delete, pixel-art toggle, assign to the selected objects or
  place as a new object (1 image pixel = 1 screen pixel at 100%).
- Pictures on objects: fit (stretch / contain / cover), offset, scale, rotation, opacity,
  clip to the box. Pictures move, resize and rotate with their object.
- View modes: shapes, pixel and combined (toolbar; remembered).
- SVG / PNG export in any view mode; JSON project files embed the images.
- Every change is undoable and saved automatically; image bytes are stored apart from the
  document in the browser.

### Notes and link lines

- Notes on the map for gimmick design: title, body, color, category, fold; move, resize,
  duplicate and delete like objects. Note tool (N).
- Link lines between objects and notes, also across floors: relation, trigger,
  dependency, route and custom types, each with its own default look; label, description,
  color, solid / dashed / dotted line, arrow, reverse. Link tool (L) or "Link to…" in the
  properties panel.
- Clicking an end of a link jumps to that item (switching floor if needed); links follow
  their items and are removed together with them (undo brings both back).
- Notes tab with this floor / all floors and a category filter.
- Show / focus (map faded) / hide notes and link lines; optional in SVG / PNG export.

### Files

- Project file format version 6 (`layers`, `layerId` on objects / notes / routes, image
  `category` / `tags` / `favorite` / `hash`). Older files are migrated automatically.
- Project file format version 5 (`routes`, `units`, `symmetry`, `objectTypes[].blocksSight`).
  Older files are migrated automatically.
- Project file format version 4 (`genres`, `modes`, `objectTypes`, `objects[].typeId`).
  Older files are migrated automatically.
- Project file format version 3 (`notes`, `links`). Older files are migrated
  automatically.
- Project file format version 2 (`assets`, optional `objects[].image`). Version 1 files
  are migrated automatically when opened or imported.

## [0.1.0] — 2026-12-18

First public version.

### Editor

- Dark-themed layout: toolbar, floors / objects / connections on the left, canvas in the
  middle, properties on the right. English and Japanese UI.
- Canvas with grid, snapping (hold Alt for free placement), zoom around the pointer and
  panning (pan tool, middle mouse button, Space + drag).
- Rectangles: draw by dragging or place one cell by clicking.
- Floors: add floors above, basements and a roof; duplicate (with objects), rename and
  delete. All floors share one coordinate system.
- Connections between floors: stairs, elevators (any number of floors), ladders, ramps,
  one-way drops and warps (same floor allowed, optional one-way).
- Editing: select (click, Shift+click, box, Ctrl+A), move, resize, rotate (15° steps
  with snapping), nudge with the arrow keys, delete; properties panel for exact values.
- Undo / redo for every change (Ctrl+Z, Ctrl+Shift+Z / Ctrl+Y).

### Files

- Autosave in the browser (IndexedDB); several projects; the last one reopens on start.
- JSON project files with `schemaVersion`, validated on import (with migrations for
  future versions).
- PNG (1× / 2× / 4×) and SVG export of the current floor or all floors, in one shared
  frame so floor images line up.
