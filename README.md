# LevelCraft

An open-source, engine-agnostic **2D multi-floor game map editor**. Design basements,
ground floors and rooftops of a building as one project, connect them with stairs,
elevators, ladders, ramps, drops and warps, and export the result for Roblox, Unity,
Unreal Engine, Godot or anything else.

> Version **0.1.0** — first public version. See [CHANGELOG.md](CHANGELOG.md).

**Try it in your browser: <https://wawtlt.github.io/LevelCraft/>** — no installation;
your projects stay in your own browser.

## Features

- **Canvas**: grid, snapping (hold <kbd>Alt</kbd> for free placement), zoom around the
  pointer, panning. Fractional coordinates are kept exactly.
- **Floors**: floors above, basements and a roof; add, duplicate (with objects), rename,
  delete. Every floor shares one coordinate system, so (x, y) is the same spot on each.
- **Connections** between floors: stairs, ladders, ramps (two-way), elevators (any number
  of floors), drops (one-way, downwards) and warps (same floor allowed, optional one-way).
- **Editing**: select, multi-select, box select, move, resize, rotate, nudge, delete, a
  properties panel for exact values, and undo / redo for everything.
- **Saving**: projects are saved automatically in your browser; several projects can be
  kept side by side.
- **Pixel images**: import top-down PNG / JPEG / WebP / SVG pictures into an image
  library, assign them to objects (fit, offset, scale, rotation, opacity), and switch
  between shapes, pixel and combined view.
- **Notes and link lines**: design notes on the map and typed lines between objects and
  notes (also across floors).
- **Genres and object types**: pick the game genre(s); an object library with built-in kits
  (common, FPS / TPS, racing, horror, RPG / action) and your own object types with icons
  and custom fields.
- **Routes and measuring**: player / enemy / patrol routes and racing lines with length,
  lap and travel time; a measure tool with a simple top-down line-of-sight check; your own
  units (e.g. 1 map unit = 2 m); a symmetry axis with mirrored copies and a check for
  objects without a counterpart.
- **Layers and image library**: project layers (shown / hidden, locked, ordered,
  duplicated) shared by all floors, draw order (bring to front / send to back), per-layer
  export; image categories, tags, favorites, search, thumbnails and a duplicate check.
- **Files**: JSON project files (validated, versioned, images embedded) and PNG / SVG
  images per floor.
- **Languages**: English and Japanese.

Everything runs in the browser. Nothing is uploaded anywhere.

## Quick start

Requirements: [Node.js](https://nodejs.org/) 20.19 or newer.

```bash
npm install
npm run dev        # then open http://localhost:5173
```

To build a static site you can host anywhere: `npm run build` (output in `dist/`; asset
paths are relative, so any sub-path works). Every push to `master` deploys the build to
GitHub Pages (`.github/workflows/pages.yml`).

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| <kbd>V</kbd> / <kbd>H</kbd> / <kbd>R</kbd> / <kbd>C</kbd> | Select / Pan / Rectangle / Connection tool |
| <kbd>N</kbd> / <kbd>L</kbd> / <kbd>W</kbd> / <kbd>M</kbd> | Note / Link line / Route / Measure tool |
| Route tool: double-click or <kbd>Enter</kbd> | Finish the route (<kbd>Backspace</kbd>: remove the last point) |
| <kbd>Ctrl</kbd>+<kbd>]</kbd> / <kbd>Ctrl</kbd>+<kbd>[</kbd> (<kbd>Shift</kbd>: to the front / back) | Bring forward / send backward |
| <kbd>Space</kbd> + drag, middle-button drag | Pan |
| Mouse wheel | Zoom |
| <kbd>Alt</kbd> while dragging | No snapping |
| <kbd>Shift</kbd> + click / drag on empty space | Add to the selection / box select |
| Arrow keys (<kbd>Shift</kbd>: ×5) | Nudge the selection by one grid cell |
| <kbd>Delete</kbd> / <kbd>Backspace</kbd> | Delete the selection |
| <kbd>Ctrl</kbd>+<kbd>A</kbd> | Select everything on the floor |
| <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> (<kbd>Ctrl</kbd>+<kbd>Y</kbd>) | Undo / redo |
| <kbd>Ctrl</kbd>+<kbd>S</kbd> | Save now |
| <kbd>Esc</kbd> | Cancel the current drag / connection, clear the selection |

## Files and export

- **Project file (JSON)** — *Export → Project file*. Contains everything: floors (stable
  `id`, display `name`, `level`), objects (center `x`/`y`, `width`, `height`, `rotation`
  in degrees, `fill`, free-form `properties`) and connections (`kind`, `oneWay`, `stops`
  referencing floors by id), the image library (`assets`, with the pictures embedded as
  data URLs under `images`). Coordinates are abstract map units. Files carry a
  `schemaVersion`; older files are migrated on import, invalid ones are rejected with a
  reason. Import with *Open → Import JSON file*.
- **SVG** — one file per floor, in map coordinates (an object at (3, 2) is at (3, 2) in the
  SVG). Objects and connection markers carry `data-*` attributes (id, name, position,
  size, rotation, kind), so engine-side scripts can read the plan.
- **PNG** — the same picture as the SVG at 32 px per map unit × 1 / 2 / 4.
- SVG and PNG can be exported in shapes, pixel or combined look.

All floors are exported with the same frame, so floor images overlay exactly.

Browser storage is per browser and per site: export JSON to back up or move a project.

## Development

```bash
npm run typecheck   # TypeScript (strict)
npm run test        # unit tests (Vitest)
npm run build       # production build
npm run test:e2e    # end-to-end tests (Playwright); first run: npx playwright install chromium
                    # or reuse an installed browser: PLAYWRIGHT_CHANNEL=msedge npm run test:e2e
npm run check       # typecheck + unit tests + build
```

Stack: React, TypeScript, Vite, Tailwind CSS, react-konva, Zustand, Zod, Dexie, i18next,
Vitest, Playwright.

Read [CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md) (rules for humans and AI
agents) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before changing things.

## Roadmap

| Phase | Scope | Status |
| --- | --- | --- |
| 0 | Dev environment, basic layout (toolbar, sidebars, canvas), i18n (en/ja) | Done |
| 1 | 2D canvas, grid, snap, free placement, zoom/pan | Done |
| 2 | Multi-floor management (add / delete / duplicate) | Done |
| 3 | Inter-floor connections | Done |
| 4 | Select / move / rotate / resize / multi-select, undo/redo | Done |
| 5 | Local save, JSON import/export, PNG/SVG export | Done |
| 6 | Test hardening, release preparation | Done |
| 7 | Pixel images: image library, pictures on objects, shapes / pixel / combined view | Done (unreleased) |
| 8 | Notes, link lines and gimmick design | Done (unreleased) |
| 9 | Genres, object library (FPS / TPS, racing, horror, RPG kits), custom object types | Done (unreleased) |
| 10 | Routes and measurement: paths, racing line, distances, units, sight lines, symmetry | Done (unreleased) |
| 11 | Layers, draw order, image library tags / search | Done (unreleased) |
| 12 | Phone and tablet layouts, touch gestures | Planned |
| 13 | Map templates (built-in and your own) | Planned |
| 14 | Backups, restore, map comparison | Planned |
| 15 | More UI languages (zh-CN, zh-TW, ko, es, fr, de, pt, ru), PWA / offline | Planned |
| 16 | Co-editing on the local network (host + share key) | Planned |

Ideas after 0.1.0: copy / paste, more object shapes, moving objects between floors,
showing the floor below as a faint overlay, engine-specific exporters built on the JSON
format.

## License

[MIT](LICENSE)
