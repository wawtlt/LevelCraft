import { useEffect } from 'react';
import { useUiStore, type ToolId } from '@/stores/uiStore';

const TOOL_KEYS: Record<string, ToolId> = { v: 'select', h: 'pan', r: 'rect', c: 'connect' };

/** Keys typed into fields or inside a modal dialog are not editor shortcuts. */
function isTextInput(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
      target.closest('dialog[open]') !== null)
  );
}

/** Global editor shortcuts: V / H / R / C switch tools, holding Space pans the canvas. */
export function useEditorShortcuts(): void {
  useEffect(() => {
    const { setActiveTool, setSpacePan } = useUiStore.getState();

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextInput(e.target) || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (e.code === 'Space') {
        e.preventDefault(); // no page scroll, no activating the focused button
        if (!e.repeat) setSpacePan(true);
        return;
      }
      if (e.repeat) return;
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
