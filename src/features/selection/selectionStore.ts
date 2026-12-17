import { create } from 'zustand';
import { EMPTY_ITEMS, linkIdsOf, noteIdsOf, pruneItems, routeIdsOf, type ItemRefs, type StopRef } from '@/core/model/edit';
import { useProjectStore } from '@/stores/projectStore';

interface SelectionState {
  /** Selected objects and connection stops, always on the active floor. UI only. */
  selection: ItemRefs;
  select: (items: ItemRefs) => void;
  clear: () => void;
  toggleObject: (objectId: string) => void;
  toggleStop: (ref: StopRef) => void;
  toggleNote: (noteId: string) => void;
  toggleLink: (linkId: string) => void;
  toggleRoute: (routeId: string) => void;
}

export const sameStop = (a: StopRef, b: StopRef) => a.connectionId === b.connectionId && a.index === b.index;

export function isObjectSelected(selection: ItemRefs, objectId: string): boolean {
  return selection.objectIds.includes(objectId);
}

export function isStopSelected(selection: ItemRefs, ref: StopRef): boolean {
  return selection.stops.some((s) => sameStop(s, ref));
}

export function isNoteSelected(selection: ItemRefs, noteId: string): boolean {
  return noteIdsOf(selection).includes(noteId);
}

export function isLinkSelected(selection: ItemRefs, linkId: string): boolean {
  return linkIdsOf(selection).includes(linkId);
}

export function isRouteSelected(selection: ItemRefs, routeId: string): boolean {
  return routeIdsOf(selection).includes(routeId);
}

/** Union of two selections without duplicates. */
export function mergeItems(a: ItemRefs, b: ItemRefs): ItemRefs {
  const merged: ItemRefs = {
    objectIds: [...new Set([...a.objectIds, ...b.objectIds])],
    stops: [...a.stops, ...b.stops.filter((s) => !isStopSelected(a, s))],
  };
  const noteIds = [...new Set([...noteIdsOf(a), ...noteIdsOf(b)])];
  const linkIds = [...new Set([...linkIdsOf(a), ...linkIdsOf(b)])];
  const routeIds = [...new Set([...routeIdsOf(a), ...routeIdsOf(b)])];
  return {
    ...merged,
    ...(noteIds.length > 0 || a.noteIds || b.noteIds ? { noteIds } : {}),
    ...(linkIds.length > 0 || a.linkIds || b.linkIds ? { linkIds } : {}),
    ...(routeIds.length > 0 || a.routeIds || b.routeIds ? { routeIds } : {}),
  };
}

const toggle = (ids: readonly string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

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
  toggleNote: (noteId) => set(({ selection }) => ({ selection: { ...selection, noteIds: toggle(noteIdsOf(selection), noteId) } })),
  toggleLink: (linkId) => set(({ selection }) => ({ selection: { ...selection, linkIds: toggle(linkIdsOf(selection), linkId) } })),
  toggleRoute: (routeId) =>
    set(({ selection }) => ({ selection: { ...selection, routeIds: toggle(routeIdsOf(selection), routeId) } })),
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
