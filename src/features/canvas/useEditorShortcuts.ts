import { useEffect } from 'react';
import { isEmptyItems } from '@/core/model/edit';
import { layerView } from '@/core/model/layers';
import { useConnectionToolStore } from '@/features/connections/connectionToolStore';
import { saveNow } from '@/features/persistence/persistenceStore';
import { allItemsOnFloor } from '@/features/selection/hitTest';
import { useSelectionStore } from '@/features/selection/selectionStore';
import { useProjectStore } from '@/stores/projectStore';
import { useUiStore, type ToolId } from '@/stores/uiStore';

const TOOL_KEYS: Record<string, ToolId> = {
  v: 'select',
  h: 'pan',
  r: 'rect',
  c: 'connect',
  n: 'note',
  l: 'link',
  w: 'route',
  m: 'measure',
};

const ARROWS: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/** Shift+arrow moves this many grid cells (one major grid line). */
export const NUDGE_LARGE = 5;

/** Keys typed into fields or inside a modal dialog are not editor shortcuts. */
function isTextInput(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
      target.closest('dialog[open]') !== null)
  );
}

/** Returns true when the key was handled. */
function handleCommandKey(e: KeyboardEvent): boolean {
  const key = e.key.toLowerCase();
  const projectStore = useProjectStore.getState();
  if (key === 'z' && !e.shiftKey) {
    projectStore.undo();
  } else if ((key === 'z' && e.shiftKey) || key === 'y') {
    projectStore.redo();
  } else if (key === '[' || key === ']' || key === '{' || key === '}') {
    // Draw order: Ctrl+] forward, Ctrl+[ backward, with Shift to the front / back.
    const objectIds = useSelectionStore.getState().selection.objectIds;
    if (objectIds.length === 0) return false;
    const up = key === ']' || key === '}';
    projectStore.reorderObjects(objectIds, e.shiftKey ? (up ? 'front' : 'back') : up ? 'forward' : 'backward');
  } else if (key === 'a' && !e.shiftKey) {
    const annotations = useUiStore.getState().annotations !== 'hide';
    useSelectionStore.getState().select(allItemsOnFloor(layerView(projectStore.project, 'editable'), projectStore.activeFloorId, annotations));
  } else {
    return false;
  }
  return true;
}

/** Returns true when the key was handled. */
function handleSelectionKey(e: KeyboardEvent): boolean {
  const { selection, clear } = useSelectionStore.getState();
  const projectStore = useProjectStore.getState();
  if (e.key === 'Escape') {
    // Placing an object type: Escape stops placing.
    if (useUiStore.getState().placeType) {
      useUiStore.getState().setPlaceType(null);
      return true;
    }
    // In the connection tool Escape belongs to the tool (ends the current connection).
    if (useUiStore.getState().activeTool === 'connect' && useConnectionToolStore.getState().draft) return false;
    if (isEmptyItems(selection)) return false;
    clear();
    return true;
  }
  if (isEmptyItems(selection)) return false;
  if (e.key === 'Delete' || e.key === 'Backspace') {
    projectStore.removeItems(selection);
    return true;
  }
  const arrow = ARROWS[e.key];
  if (arrow) {
    const step = projectStore.project.grid.size * (e.shiftKey ? NUDGE_LARGE : 1);
    projectStore.translateItems(selection, arrow.x * step, arrow.y * step);
    return true;
  }
  return false;
}

/**
 * Global editor shortcuts: V / H / R / C / N / L / W / M switch tools, holding Space pans the canvas,
 * Ctrl+S saves, Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y undo and redo, Ctrl+A selects everything on the floor,
 * Delete removes the selection, arrows nudge it, Escape clears it.
 */
export function useEditorShortcuts(): void {
  useEffect(() => {
    const { setActiveTool, setSpacePan } = useUiStore.getState();

    const onKeyDown = (e: KeyboardEvent) => {
      // Ctrl+S saves from anywhere (also inside fields) instead of the browser's "save page".
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!e.repeat) {
          if (e.target instanceof HTMLInputElement) e.target.blur(); // commit the field being edited
          void saveNow();
        }
        return;
      }
      if (isTextInput(e.target) || e.isComposing) return;
      if (e.ctrlKey || e.metaKey) {
        if (!e.altKey && handleCommandKey(e)) e.preventDefault();
        return;
      }
      if (e.altKey) return;
      if (e.code === 'Space') {
        e.preventDefault(); // no page scroll, no activating the focused button
        if (!e.repeat) setSpacePan(true);
        return;
      }
      if (handleSelectionKey(e)) {
        e.preventDefault();
        return;
      }
      if (e.repeat || e.shiftKey) return;
      const tool = TOOL_KEYS[e.key.toLowerCase()];
      if (tool) setActiveTool(tool);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || isTextInput(e.target)) return;
      e.preventDefault(); // a focused button would otherwise "click" on Space release
      setSpacePan(false);
    };

    const onBlur = () => setSpacePan(false);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);
}
