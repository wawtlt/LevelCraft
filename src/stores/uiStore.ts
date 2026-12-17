import { create } from 'zustand';

export type ToolId = 'select' | 'pan' | 'rect' | 'connect';

interface UiState {
  activeTool: ToolId;
  showGrid: boolean;
  snapToGrid: boolean;
  /** Space is held: the canvas pans regardless of the active tool. */
  spacePan: boolean;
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
  setActiveTool: (activeTool) => set({ activeTool }),
  toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
  toggleSnap: () => set((s) => ({ snapToGrid: !s.snapToGrid })),
  setSpacePan: (spacePan) => set({ spacePan }),
}));
