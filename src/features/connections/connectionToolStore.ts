import i18n from 'i18next';
import { create } from 'zustand';
import type { Point } from '@/core/geometry/types';
import { allowedNextFloors, CONNECTION_RULES, resolveOneWay, type ConnectionKind } from '@/core/model/connectionRules';
import { createId } from '@/core/model/project';
import type { ConnectionStop } from '@/core/model/schema';
import { nextObjectName } from '@/features/objects/naming';
import { useSelectionStore } from '@/features/selection/selectionStore';
import { useProjectStore } from '@/stores/projectStore';
import { useUiStore } from '@/stores/uiStore';

/**
 * A connection being built with the connection tool:
 *   1. click the first stop on the active floor
 *   2. choose the next floor (the view switches to it)
 *   3. click the stop on that floor → the connection is created
 *   (elevators: repeat 2–3 for more floors, then "Done")
 */
export interface ConnectionDraft {
  kind: ConnectionKind;
  stops: ConnectionStop[];
  /** Set once the connection exists in the project (after the second stop). */
  connectionId: string | null;
  /** Floor chosen for the next stop, or null while waiting for the user to choose. */
  targetFloorId: string | null;
  /** Floor to return to when the operation ends. */
  originFloorId: string;
}

interface ConnectionToolState {
  kind: ConnectionKind;
  /** User choice for kinds whose direction is 'either' (warp). */
  oneWay: boolean;
  draft: ConnectionDraft | null;

  setKind: (kind: ConnectionKind) => void;
  setOneWay: (oneWay: boolean) => void;
  /** Canvas click with the connection tool (point already snapped as needed). */
  placeStop: (point: Point) => void;
  chooseFloor: (floorId: string) => void;
  /** Ends the operation. A connection that already exists is kept. */
  finish: () => void;
  /** Starts adding stops to an existing elevator. */
  extendConnection: (connectionId: string) => void;
}

/** Selects the stop of `connectionId` on the active floor (after creating / extending it). */
function selectStopOnActiveFloor(connectionId: string) {
  const { project, activeFloorId } = useProjectStore.getState();
  const index = project.connections.find((c) => c.id === connectionId)?.stops.findIndex((s) => s.floorId === activeFloorId);
  if (index !== undefined && index >= 0) useSelectionStore.getState().select({ objectIds: [], stops: [{ connectionId, index }] });
}

function nextFloors(draft: ConnectionDraft) {
  return allowedNextFloors(useProjectStore.getState().project.floors, draft.kind, draft.stops);
}

export const useConnectionToolStore = create<ConnectionToolState>()((set, get) => ({
  kind: 'stairs',
  oneWay: false,
  draft: null,

  setKind: (kind) => {
    if (get().draft) get().finish();
    set({ kind });
  },
  setOneWay: (oneWay) => set({ oneWay }),

  placeStop: (point) => {
    const projectStore = useProjectStore.getState();
    const floorId = projectStore.activeFloorId;
    const stop: ConnectionStop = { floorId, x: point.x, y: point.y };
    const { draft, kind, oneWay } = get();

    if (!draft) {
      set({ draft: { kind, stops: [stop], connectionId: null, targetFloorId: null, originFloorId: floorId } });
      return;
    }
    // The stop goes on the active floor, which must be one the connection may continue to.
    if (!nextFloors(draft).some((f) => f.id === floorId)) return;

    const stops = [...draft.stops, stop];
    let connectionId = draft.connectionId;
    if (connectionId) {
      projectStore.addConnectionStop(connectionId, stop);
    } else {
      connectionId = createId();
      const names = projectStore.project.connections.map((c) => c.name);
      projectStore.addConnection({
        id: connectionId,
        kind: draft.kind,
        name: nextObjectName(i18n.t(`connectionKinds.${draft.kind}`), names),
        oneWay: resolveOneWay(draft.kind, oneWay),
        stops,
        properties: {},
      });
    }

    const next: ConnectionDraft = { ...draft, stops, connectionId, targetFloorId: null };
    if (CONNECTION_RULES[draft.kind].multiStop && nextFloors(next).length > 0) {
      set({ draft: next });
    } else {
      set({ draft: null });
      projectStore.setActiveFloor(draft.originFloorId);
      selectStopOnActiveFloor(connectionId);
    }
  },

  chooseFloor: (floorId) => {
    const { draft } = get();
    if (!draft || !nextFloors(draft).some((f) => f.id === floorId)) return;
    set({ draft: { ...draft, targetFloorId: floorId } });
    useProjectStore.getState().setActiveFloor(floorId);
  },

  finish: () => {
    const { draft } = get();
    if (!draft) return;
    set({ draft: null });
    useProjectStore.getState().setActiveFloor(draft.originFloorId);
    if (draft.connectionId) selectStopOnActiveFloor(draft.connectionId);
  },

  extendConnection: (connectionId) => {
    const projectStore = useProjectStore.getState();
    const connection = projectStore.project.connections.find((c) => c.id === connectionId);
    if (!connection || !CONNECTION_RULES[connection.kind].multiStop) return;
    get().finish();
    useUiStore.getState().setActiveTool('connect');
    const draft: ConnectionDraft = {
      kind: connection.kind,
      stops: connection.stops,
      connectionId,
      targetFloorId: null,
      originFloorId: projectStore.activeFloorId,
    };
    if (nextFloors(draft).length === 0) return;
    set({ kind: connection.kind, draft });
  },
}));

// Leaving the connection tool ends the operation in progress.
useUiStore.subscribe((state, previous) => {
  if (previous.activeTool === 'connect' && state.activeTool !== 'connect') useConnectionToolStore.getState().finish();
});

// A floor or connection removed mid-operation (delete, undo) invalidates the draft.
useProjectStore.subscribe((state) => {
  const { draft } = useConnectionToolStore.getState();
  if (!draft) return;
  const floorsOk = draft.stops.every((s) => state.project.floors.some((f) => f.id === s.floorId));
  const connectionOk = draft.connectionId === null || state.project.connections.some((c) => c.id === draft.connectionId);
  if (!floorsOk || !connectionOk) useConnectionToolStore.setState({ draft: null });
});
