import { beforeEach, describe, expect, it } from 'vitest';
import { useProjectStore } from '@/stores/projectStore';
import { mergeItems, useSelectionStore } from './selectionStore';

const project = () => useProjectStore.getState();
const selection = () => useSelectionStore.getState();
const rect = { x: 1, y: 1, width: 2, height: 2 };

beforeEach(() => {
  project().newProject();
  selection().clear();
});

describe('selection helpers', () => {
  it('merges selections without duplicates', () => {
    const a = { objectIds: ['o1'], stops: [{ connectionId: 'c', index: 0 }] };
    const b = { objectIds: ['o1', 'o2'], stops: [{ connectionId: 'c', index: 0 }, { connectionId: 'c', index: 1 }] };
    expect(mergeItems(a, b)).toEqual({
      objectIds: ['o1', 'o2'],
      stops: [
        { connectionId: 'c', index: 0 },
        { connectionId: 'c', index: 1 },
      ],
    });
  });

  it('toggles objects and stops', () => {
    selection().toggleObject('o1');
    selection().toggleStop({ connectionId: 'c', index: 1 });
    expect(selection().selection).toEqual({ objectIds: ['o1'], stops: [{ connectionId: 'c', index: 1 }] });
    selection().toggleObject('o1');
    selection().toggleStop({ connectionId: 'c', index: 1 });
    expect(selection().selection).toEqual({ objectIds: [], stops: [] });
  });
});

describe('selection follows the document', () => {
  it('drops deleted items and restores nothing on undo', () => {
    const a = project().addRect(rect, 'A');
    const b = project().addRect(rect, 'B');
    selection().select({ objectIds: [a.id, b.id], stops: [] });
    project().removeItems({ objectIds: [a.id], stops: [] });
    expect(selection().selection.objectIds).toEqual([b.id]);
    project().undo(); // A is back, but stays unselected
    expect(selection().selection.objectIds).toEqual([b.id]);
    project().undo(); // undoes adding B: B disappears from the selection too
    expect(selection().selection.objectIds).toEqual([]);
  });

  it('is cleared when the active floor changes', () => {
    const a = project().addRect(rect, 'A');
    selection().select({ objectIds: [a.id], stops: [] });
    project().addFloor('above');
    expect(selection().selection.objectIds).toEqual([]);
  });
});
