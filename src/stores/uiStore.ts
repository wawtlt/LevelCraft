import { create } from 'zustand';
import type { RouteKind } from '@/core/model/schema';

export type ToolId = 'select' | 'pan' | 'rect' | 'connect' | 'note' | 'link' | 'route' | 'measure';

/**
 * Object type armed in the object library: the rectangle tool then places objects of it.
 * Kit types are copied into the project on first use.
 */
export type PlaceType = { kind: 'kit'; kitId: string; key: string } | { kind: 'type'; typeId: string };

/**
 * Notes and link lines: show (normal), focus (objects faded so the design notes stand out),
 * hide (map only). UI only, remembered.
 */
export const ANNOTATION_MODES = ['show', 'focus', 'hide'] as const;
export type AnnotationMode = (typeof ANNOTATION_MODES)[number];
const ANNOTATION_KEY = 'levelcraft.annotations';

/**
 * How objects are drawn. Only the look changes: positions and sizes are the same in every mode.
 * shapes: outlines and fills (structure, dimensions); pixel: assigned top-down pictures (objects
 * without a picture keep their shape); combined: pictures with the outlines on top.
 */
export const VIEW_MODES = ['shapes', 'pixel', 'combined'] as const;
export type ViewMode = (typeof VIEW_MODES)[number];

const VIEW_MODE_KEY = 'levelcraft.viewMode';

export const LIBRARY_TABS = ['objects', 'images'] as const;
export type LibraryTab = (typeof LIBRARY_TABS)[number];
const LIBRARY_TAB_KEY = 'levelcraft.libraryTab';

function stored<T extends string>(key: string, values: readonly T[], fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const value = localStorage.getItem(key);
    return (values as readonly string[]).includes(value ?? '') ? (value as T) : fallback;
  } catch {
    return fallback;
  }
}

function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage disabled: the choice just isn't remembered.
  }
}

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
  annotations: AnnotationMode;
  setAnnotations: (mode: AnnotationMode) => void;
  setActiveTool: (tool: ToolId) => void;
  placeType: PlaceType | null;
  /** Lower right sidebar: object library or image library. */
  libraryTab: LibraryTab;
  setLibraryTab: (tab: LibraryTab) => void;
  /** Object type open in the type editor, or null. */
  editingTypeId: string | null;
  setEditingTypeId: (typeId: string | null) => void;
  /** Arms a type (rectangle tool) or disarms it (back to the select tool). */
  setPlaceType: (type: PlaceType | null) => void;
  /** Kind of the next route drawn with the route tool. */
  routeKind: RouteKind;
  setRouteKind: (kind: RouteKind) => void;
  /** Outline objects that have no mirrored counterpart (symmetry check). */
  symmetryCheck: boolean;
  setSymmetryCheck: (on: boolean) => void;
  /** Map settings dialog (units, symmetry) is open. */
  mapSettingsOpen: boolean;
  setMapSettingsOpen: (open: boolean) => void;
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
  annotations: stored(ANNOTATION_KEY, ANNOTATION_MODES, 'show'),
  setAnnotations: (annotations) => {
    remember(ANNOTATION_KEY, annotations);
    set({ annotations });
  },
  // Picking any tool ends placing a type.
  setActiveTool: (activeTool) => set({ activeTool, placeType: null }),
  placeType: null,
  libraryTab: stored(LIBRARY_TAB_KEY, LIBRARY_TABS, 'objects'),
  setLibraryTab: (libraryTab) => {
    remember(LIBRARY_TAB_KEY, libraryTab);
    set({ libraryTab });
  },
  editingTypeId: null,
  setEditingTypeId: (editingTypeId) => set({ editingTypeId }),
  setPlaceType: (placeType) => set(placeType ? { placeType, activeTool: 'rect' } : { placeType: null, activeTool: 'select' }),
  routeKind: 'player',
  setRouteKind: (routeKind) => set({ routeKind }),
  symmetryCheck: false,
  setSymmetryCheck: (symmetryCheck) => set({ symmetryCheck }),
  mapSettingsOpen: false,
  setMapSettingsOpen: (mapSettingsOpen) => set({ mapSettingsOpen }),
  toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
  toggleSnap: () => set((s) => ({ snapToGrid: !s.snapToGrid })),
  setSpacePan: (spacePan) => set({ spacePan }),
}));
