import { create } from 'zustand';

export type ToolId = 'select' | 'pan' | 'rect' | 'connect';

/**
 * How objects are drawn. Only the look changes: positions and sizes are the same in every mode.
 * shapes: outlines and fills (structure, dimensions); pixel: assigned top-down pictures (objects
 * without a picture keep their shape); combined: pictures with the outlines on top.
 */
export const VIEW_MODES = ['shapes', 'pixel', 'combined'] as const;
export type ViewMode = (typeof VIEW_MODES)[number];

const VIEW_MODE_KEY = 'levelcraft.viewMode';

function storedViewMode(): ViewMode {
  // Outside a browser (unit tests) there is nothing remembered.
  if (typeof window === 'undefined') return 'combined';
  try {
    const value = localStorage.getItem(VIEW_MODE_KEY);
    return (VIEW_MODES as readonly string[]).includes(value ?? '') ? (value as ViewMode) : 'combined';
  } catch {
    return 'combined';
  }
}

interface UiState {
  activeTool: ToolId;
  showGrid: boolean;
  snapToGrid: boolean;
  /** Space is held: the canvas pans regardless of the active tool. */
  spacePan: boolean;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  setActiveTool: (tool: ToolId) => void;
  toggleGrid: () => void;
  toggleSnap: () => void;
  setSpacePan: (active: boolean) => void;
}

/** UI-only state. Never persisted into the project document. */
export const useUiStore = create<UiState>()((set) => ({
  activeTool: 'select',
  showGrid: true,
  snapToGrid: true,
  spacePan: false,
  viewMode: storedViewMode(),
  setViewMode: (viewMode) => {
    try {
      localStorage.setItem(VIEW_MODE_KEY, viewMode);
    } catch {
      // Storage disabled: the mode just isn't remembered.
    }
    set({ viewMode });
  },
  setActiveTool: (activeTool) => set({ activeTool }),
  toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
  toggleSnap: () => set((s) => ({ snapToGrid: !s.snapToGrid })),
  setSpacePan: (spacePan) => set({ spacePan }),
}));
