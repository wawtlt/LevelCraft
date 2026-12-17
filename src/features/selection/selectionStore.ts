import { create } from 'zustand';
import { EMPTY_ITEMS, pruneItems, type ItemRefs, type StopRef } from '@/core/model/edit';
import { useProjectStore } from '@/stores/projectStore';

interface SelectionState {
  /** Selected objects and connection stops, always on the active floor. UI only. */
  selection: ItemRefs;
  select: (items: ItemRefs) => void;
  clear: () => void;
  toggleObject: (objectId: string) => void;
  toggleStop: (ref: StopRef) => void;
}

export const sameStop = (a: StopRef, b: StopRef) => a.connectionId === b.connectionId && a.index === b.index;

export function isObjectSelected(selection: ItemRefs, objectId: string): boolean {
  return selection.objectIds.includes(objectId);
}

export function isStopSelected(selection: ItemRefs, ref: StopRef): boolean {
  return selection.stops.some((s) => sameStop(s, ref));
}

/** Union of two selections without duplicates. */
export function mergeItems(a: ItemRefs, b: ItemRefs): ItemRefs {
  return {
    objectIds: [...new Set([...a.objectIds, ...b.objectIds])],
    stops: [...a.stops, ...b.stops.filter((s) => !isStopSelected(a, s))],
  };
}

export const useSelectionStore = create<SelectionState>()((set) => ({
  selection: EMPTY_ITEMS,
  select: (selection) => set({ selection }),
  clear: () => set({ selection: EMPTY_ITEMS }),
  toggleObject: (objectId) =>
    set(({ selection }) => ({
      selection: isObjectSelected(selection, objectId)
        ? { ...selection, objectIds: selection.objectIds.filter((id) => id !== objectId) }
        : { ...selection, objectIds: [...selection.objectIds, objectId] },
    })),
  toggleStop: (ref) =>
    set(({ selection }) => ({
      selection: isStopSelected(selection, ref)
        ? { ...selection, stops: selection.stops.filter((s) => !sameStop(s, ref)) }
        : { ...selection, stops: [...selection.stops, ref] },
    })),
}));

// Keep the selection valid: clear it when the floor changes, drop deleted items (undo, delete).
useProjectStore.subscribe((state, previous) => {
  const { selection, select, clear } = useSelectionStore.getState();
  if (state.activeFloorId !== previous.activeFloorId) {
    clear();
  } else if (state.project !== previous.project) {
    const pruned = pruneItems(state.project, selection, state.activeFloorId);
    if (pruned !== selection) select(pruned);
  }
});
