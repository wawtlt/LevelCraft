# LevelCraft

An open-source, engine-agnostic **2D multi-floor game map editor**. Design basements,
ground floors and rooftops of a building as one project, with grid-snapped or free
placement, and export the result for Roblox, Unity, Unreal Engine, Godot or anything else.

> Status: **Phase 5** — canvas (grid, snapping, free placement, zoom/pan, rectangles),
> multi-floor management, inter-floor connections, object editing, undo/redo, autosave in
> the browser, JSON import/export and PNG/SVG export. Release preparation is next.

## Getting started

Requirements: Node.js 20.19+ (LTS recommended).

```bash
npm install
npm run dev
```

Other scripts:

```bash
npm run typecheck   # TypeScript (strict)
npm run test        # unit tests (Vitest)
npm run build       # production build
npm run test:e2e    # end-to-end tests (Playwright); first run: npx playwright install chromium
                    # or reuse an installed browser: PLAYWRIGHT_CHANNEL=msedge npm run test:e2e
npm run check       # typecheck + unit tests + build
```

## Roadmap

| Phase | Scope | Status |
| --- | --- | --- |
| 0 | Dev environment, basic layout (toolbar, sidebars, canvas), i18n (en/ja) | Done |
| 1 | 2D canvas, grid, snap, free placement, zoom/pan | Done |
| 2 | Multi-floor management (add / delete / duplicate) | Done |
| 3 | Inter-floor connections | Done |
| 4 | Select / move / rotate / resize / multi-select, undo/redo | Done |
| 5 | Local save, JSON import/export, PNG/SVG export | Done (review pending) |
| 6 | Test hardening, release preparation | Planned |

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [AGENTS.md](AGENTS.md) for design
rules and contribution guidelines.
