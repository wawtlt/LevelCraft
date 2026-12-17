import { create } from 'zustand';

export type ToolId = 'select' | 'pan' | 'rect';

interface UiState {
  activeTool: ToolId;
  showGrid: boolean;
  snapToGrid: boolean;
  setActiveTool: (tool: ToolId) => void;
  toggleGrid: () => void;
  toggleSnap: () => void;
}

/** UI-only state. Never persisted into the project document. */
export const useUiStore = create<UiState>()((set) => ({
  activeTool: 'select',
  showGrid: true,
  snapToGrid: true,
  setActiveTool: (activeTool) => set({ activeTool }),
  toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
  toggleSnap: () => set((s) => ({ snapToGrid: !s.snapToGrid })),
}));
