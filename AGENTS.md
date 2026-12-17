# AGENTS.md

Guidance for AI coding agents (and humans) working on **LevelCraft**, an open-source,
engine-agnostic 2D multi-floor game map editor (Roblox / Unity / Unreal / Godot, etc.).

## Commands

| Task | Command |
| --- | --- |
| Install | `npm install` |
| Dev server | `npm run dev` |
| Type check | `npm run typecheck` |
| Unit tests (Vitest) | `npm run test` |
| Production build | `npm run build` |
| E2E tests (Playwright) | `npm run test:e2e` (first time: `npx playwright install chromium`, or use an installed browser with `PLAYWRIGHT_CHANNEL=msedge` / `chrome`) |
| Everything before handing off | `npm run check` |

Node.js >= 20.19 is required (Vite requirement).

## Tech stack

React, TypeScript (strict), Vite, Tailwind CSS v4, react-konva, Zustand, Zod, Dexie,
i18next, Vitest, Playwright. Do not add other runtime dependencies without a clear need;
justify any new dependency in the PR / report. Zod and Dexie are added in the phase that
first uses them (data model / persistence), not before.

## Directory layout

```
src/
  app/            App shell (layout composition, providers)
  components/
    layout/       TopToolbar, LeftSidebar, RightSidebar, Panel sections
    ui/           Small reusable presentational components (Icon, IconButton, ...)
  core/           Engine-agnostic domain: model types, Zod schemas, geometry, commands.
                  Pure TypeScript. MUST NOT import React, Konva, Zustand, Dexie or the DOM.
  features/
    canvas/       Konva stage, viewport, grid rendering, pointer interaction
    floors/       Floor (level) management UI + state
    objects/      Object placement and naming
    selection/    Selection state, hit testing, properties panel
    connections/  Inter-floor connections (stairs, elevators, ladders, ...)
    history/      Undo / redo
    persistence/  Local save (Dexie), JSON import / export
    export/       PNG / SVG export
  hooks/          Generic React hooks
  i18n/           i18next setup and locale messages (en, ja)
  lib/            Small UI-side helpers (formatting, colors)
  stores/         App-wide state (Zustand): projectStore (document), uiStore (UI only)
  styles/         Global CSS (Tailwind) and theme tokens shared with Konva
tests/e2e/        Playwright specs
docs/             Architecture and design notes
```

Empty feature folders contain a `.gitkeep` until their phase starts.

## Architecture rules

- **UI and business logic are separate.** Anything that can be expressed as a pure
  function (geometry, snapping, schema validation, migrations, history operations) lives in
  `src/core/` or in a non-React `*.ts` file inside a feature, and has unit tests.
- **Engine-agnostic data.** The project file describes floors, objects and connections in a
  neutral logical coordinate system. No Roblox/Unity/etc. specific fields in the core model;
  engine-specific data, if ever needed, goes into an opaque `metadata` / `properties` bag.
- **Floor ID ≠ floor label.** Every floor has an immutable `id` and a separate display
  `name` (e.g. "B1F") and an `order` (elevation index). Connections and objects reference
  floors **only by id**, so renaming "B1F" to "1F" never breaks anything.
- **One logical coordinate system for all floors.** The same (x, y) means the same place on
  every floor. Floors do not have their own origins/offsets.
- **Snapping is a correction, not a storage format.** Positions are stored as plain numbers
  (fractions allowed). Grid snapping is applied when the user moves/places something with
  snap enabled; free placement keeps the exact fractional value.
- **Validated, versioned files.** The project document is validated with Zod and carries a
  `schemaVersion`. Every breaking change bumps the version and adds a migration + test.
- **No 3D.** Do not implement 3D views or 3D data.
- State: Zustand stores per feature; the project document is the single source of truth for
  persisted data, UI-only state (active tool, panel toggles) is kept separate.

## Conventions

- TypeScript `strict` + `noUncheckedIndexedAccess`. No `any`; prefer `unknown` + narrowing.
- Import from `src` with the `@/` alias.
- Every user-visible string goes through i18next (`src/i18n/locales/en.ts` is the key
  source; `ja.ts` must have the same shape — the type checker and a unit test enforce it).
- Colors: Tailwind theme tokens in `src/styles/index.css`; Konva (canvas) colors in
  `src/styles/theme.ts`. Keep both in sync.
- Tests: `*.test.ts` next to the code for unit tests, `tests/e2e/*.spec.ts` for E2E.
- Accessibility: icon-only buttons need `aria-label` (IconButton does this from `label`).

## Workflow

Development proceeds in phases; implement, test and review one phase at a time:

0. Dev environment + basic UI layout
1. 2D canvas + placement system (grid, snap, free placement, zoom/pan)
2. Multi-floor management (basement / ground / roof; add, delete, duplicate)
3. Inter-floor connections
4. Object editing (select, move, rotate, resize, multi-select) + undo/redo
5. Save + export (local save, JSON import/export, PNG/SVG)
6. Tests + release preparation

Rules:

- Do not implement several phases at once. Finish, verify and report one phase.
- Never delete or overwrite existing files or user changes without being asked.
- Never report a feature as done unless it is implemented and verified. Placeholders and
  disabled buttons must be described as such.
- Before handing off: `npm run check` passes (typecheck + unit tests + build).
- When the spec does not cover a decision, ask, or record it under "Open questions" in
  `docs/ARCHITECTURE.md`.
