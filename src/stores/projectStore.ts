import { create } from 'zustand';
import type { CenterRect } from '@/core/geometry/types';
import {
  addAsset,
  assignImage,
  defaultObjectImage,
  removeAsset,
  replaceAssetImage,
  setObjectImage,
  updateAsset,
  type AssetPatch,
} from '@/core/model/assets';
import { addConnection, addConnectionStop, removeConnection } from '@/core/model/connections';
import {
  removeItems,
  setStopPosition,
  translateItems,
  updateConnection,
  updateObject,
  type ConnectionPatch,
  type ItemRefs,
  type ObjectPatch,
  type StopRef,
} from '@/core/model/edit';
import {
  addFloor,
  duplicateFloor,
  neighborFloorId,
  removeFloor,
  renameFloor,
  type FloorPosition,
} from '@/core/model/floors';
import {
  addLink,
  addNote,
  changeLinkType,
  duplicateNote,
  reverseLink,
  updateLink,
  updateNote,
  type LinkPatch,
  type NotePatch,
} from '@/core/model/notes';
import { ensureKitType, type KitTypeText } from '@/core/kits/kitTypes';
import {
  addObjectType,
  findObjectType,
  importObjectTypes,
  initialProperties,
  removeObjectType,
  renameFieldKey,
  setObjectProperty,
  setObjectsType,
  updateObjectType,
  type ObjectTypePatch,
} from '@/core/model/objectTypes';
import { addObject, createId, createProject, DEFAULT_OBJECT_FILL } from '@/core/model/project';
import {
  addRoute,
  changeRouteKind,
  removeRoutePoint,
  reverseRoute,
  routeThroughObjects,
  updateRoute,
  type RoutePatch,
} from '@/core/model/routes';
import { mirrorCopy } from '@/core/model/symmetry';
import { nextObjectName } from '@/features/objects/naming';
import type { PlaceType } from '@/stores/uiStore';
import type {
  Connection,
  ConnectionStop,
  Floor,
  Layer,
  Link,
  LinkType,
  FieldValue,
  MapObject,
  Note,
  ObjectType,
  ObjectImage,
  PixelAsset,
  Project,
  Route,
  RouteKind,
  Symmetry,
  Units,
} from '@/core/model/schema';
import {
  addLayer,
  createLayer,
  duplicateLayer,
  findLayer,
  isEditable,
  moveLayer,
  removeLayer,
  reorderObjects,
  setItemsLayer,
  updateLayer,
  type LayerPatch,
  type OrderMove,
} from '@/core/model/layers';
import { record, redo, undo, type History } from '@/features/history/history';

interface ProjectState {
  /** The project document: the single source of truth for everything that gets saved. */
  project: Project;
  /** Floor currently shown on the canvas (UI state, not saved, not part of history). */
  activeFloorId: string;
  /** Layer that new objects, notes and routes go on (UI state, not saved). */
  activeLayerId: string;
  /** Undo / redo stacks of whole-document snapshots. */
  past: readonly Project[];
  future: readonly Project[];
  /** Document at the start of a live edit (drag), or null. Live updates skip history. */
  liveBase: Project | null;

  undo: () => void;
  redo: () => void;
  /** Starts a live edit: following updateLive calls are recorded as one history step. */
  beginLive: () => void;
  /** Replaces the document with `fn(documentAtStart)` without recording history. */
  updateLive: (fn: (base: Project) => Project) => void;
  endLive: () => void;
  cancelLive: () => void;

  /** Replaces the whole document (open / import / new). Clears undo history. */
  loadProject: (project: Project) => void;
  newProject: () => void;
  renameProject: (name: string) => void;

  setActiveFloor: (floorId: string) => void;
  setActiveLayer: (layerId: string) => void;
  /** Whether new items can be created now (the active layer is shown and unlocked). */
  canCreate: () => boolean;
  addLayer: (name: string) => Layer;
  updateLayer: (layerId: string, patch: LayerPatch) => void;
  moveLayer: (layerId: string, direction: 'up' | 'down') => void;
  duplicateLayer: (layerId: string, name: string) => Layer;
  /** Removes a layer; its items move to `moveTo` or are deleted (null). */
  removeLayer: (layerId: string, moveTo: string | null) => void;
  setItemsLayer: (items: ItemRefs, layerId: string) => void;
  reorderObjects: (objectIds: readonly string[], move: OrderMove) => void;
  /** Adds a floor and makes it active. */
  addFloor: (position: FloorPosition) => Floor;
  /** Duplicates a floor (with its objects) and makes the copy active. */
  duplicateFloor: (floorId: string, copyName: (sourceName: string) => string) => Floor;
  /** Removes a floor and its objects; the neighbor floor becomes active if needed. */
  removeFloor: (floorId: string) => void;
  renameFloor: (floorId: string, name: string) => void;

  /** Places a rectangle on the active floor and returns it. */
  addRect: (rect: CenterRect, name: string) => MapObject;
  updateObject: (objectId: string, patch: ObjectPatch) => void;

  /** Places an object of a type on the active floor (kit types are copied in on first use). */
  placeTypedObject: (rect: CenterRect, ref: PlaceType, kitText: (kitId: string, key: string) => KitTypeText) => MapObject;
  addObjectType: (type: ObjectType) => void;
  updateObjectType: (typeId: string, patch: ObjectTypePatch) => void;
  removeObjectType: (typeId: string) => void;
  /** Renames a field key of a type (throws on an invalid / duplicate key). */
  renameFieldKey: (typeId: string, oldKey: string, newKey: string) => void;
  setObjectsType: (objectIds: readonly string[], typeId: string | null) => void;
  setObjectProperty: (objectId: string, key: string, value: FieldValue) => void;
  importObjectTypes: (types: readonly ObjectType[]) => { added: number; skipped: number };
  setGenres: (genres: readonly string[]) => void;
  setModes: (modes: readonly string[]) => void;

  addConnection: (connection: Connection) => void;
  addConnectionStop: (connectionId: string, stop: ConnectionStop) => void;
  removeConnection: (connectionId: string) => void;
  updateConnection: (connectionId: string, patch: ConnectionPatch) => void;
  setStopPosition: (ref: StopRef, x: number, y: number) => void;

  translateItems: (items: ItemRefs, dx: number, dy: number) => void;
  removeItems: (items: ItemRefs) => void;

  addAsset: (asset: PixelAsset) => void;
  updateAsset: (assetId: string, patch: AssetPatch) => void;
  replaceAssetImage: (assetId: string, image: Pick<PixelAsset, 'blobId' | 'mimeType' | 'width' | 'height'> & { hash?: string }) => void;
  /** Removes an asset; objects that showed it keep everything but the picture. */
  removeAsset: (assetId: string) => void;
  /** Sets, patches or (null) removes an object's picture. */
  setObjectImage: (objectId: string, image: Partial<ObjectImage> | null) => void;
  assignImage: (objectIds: readonly string[], assetId: string) => void;
  /** Places a new object showing the asset on the active floor. */
  addImageObject: (rect: CenterRect, asset: PixelAsset) => MapObject;

  addNote: (note: Note) => void;
  updateNote: (noteId: string, patch: NotePatch) => void;
  /** Copies a note one grid cell down-right and returns the copy. */
  duplicateNote: (noteId: string) => Note;
  addLink: (link: Link) => void;
  updateLink: (linkId: string, patch: LinkPatch) => void;
  changeLinkType: (linkId: string, type: LinkType) => void;
  reverseLink: (linkId: string) => void;

  addRoute: (route: Route) => void;
  updateRoute: (routeId: string, patch: RoutePatch) => void;
  changeRouteKind: (routeId: string, kind: RouteKind) => void;
  removeRoutePoint: (routeId: string, index: number) => void;
  reverseRoute: (routeId: string) => void;
  /** Adds a route through the centers of objects (checkpoints in their number order). */
  addRouteThroughObjects: (objectIds: readonly string[], name: string) => Route;
  setUnits: (patch: Partial<Units>) => void;
  setSymmetry: (patch: Partial<Symmetry>) => void;
  /** Adds mirrored copies of the items (symmetry axis) and returns them. */
  mirrorCopy: (items: ItemRefs) => ItemRefs;
}

type DocumentState = Pick<ProjectState, 'project' | 'activeFloorId' | 'activeLayerId' | 'past' | 'future' | 'liveBase'>;

/** Fresh state for a document: ground floor and top layer active, empty history. */
function documentState(project: Project): DocumentState {
  const ground = project.floors.find((f) => f.level === 0) ?? project.floors[0]!;
  return { project, activeFloorId: ground.id, activeLayerId: project.layers.at(-1)!.id, past: [], future: [], liveBase: null };
}

/** Keeps the active layer valid after undo / redo or a removal. */
function validLayer(project: Project, layerId: string): string {
  return findLayer(project, layerId) ? layerId : project.layers.at(-1)!.id;
}

function initialState(): DocumentState {
  // Project name is left empty (the UI shows a localized "Untitled").
  return documentState(createProject({ name: '' }));
}

/** Keeps the active floor valid after undo / redo removed it. */
function validFloor(project: Project, floorId: string): string {
  return project.floors.some((f) => f.id === floorId)
    ? floorId
    : (project.floors.find((f) => f.level === 0) ?? project.floors[0]!).id;
}

function historyOf(s: ProjectState): History<Project> {
  return { past: s.past, present: s.project, future: s.future };
}

export const useProjectStore = create<ProjectState>()((set, get) => {
  /** Records a new document version (one undo step). */
  const commit = (next: Project, extra: Partial<ProjectState> = {}) =>
    set((s) => {
      if (s.liveBase) return { project: next, ...extra }; // folded into the live edit's single step
      const h = record(historyOf(s), next);
      return { project: h.present, past: h.past, future: h.future, ...extra };
    });

  const travel = (move: typeof undo) =>
    set((s) => {
      if (s.liveBase) return {};
      const h = move(historyOf(s));
      return {
        project: h.present,
        past: h.past,
        future: h.future,
        activeFloorId: validFloor(h.present, s.activeFloorId),
        activeLayerId: validLayer(h.present, s.activeLayerId),
      };
    });
  /** New items go on the active layer. */
  const onActiveLayer = <T extends object>(item: T): T & { layerId: string } => ({ ...item, layerId: validLayer(get().project, get().activeLayerId) });

  return {
    ...initialState(),

    undo: () => travel(undo),
    redo: () => travel(redo),

    beginLive: () => set((s) => (s.liveBase ? {} : { liveBase: s.project })),
    updateLive: (fn) => set((s) => (s.liveBase ? { project: fn(s.liveBase) } : {})),
    endLive: () =>
      set((s) => {
        if (!s.liveBase) return {};
        const h = record({ past: s.past, present: s.liveBase, future: s.future }, s.project);
        return { past: h.past, future: h.future, liveBase: null };
      }),
    cancelLive: () => set((s) => (s.liveBase ? { project: s.liveBase, liveBase: null } : {})),

    loadProject: (project) => set(documentState(project)),
    newProject: () => set(initialState()),
    renameProject: (name) => {
      const trimmed = name.trim();
      if (trimmed !== get().project.name) commit({ ...get().project, name: trimmed });
    },

    setActiveFloor: (floorId) => {
      if (get().project.floors.some((f) => f.id === floorId)) set({ activeFloorId: floorId });
    },
    setActiveLayer: (layerId) => {
      if (findLayer(get().project, layerId)) set({ activeLayerId: layerId });
    },
    canCreate: () => isEditable(get().project, { layerId: validLayer(get().project, get().activeLayerId) }),
    addLayer: (name) => {
      const layer = createLayer(name);
      commit(addLayer(get().project, layer, validLayer(get().project, get().activeLayerId)), { activeLayerId: layer.id });
      return layer;
    },
    updateLayer: (layerId, patch) => commit(updateLayer(get().project, layerId, patch)),
    moveLayer: (layerId, direction) => {
      const next = moveLayer(get().project, layerId, direction);
      if (next !== get().project) commit(next);
    },
    duplicateLayer: (layerId, name) => {
      const result = duplicateLayer(get().project, layerId, name);
      commit(result.project, { activeLayerId: result.layer.id });
      return result.layer;
    },
    removeLayer: (layerId, moveTo) => {
      const next = removeLayer(get().project, layerId, moveTo);
      commit(next, { activeLayerId: validLayer(next, moveTo ?? get().activeLayerId) });
    },
    setItemsLayer: (items, layerId) => {
      const next = setItemsLayer(get().project, items, layerId);
      if (next !== get().project) commit(next);
    },
    reorderObjects: (objectIds, move) => {
      const next = reorderObjects(get().project, objectIds, move);
      if (next !== get().project) commit(next);
    },

    addFloor: (position) => {
      const result = addFloor(get().project, position);
      commit(result.project, { activeFloorId: result.floor.id });
      return result.floor;
    },

    duplicateFloor: (floorId, copyName) => {
      const result = duplicateFloor(get().project, floorId, { copyName });
      commit(result.project, { activeFloorId: result.floor.id });
      return result.floor;
    },

    removeFloor: (floorId) => {
      const { project, activeFloorId } = get();
      const nextActive = floorId === activeFloorId ? neighborFloorId(project.floors, floorId) : activeFloorId;
      const next = removeFloor(project, floorId);
      commit(next, { activeFloorId: nextActive ?? next.floors[0]!.id });
    },

    renameFloor: (floorId, name) => commit(renameFloor(get().project, floorId, name)),

    addRect: (rect, name) => {
      const object: MapObject = onActiveLayer({
        id: createId(),
        floorId: get().activeFloorId,
        kind: 'rect',
        name,
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        rotation: 0,
        fill: DEFAULT_OBJECT_FILL,
        properties: {},
      });
      commit(addObject(get().project, object));
      return object;
    },
    updateObject: (objectId, patch) => commit(updateObject(get().project, objectId, patch)),

    placeTypedObject: (rect, ref, kitText) => {
      let project = get().project;
      let type: ObjectType | undefined;
      if (ref.kind === 'kit') {
        ({ project, type } = ensureKitType(project, ref.kitId, ref.key, kitText(ref.kitId, ref.key)));
      } else {
        type = findObjectType(project, ref.typeId);
        if (!type) throw new Error(`Unknown object type "${ref.typeId}"`);
      }
      const object: MapObject = onActiveLayer({
        id: createId(),
        floorId: get().activeFloorId,
        kind: 'rect',
        name: nextObjectName(type.name, project.objects.map((o) => o.name)),
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        rotation: 0,
        fill: type.color,
        typeId: type.id,
        properties: initialProperties(project, type),
      });
      commit(addObject(project, object));
      return object;
    },
    addObjectType: (type) => commit(addObjectType(get().project, type)),
    updateObjectType: (typeId, patch) => commit(updateObjectType(get().project, typeId, patch)),
    removeObjectType: (typeId) => commit(removeObjectType(get().project, typeId)),
    renameFieldKey: (typeId, oldKey, newKey) => {
      const next = renameFieldKey(get().project, typeId, oldKey, newKey);
      if (next !== get().project) commit(next);
    },
    setObjectsType: (objectIds, typeId) => {
      if (objectIds.length > 0) commit(setObjectsType(get().project, objectIds, typeId));
    },
    setObjectProperty: (objectId, key, value) => commit(setObjectProperty(get().project, objectId, key, value)),
    importObjectTypes: (types) => {
      const result = importObjectTypes(get().project, types);
      if (result.added > 0) commit(result.project);
      return { added: result.added, skipped: result.skipped };
    },
    setGenres: (genres) => commit({ ...get().project, genres: [...new Set(genres.map((g) => g.trim()).filter(Boolean))] }),
    setModes: (modes) => commit({ ...get().project, modes: [...new Set(modes.map((m) => m.trim()).filter(Boolean))] }),

    addConnection: (connection) => commit(addConnection(get().project, connection)),
    addConnectionStop: (connectionId, stop) => commit(addConnectionStop(get().project, connectionId, stop)),
    removeConnection: (connectionId) => commit(removeConnection(get().project, connectionId)),
    updateConnection: (connectionId, patch) => commit(updateConnection(get().project, connectionId, patch)),
    setStopPosition: (ref, x, y) => commit(setStopPosition(get().project, ref, x, y)),

    translateItems: (items, dx, dy) => commit(translateItems(get().project, items, dx, dy)),
    removeItems: (items) => commit(removeItems(get().project, items)),

    addAsset: (asset) => commit(addAsset(get().project, asset)),
    updateAsset: (assetId, patch) => commit(updateAsset(get().project, assetId, patch)),
    replaceAssetImage: (assetId, image) => commit(replaceAssetImage(get().project, assetId, image)),
    removeAsset: (assetId) => commit(removeAsset(get().project, assetId)),
    setObjectImage: (objectId, image) => {
      const next = setObjectImage(get().project, objectId, image);
      if (next !== get().project) commit(next);
    },
    assignImage: (objectIds, assetId) => {
      if (objectIds.length > 0) commit(assignImage(get().project, objectIds, assetId));
    },
    addNote: (note) => commit(addNote(get().project, note.layerId ? note : onActiveLayer(note))),
    updateNote: (noteId, patch) => commit(updateNote(get().project, noteId, patch)),
    duplicateNote: (noteId) => {
      const result = duplicateNote(get().project, noteId, { offset: get().project.grid.size });
      commit(result.project);
      return result.note;
    },
    addLink: (link) => commit(addLink(get().project, link)),
    updateLink: (linkId, patch) => commit(updateLink(get().project, linkId, patch)),
    changeLinkType: (linkId, type) => commit(changeLinkType(get().project, linkId, type)),
    reverseLink: (linkId) => commit(reverseLink(get().project, linkId)),

    addRoute: (route) => commit(addRoute(get().project, route.layerId ? route : onActiveLayer(route))),
    updateRoute: (routeId, patch) => commit(updateRoute(get().project, routeId, patch)),
    changeRouteKind: (routeId, kind) => commit(changeRouteKind(get().project, routeId, kind)),
    removeRoutePoint: (routeId, index) => commit(removeRoutePoint(get().project, routeId, index)),
    reverseRoute: (routeId) => commit(reverseRoute(get().project, routeId)),
    addRouteThroughObjects: (objectIds, name) => {
      const route = onActiveLayer(routeThroughObjects(get().project, objectIds, name));
      commit(addRoute(get().project, route));
      return route;
    },
    setUnits: (patch) => {
      const units = { ...get().project.units, ...patch };
      if (units.name.length > 16 || !(units.scale > 0) || !(units.speed >= 0) || !Number.isFinite(units.speed)) return;
      commit({ ...get().project, units: { ...units, name: units.name.trim() } });
    },
    setSymmetry: (patch) => {
      const symmetry = { ...get().project.symmetry, ...patch };
      if (!Number.isFinite(symmetry.x) || !Number.isFinite(symmetry.y)) return;
      commit({ ...get().project, symmetry });
    },
    mirrorCopy: (items) => {
      const result = mirrorCopy(get().project, items);
      if (result.project !== get().project) commit(result.project);
      return result.items;
    },

    addImageObject: (rect, asset) => {
      const object: MapObject = onActiveLayer({
        id: createId(),
        floorId: get().activeFloorId,
        kind: 'rect',
        name: asset.name,
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        rotation: 0,
        fill: DEFAULT_OBJECT_FILL,
        image: defaultObjectImage(asset.id),
        properties: {},
      });
      commit(addObject(get().project, object));
      return object;
    },
  };
});
