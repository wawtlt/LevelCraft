# Changelog

All notable changes to LevelCraft are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/). While the version is 0.x, the project file
format may still change; every change comes with an automatic migration.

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
