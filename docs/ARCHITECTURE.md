# Architecture

## Layers

```
┌──────────────────────────────────────────────────────────┐
│ app/ + components/      React UI (layout, panels, toolbar) │
├──────────────────────────────────────────────────────────┤
│ features/*              Feature UI + Zustand stores        │
│                         (canvas, floors, objects, ...)     │
├──────────────────────────────────────────────────────────┤
│ core/                   Pure TS domain: model, Zod schema, │
│                         geometry, snapping, migrations     │
└──────────────────────────────────────────────────────────┘
```

Dependencies only point downwards. `core/` never imports React, Konva, Zustand, Dexie or
the DOM, so it can be reused by CLI tools or engine-specific exporters later.

## Coordinate system

- One **logical coordinate system** shared by every floor. `x` grows to the right, `y`
  grows downwards (screen convention). Units are abstract "map units"; exporters map them
  to engine units (studs, meters, ...).
- The canvas **viewport** (`features/canvas/viewportStore.ts`) converts logical
  coordinates to screen pixels: `screen = offset + logical * scale`.
- Positions are stored unrounded. Grid snapping (Phase 1) rounds only at the moment of
  placement/movement when snap is on.

## Project document (planned, Phase 1–3)

Sketch — final shape is decided in the phase that introduces it, validated with Zod:

```ts
{
  schemaVersion: 1,
  id: string,
  name: string,
  grid: { size: number },
  floors: Array<{ id: string; name: string; order: number }>,   // name is display only
  objects: Array<{ id: string; floorId: string; x: number; y: number; ... }>,
  connections: Array<{ id: string; from: { floorId, ... }; to: { floorId, ... } }>,
}
```

## Current state (Phase 0)

- Layout: top toolbar, left sidebar (floors / objects), center canvas, right sidebar
  (properties).
- Canvas renders a grid with react-konva (`features/canvas/grid.ts` computes the lines).
  The viewport is fixed — zoom/pan arrive in Phase 1.
- Toolbar tool buttons, grid toggle and snap toggle update UI state. Only the grid toggle
  has a visible effect so far; file / undo / redo buttons are disabled placeholders.
- Language switch (English / 日本語) is persisted in `localStorage`.

## Open questions

- License for the open-source release (MIT / Apache-2.0 / ...).
- Default map unit and default grid size.
- Floor presets: which floors a new project starts with (e.g. B1F / 1F / RF).
