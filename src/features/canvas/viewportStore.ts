import { create } from 'zustand';

/**
 * Maps logical map coordinates to screen pixels:
 *   screen = offset + logical * scale
 * Phase 0: fixed. Zoom / pan are added in Phase 1.
 */
export interface Viewport {
  offsetX: number;
  offsetY: number;
  scale: number;
}

/** Provisional: logical units per grid cell. Final default is an open question (docs/ARCHITECTURE.md). */
export const DEFAULT_GRID_SIZE = 32;
export const GRID_MAJOR_EVERY = 4;

interface ViewportState {
  viewport: Viewport;
  gridSize: number;
}

export const useViewportStore = create<ViewportState>()(() => ({
  viewport: { offsetX: 48, offsetY: 48, scale: 1 },
  gridSize: DEFAULT_GRID_SIZE,
}));
