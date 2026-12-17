import { create } from 'zustand';
import type { Point } from '@/core/geometry/types';
import { BASE_SCALE, panBy, zoomAt, type Viewport } from '@/core/geometry/viewport';

/** Every n-th grid line is drawn as a major line. */
export const GRID_MAJOR_EVERY = 5;
/** Zoom buttons multiply / divide the scale by this. */
export const ZOOM_STEP = 1.25;

export const DEFAULT_VIEWPORT: Viewport = { offsetX: 48, offsetY: 48, scale: BASE_SCALE };

interface ViewportState {
  viewport: Viewport;
  /** Canvas element size in CSS pixels; used as the anchor for button zoom. */
  canvasSize: { width: number; height: number };
  /** Pointer position in world coordinates (unsnapped), or null when outside the canvas. */
  pointerWorld: Point | null;

  setCanvasSize: (width: number, height: number) => void;
  setPointerWorld: (point: Point | null) => void;
  panBy: (dx: number, dy: number) => void;
  zoomAt: (anchor: Point, nextScale: number) => void;
  zoomStep: (direction: 1 | -1) => void;
  resetView: () => void;
  /** Pans (keeping the zoom) so that a world point is in the middle of the canvas. */
  centerOn: (world: Point) => void;
}

/** UI-only view state. Not part of the project document. */
export const useViewportStore = create<ViewportState>()((set, get) => ({
  viewport: DEFAULT_VIEWPORT,
  canvasSize: { width: 0, height: 0 },
  pointerWorld: null,

  setCanvasSize: (width, height) => set({ canvasSize: { width, height } }),
  setPointerWorld: (pointerWorld) => set({ pointerWorld }),
  panBy: (dx, dy) => set((s) => ({ viewport: panBy(s.viewport, dx, dy) })),
  zoomAt: (anchor, nextScale) => set((s) => ({ viewport: zoomAt(s.viewport, anchor, nextScale) })),
  zoomStep: (direction) => {
    const { viewport, canvasSize } = get();
    const anchor = { x: canvasSize.width / 2, y: canvasSize.height / 2 };
    const factor = direction > 0 ? ZOOM_STEP : 1 / ZOOM_STEP;
    set({ viewport: zoomAt(viewport, anchor, viewport.scale * factor) });
  },
  resetView: () => set({ viewport: DEFAULT_VIEWPORT }),
  centerOn: (world) =>
    set(({ viewport, canvasSize }) => ({
      viewport: {
        ...viewport,
        offsetX: canvasSize.width / 2 - world.x * viewport.scale,
        offsetY: canvasSize.height / 2 - world.y * viewport.scale,
      },
    })),
}));
