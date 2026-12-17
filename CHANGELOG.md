# Changelog

All notable changes to LevelCraft are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/). While the version is 0.x, the project file
format may still change; every change comes with an automatic migration.

## [Unreleased]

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
