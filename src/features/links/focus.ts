import { linkEndInfo } from '@/core/model/notes';
import type { LinkEnd } from '@/core/model/schema';
import { useViewportStore } from '@/features/canvas/viewportStore';
import { useSelectionStore } from '@/features/selection/selectionStore';
import { useProjectStore } from '@/stores/projectStore';
import { useUiStore } from '@/stores/uiStore';

/**
 * Brings an object or note into view: switches to its floor, selects it and pans the canvas
 * so it is in the middle (zoom unchanged). Hidden notes are shown again.
 */
export function focusItem(end: LinkEnd): boolean {
  const projectStore = useProjectStore.getState();
  const info = linkEndInfo(projectStore.project, end);
  if (!info) return false;
  if (end.kind === 'note' && useUiStore.getState().annotations === 'hide') useUiStore.getState().setAnnotations('show');
  // Changing the floor clears the selection, so select afterwards.
  projectStore.setActiveFloor(info.floorId);
  useSelectionStore
    .getState()
    .select(end.kind === 'object' ? { objectIds: [end.id], stops: [] } : { objectIds: [], stops: [], noteIds: [end.id] });
  useViewportStore.getState().centerOn({ x: info.rect.x, y: info.rect.y });
  return true;
}

/** Selects a link line and shows it (on the floor of its first end that exists). */
export function focusLink(linkId: string): boolean {
  const projectStore = useProjectStore.getState();
  const link = projectStore.project.links.find((l) => l.id === linkId);
  if (!link) return false;
  const from = linkEndInfo(projectStore.project, link.from);
  const to = linkEndInfo(projectStore.project, link.to);
  if (!from || !to) return false;
  if (useUiStore.getState().annotations === 'hide') useUiStore.getState().setAnnotations('show');
  const floorId = from.floorId === projectStore.activeFloorId || to.floorId === projectStore.activeFloorId ? projectStore.activeFloorId : from.floorId;
  projectStore.setActiveFloor(floorId);
  useSelectionStore.getState().select({ objectIds: [], stops: [], linkIds: [linkId] });
  const here = from.floorId === floorId && to.floorId === floorId ? [from, to] : [from.floorId === floorId ? from : to];
  const x = here.reduce((sum, i) => sum + i.rect.x, 0) / here.length;
  const y = here.reduce((sum, i) => sum + i.rect.y, 0) / here.length;
  useViewportStore.getState().centerOn({ x, y });
  return true;
}
