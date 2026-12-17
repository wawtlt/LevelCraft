import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { snapPoint } from '@/core/geometry/snap';
import { layerView } from '@/core/model/layers';
import {
  boundsFromPoints,
  resizeRect,
  rotationTowards,
  snappedMoveDelta,
  type ResizeHandle,
} from '@/core/geometry/transform';
import type { CenterRect, Point } from '@/core/geometry/types';
import { screenToWorld, wheelZoomFactor, worldToScreen } from '@/core/geometry/viewport';
import { insertRoutePoint, moveRoutePoint } from '@/core/model/routes';
import { translateItems, updateObject, type ItemRefs } from '@/core/model/edit';
import { noteRect, sameEnd, updateNote } from '@/core/model/notes';
import type { LinkEnd, MapObject, Note } from '@/core/model/schema';
import { focusItem } from '@/features/links/focus';
import { clickRect, dragRect, isClick, type PlacementOptions } from '@/features/objects/placement';
import {
  HIT_SLOP,
  hitLinkable,
  hitTest,
  itemsInBounds,
  moveAnchor,
  resizeCursor,
  ROUTE_POINT_RADIUS,
  type Hit,
} from '@/features/selection/hitTest';
import {
  isLinkSelected,
  isNoteSelected,
  isObjectSelected,
  isRouteSelected,
  isStopSelected,
  mergeItems,
  useSelectionStore,
} from '@/features/selection/selectionStore';
import { useProjectStore } from '@/stores/projectStore';
import { useUiStore } from '@/stores/uiStore';
import { useViewportStore } from './viewportStore';

/** Smallest width / height an object can be resized to, in map units. */
export const MIN_OBJECT_SIZE = 0.05;

type Gesture =
  | { type: 'pan'; pointerId: number; last: Point }
  | { type: 'draw'; pointerId: number; startScreen: Point; startWorld: Point }
  | { type: 'point'; pointerId: number; startScreen: Point }
  | {
      type: 'move';
      pointerId: number;
      startScreen: Point;
      startWorld: Point;
      items: ItemRefs;
      anchor: Point;
      hit: Hit;
      /** Shift-click on an already selected item: deselect it if the pointer does not move. */
      toggleOff: boolean;
      moved: boolean;
    }
  | { type: 'resize'; pointerId: number; startScreen: Point; object: MapObject; handle: ResizeHandle; moved: boolean }
  | { type: 'noteResize'; pointerId: number; startScreen: Point; note: Note; handle: ResizeHandle; moved: boolean }
  | { type: 'link'; pointerId: number; startScreen: Point; from: LinkEnd; moved: boolean }
  /** A click that already did its work on pointer down (fold a note, focus a far end). */
  | { type: 'none'; pointerId: number }
  | { type: 'rotate'; pointerId: number; startScreen: Point; object: MapObject; moved: boolean }
  | { type: 'routePoint'; pointerId: number; startScreen: Point; routeId: string; index: number; moved: boolean }
  | { type: 'routeInsert'; pointerId: number; startScreen: Point; routeId: string; index: number; moved: boolean }
  /** Route tool: a click adds a point to the route being drawn. */
  | { type: 'routeClick'; pointerId: number; startScreen: Point }
  | { type: 'measure'; pointerId: number; startScreen: Point; from: Point }
  | { type: 'marquee'; pointerId: number; startScreen: Point; startWorld: Point; additive: boolean; base: ItemRefs };

export type CanvasCursor = string;

/** Holding Alt temporarily disables snapping (common editor convention). */
function placementOptions(altKey: boolean): PlacementOptions {
  return {
    gridSize: useProjectStore.getState().project.grid.size,
    snap: useUiStore.getState().snapToGrid && !altKey,
  };
}

function hitItems(hit: Hit): ItemRefs {
  if (hit.type === 'stop') return { objectIds: [], stops: [hit.ref] };
  if (hit.type === 'route' || hit.type === 'routePoint' || hit.type === 'routeInsert') {
    return { objectIds: [], stops: [], routeIds: [hit.routeId] };
  }
  if (hit.type === 'note' || hit.type === 'noteToggle' || hit.type === 'noteResize') {
    return { objectIds: [], stops: [], noteIds: [hit.noteId] };
  }
  if (hit.type === 'link' || hit.type === 'farEnd') return { objectIds: [], stops: [], linkIds: [hit.linkId] };
  return { objectIds: [hit.objectId], stops: [] };
}

function isHitSelected(selection: ItemRefs, hit: Hit): boolean {
  if (hit.type === 'stop') return isStopSelected(selection, hit.ref);
  if (hit.type === 'note' || hit.type === 'noteToggle' || hit.type === 'noteResize') return isNoteSelected(selection, hit.noteId);
  if (hit.type === 'link' || hit.type === 'farEnd') return isLinkSelected(selection, hit.linkId);
  if (hit.type === 'route' || hit.type === 'routePoint' || hit.type === 'routeInsert') return isRouteSelected(selection, hit.routeId);
  return isObjectSelected(selection, hit.objectId);
}

function hitContext() {
  const { project, activeFloorId } = useProjectStore.getState();
  return {
    // Items on hidden or locked layers cannot be hit.
    project: layerView(project, 'editable'),
    floorId: activeFloorId,
    viewport: useViewportStore.getState().viewport,
    selection: useSelectionStore.getState().selection,
    annotations: useUiStore.getState().annotations !== 'hide',
  };
}

function currentHit(screen: Point): Hit | null {
  return hitTest(screen, hitContext());
}

function cursorForHit(hit: Hit | null): CanvasCursor {
  if (!hit) return 'default';
  if (hit.type === 'rotate') return 'grab';
  if (hit.type === 'resize') {
    const object = useProjectStore.getState().project.objects.find((o) => o.id === hit.objectId);
    return resizeCursor(hit.handle, object?.rotation ?? 0);
  }
  if (hit.type === 'noteResize') return resizeCursor(hit.handle, 0);
  if (hit.type === 'link' || hit.type === 'farEnd' || hit.type === 'noteToggle') return 'pointer';
  if (hit.type === 'routePoint') return 'grab';
  if (hit.type === 'routeInsert') return 'copy';
  return 'move';
}

export interface CanvasActions {
  /** Rectangle tool: a rectangle was drawn or clicked. */
  onPlaceRect: (rect: CenterRect) => void;
  /** Size of a click-placed object (the armed object type's), or null for one grid cell. */
  placeSize: () => { width: number; height: number } | null;
  /** Connection tool: a point was clicked (already snapped when snapping applies). */
  onPlacePoint: (point: Point) => void;
  /** Note tool: a note area was drawn or clicked (click: top-left corner of a default note). */
  onPlaceNote: (rect: CenterRect | null, at: Point) => void;
  /** Link tool: a line was drawn from one item to another. */
  onCreateLink: (from: LinkEnd, to: LinkEnd) => void;
  /** Route tool: a route was finished (2+ distinct points). */
  onCreateRoute: (points: Point[], closed: boolean) => void;
  /** Select tool: a point of the selected route was double-clicked. */
  onRemoveRoutePoint: (routeId: string, index: number) => void;
}

/** Route being drawn with the route tool: its points and the pointer (rubber band), world units. */
export interface RouteDraft {
  points: Point[];
  pointer: Point | null;
}

/** Measure tool: the measured line, world units. */
export interface Measurement {
  from: Point;
  to: Point;
}

/** Line being drawn with the link tool, in world coordinates. */
export interface LinkDraft {
  from: LinkEnd;
  to: Point;
  target: LinkEnd | null;
}

/** Selection box in screen coordinates while dragging on empty space. */
export interface Marquee {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Pointer / wheel handling for the map canvas: pan (pan tool, middle button, Space+drag),
 * wheel zoom around the pointer, rectangle placement, connection points and, with the select
 * tool, selection (click, Shift+click, box) and move / resize / rotate.
 * Rendering stays in MapCanvas; the math lives in core/geometry and features/selection.
 */
export function useCanvasInteraction(containerRef: RefObject<HTMLDivElement | null>, actions: CanvasActions) {
  const gesture = useRef<Gesture | null>(null);
  const [draft, setDraft] = useState<CenterRect | null>(null);
  const [linkDraft, setLinkDraft] = useState<LinkDraft | null>(null);
  /** Link tool: source picked with a click, waiting for the click on the target. */
  const pendingLink = useRef<LinkEnd | null>(null);
  const [marquee, setMarquee] = useState<Marquee | null>(null);
  const [routeDraft, setRouteDraftState] = useState<RouteDraft | null>(null);
  const routeDraftRef = useRef<RouteDraft | null>(null);
  const setRouteDraft = useCallback((next: RouteDraft | null) => {
    routeDraftRef.current = next;
    setRouteDraftState(next);
  }, []);
  const [measurement, setMeasurement] = useState<Measurement | null>(null);
  const [panning, setPanning] = useState(false);
  const [hoverCursor, setHoverCursor] = useState<CanvasCursor>('default');
  const [dragCursor, setDragCursor] = useState<CanvasCursor | null>(null);

  const activeTool = useUiStore((s) => s.activeTool);
  const spacePan = useUiStore((s) => s.spacePan);

  const localPoint = useCallback(
    (e: { clientX: number; clientY: number }): Point => {
      const box = containerRef.current?.getBoundingClientRect();
      return { x: e.clientX - (box?.left ?? 0), y: e.clientY - (box?.top ?? 0) };
    },
    [containerRef],
  );

  const resetGesture = useCallback(() => {
    gesture.current = null;
    setDraft(null);
    if (!pendingLink.current) setLinkDraft(null);
    setMarquee(null);
    setPanning(false);
    setDragCursor(null);
  }, []);

  /** Ends the gesture; a live edit (move / resize / rotate) becomes one undo step. */
  const endGesture = useCallback(() => {
    useProjectStore.getState().endLive();
    resetGesture();
  }, [resetGesture]);

  /** Escape: abandon the gesture and restore the document as it was before it. */
  const cancelGesture = useCallback(() => {
    useProjectStore.getState().cancelLive();
    pendingLink.current = null;
    resetGesture();
  }, [resetGesture]);

  /** Finishes the route being drawn (needs 2+ distinct points), or drops it. */
  const finishRoute = useCallback(
    (closed = false) => {
      const points = routeDraftRef.current?.points ?? [];
      setRouteDraft(null);
      if (points.length >= 2) actions.onCreateRoute(points, closed && points.length >= 3);
    },
    [actions, setRouteDraft],
  );

  /** Route tool click: adds a point; clicking the first point again closes the route. */
  const addRoutePoint = (screen: Point, altKey: boolean) => {
    const viewport = useViewportStore.getState().viewport;
    const options = placementOptions(altKey);
    const point = snapPoint(screenToWorld(viewport, screen), options.gridSize, options.snap);
    const points = routeDraftRef.current?.points ?? [];
    const near = (p: Point) => {
      const s = worldToScreen(viewport, p);
      return Math.hypot(s.x - screen.x, s.y - screen.y) <= ROUTE_POINT_RADIUS + HIT_SLOP;
    };
    if (points.length >= 3 && near(points[0]!)) {
      finishRoute(true);
      return;
    }
    // A repeated click on the last point (the second click of a double-click) adds nothing.
    if (points.length > 0 && near(points[points.length - 1]!)) return;
    setRouteDraft({ points: [...points, point], pointer: point });
  };

  const startSelectGesture = (e: PointerEvent<HTMLDivElement>, screen: Point): Gesture => {
    const selectionStore = useSelectionStore.getState();
    const { project } = useProjectStore.getState();
    const world = screenToWorld(useViewportStore.getState().viewport, screen);
    const hit = currentHit(screen);
    const base = { pointerId: e.pointerId, startScreen: screen };

    if (hit?.type === 'resize' || hit?.type === 'rotate') {
      const object = project.objects.find((o) => o.id === hit.objectId)!;
      return hit.type === 'resize'
        ? { ...base, type: 'resize', object, handle: hit.handle, moved: false }
        : { ...base, type: 'rotate', object, moved: false };
    }
    if (hit?.type === 'noteResize') {
      const note = project.notes.find((n) => n.id === hit.noteId)!;
      return { ...base, type: 'noteResize', note, handle: hit.handle, moved: false };
    }
    if (hit?.type === 'routePoint' || hit?.type === 'routeInsert') {
      return { ...base, type: hit.type, routeId: hit.routeId, index: hit.index, moved: false };
    }
    if (hit?.type === 'farEnd') {
      focusItem(hit.end);
      return { type: 'none', pointerId: e.pointerId };
    }
    if (hit?.type === 'noteToggle') {
      const note = project.notes.find((n) => n.id === hit.noteId)!;
      useProjectStore.getState().updateNote(note.id, { collapsed: !note.collapsed });
      selectionStore.select(hitItems(hit));
      return { type: 'none', pointerId: e.pointerId };
    }
    if (hit?.type === 'link') {
      // Lines have no position of their own: a click selects (Shift toggles), never drags.
      if (e.shiftKey) selectionStore.toggleLink(hit.linkId);
      else selectionStore.select(hitItems(hit));
      return { type: 'none', pointerId: e.pointerId };
    }
    if (!hit) {
      return { ...base, type: 'marquee', startWorld: world, additive: e.shiftKey, base: selectionStore.selection };
    }

    const selected = isHitSelected(selectionStore.selection, hit);
    if (!selected) {
      selectionStore.select(e.shiftKey ? mergeItems(selectionStore.selection, hitItems(hit)) : hitItems(hit));
    }
    return {
      ...base,
      type: 'move',
      startWorld: world,
      items: useSelectionStore.getState().selection,
      anchor: moveAnchor(project, hit) ?? world,
      hit,
      toggleOff: e.shiftKey && selected,
      moved: false,
    };
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (gesture.current) return;
    const { activeTool: tool, spacePan: space } = useUiStore.getState();
    const screen = localPoint(e);

    // New objects, notes and routes go on the active layer: not while it is hidden or locked.
    if (e.button === 0 && !space && (tool === 'rect' || tool === 'note' || tool === 'route') && !useProjectStore.getState().canCreate()) return;

    if (e.button === 1 || (e.button === 0 && (tool === 'pan' || space))) {
      gesture.current = { type: 'pan', pointerId: e.pointerId, last: screen };
      setPanning(true);
    } else if (e.button === 0 && tool === 'rect') {
      const startWorld = screenToWorld(useViewportStore.getState().viewport, screen);
      gesture.current = { type: 'draw', pointerId: e.pointerId, startScreen: screen, startWorld };
    } else if (e.button === 0 && tool === 'connect') {
      gesture.current = { type: 'point', pointerId: e.pointerId, startScreen: screen };
    } else if (e.button === 0 && tool === 'note') {
      const startWorld = screenToWorld(useViewportStore.getState().viewport, screen);
      gesture.current = { type: 'draw', pointerId: e.pointerId, startScreen: screen, startWorld };
    } else if (e.button === 0 && tool === 'link') {
      const from = hitLinkable(screen, hitContext());
      const pending = pendingLink.current;
      if (pending) {
        // Second click of click-click linking.
        pendingLink.current = null;
        setLinkDraft(null);
        if (from && !sameEnd(from, pending)) actions.onCreateLink(pending, from);
        gesture.current = { type: 'none', pointerId: e.pointerId };
      } else if (from) {
        gesture.current = { type: 'link', pointerId: e.pointerId, startScreen: screen, from, moved: false };
      } else {
        return;
      }
    } else if (e.button === 0 && tool === 'route') {
      gesture.current = { type: 'routeClick', pointerId: e.pointerId, startScreen: screen };
    } else if (e.button === 0 && tool === 'measure') {
      const options = placementOptions(e.altKey);
      const from = snapPoint(screenToWorld(useViewportStore.getState().viewport, screen), options.gridSize, options.snap);
      gesture.current = { type: 'measure', pointerId: e.pointerId, startScreen: screen, from };
    } else if (e.button === 0 && tool === 'select') {
      gesture.current = startSelectGesture(e, screen);
    } else {
      return;
    }
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const screen = localPoint(e);
    const viewportStore = useViewportStore.getState();
    const world = screenToWorld(viewportStore.viewport, screen);
    viewportStore.setPointerWorld(world);

    const g = gesture.current;
    if (!g) {
      const { activeTool: tool, spacePan: space } = useUiStore.getState();
      if (tool === 'route') {
        const draftNow = routeDraftRef.current;
        if (draftNow) {
          const options = placementOptions(e.altKey);
          setRouteDraft({ ...draftNow, pointer: snapPoint(world, options.gridSize, options.snap) });
        }
        setHoverCursor('crosshair');
        return;
      }
      if (tool === 'link') {
        const target = hitLinkable(screen, hitContext());
        setHoverCursor(target ? 'pointer' : 'crosshair');
        const pending = pendingLink.current;
        if (pending) setLinkDraft({ from: pending, to: world, target: target && !sameEnd(target, pending) ? target : null });
        return;
      }
      setHoverCursor(tool === 'select' && !space ? cursorForHit(currentHit(screen)) : 'default');
      return;
    }
    if (g.pointerId !== e.pointerId) return;
    const projectStore = useProjectStore.getState();
    const options = placementOptions(e.altKey);

    switch (g.type) {
      case 'pan':
        viewportStore.panBy(screen.x - g.last.x, screen.y - g.last.y);
        g.last = screen;
        break;
      case 'draw':
        setDraft(isClick(g.startScreen, screen) ? null : dragRect(g.startWorld, world, options));
        break;
      case 'move': {
        if (!g.moved && isClick(g.startScreen, screen)) return;
        if (!g.moved) {
          g.moved = true;
          projectStore.beginLive();
          setDragCursor('move');
        }
        const raw = { x: world.x - g.startWorld.x, y: world.y - g.startWorld.y };
        const delta = snappedMoveDelta(g.anchor, raw, options.snap, options.gridSize);
        projectStore.updateLive((base) => translateItems(base, g.items, delta.x, delta.y));
        break;
      }
      case 'resize':
      case 'rotate': {
        if (!g.moved && isClick(g.startScreen, screen)) return;
        if (!g.moved) {
          g.moved = true;
          projectStore.beginLive();
          setDragCursor(g.type === 'rotate' ? 'grabbing' : resizeCursor(g.handle, g.object.rotation));
        }
        const patch =
          g.type === 'resize'
            ? resizeRect(g.object, g.handle, world, { ...options, minSize: MIN_OBJECT_SIZE })
            : { rotation: rotationTowards(g.object, world, options.snap) };
        projectStore.updateLive((base) => updateObject(base, g.object.id, patch));
        break;
      }
      case 'noteResize': {
        if (!g.moved && isClick(g.startScreen, screen)) return;
        if (!g.moved) {
          g.moved = true;
          projectStore.beginLive();
          setDragCursor(resizeCursor(g.handle, 0));
        }
        const r = resizeRect(noteRect(g.note), g.handle, world, { ...options, minSize: 1 });
        projectStore.updateLive((base) => updateNote(base, g.note.id, { x: r.x, y: r.y, width: r.width, height: r.height }));
        break;
      }
      case 'routePoint':
      case 'routeInsert': {
        if (!g.moved && isClick(g.startScreen, screen)) return;
        if (!g.moved) {
          g.moved = true;
          projectStore.beginLive();
          setDragCursor('grabbing');
        }
        const point = snapPoint(world, options.gridSize, options.snap);
        projectStore.updateLive((base) =>
          g.type === 'routePoint' ? moveRoutePoint(base, g.routeId, g.index, point) : insertRoutePoint(base, g.routeId, g.index, point),
        );
        break;
      }
      case 'measure':
        setMeasurement({ from: g.from, to: snapPoint(world, options.gridSize, options.snap) });
        break;
      case 'link': {
        if (!g.moved && isClick(g.startScreen, screen)) return;
        g.moved = true;
        const target = hitLinkable(screen, hitContext());
        setLinkDraft({ from: g.from, to: world, target: target && !sameEnd(target, g.from) ? target : null });
        break;
      }
      case 'marquee':
        setMarquee(
          isClick(g.startScreen, screen)
            ? null
            : {
                x: Math.min(g.startScreen.x, screen.x),
                y: Math.min(g.startScreen.y, screen.y),
                width: Math.abs(screen.x - g.startScreen.x),
                height: Math.abs(screen.y - g.startScreen.y),
              },
        );
        break;
      case 'point':
      case 'none':
      case 'routeClick':
        break;
    }
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const screen = localPoint(e);
    const world = screenToWorld(useViewportStore.getState().viewport, screen);
    const selectionStore = useSelectionStore.getState();

    if (g.type === 'draw' && useUiStore.getState().activeTool === 'note') {
      const options = placementOptions(e.altKey);
      const click = isClick(g.startScreen, screen);
      actions.onPlaceNote(click ? null : dragRect(g.startWorld, world, options), snapPoint(g.startWorld, options.gridSize, options.snap));
    } else if (g.type === 'draw') {
      const options = placementOptions(e.altKey);
      const rect = isClick(g.startScreen, screen)
        ? clickRect(g.startWorld, options, actions.placeSize() ?? undefined)
        : dragRect(g.startWorld, world, options);
      if (rect) actions.onPlaceRect(rect);
    } else if (g.type === 'link') {
      if (!g.moved) {
        // Click on the source: wait for a click on the target.
        pendingLink.current = g.from;
        setLinkDraft({ from: g.from, to: world, target: null });
      } else {
        const target = hitLinkable(screen, hitContext());
        if (target && !sameEnd(target, g.from)) actions.onCreateLink(g.from, target);
      }
    } else if (g.type === 'routeClick') {
      if (isClick(g.startScreen, screen)) addRoutePoint(screen, e.altKey);
    } else if (g.type === 'measure') {
      if (isClick(g.startScreen, screen)) setMeasurement(null);
    } else if (g.type === 'routeInsert' && !g.moved) {
      // A click on a segment's middle handle adds a point there.
      const route = useProjectStore.getState().project.routes.find((r) => r.id === g.routeId);
      const a = route?.points[g.index - 1];
      const b = route?.points[g.index % (route?.points.length ?? 1)];
      if (a && b) {
        const store = useProjectStore.getState();
        store.beginLive();
        store.updateLive((base) => insertRoutePoint(base, g.routeId, g.index, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }));
      }
    } else if (g.type === 'point') {
      // A drag is not a click: ignore it so an accidental drag never places a stop.
      if (isClick(g.startScreen, screen)) {
        const options = placementOptions(e.altKey);
        actions.onPlacePoint(snapPoint(world, options.gridSize, options.snap));
      }
    } else if (g.type === 'move' && !g.moved) {
      // A plain click: Shift toggles the item off; otherwise the clicked item alone stays selected.
      if (g.toggleOff) {
        if (g.hit.type === 'stop') selectionStore.toggleStop(g.hit.ref);
        else if (g.hit.type === 'object') selectionStore.toggleObject(g.hit.objectId);
        else if (g.hit.type === 'note') selectionStore.toggleNote(g.hit.noteId);
        else if (g.hit.type === 'route') selectionStore.toggleRoute(g.hit.routeId);
      } else if (!e.shiftKey) {
        selectionStore.select(hitItems(g.hit));
      }
    } else if (g.type === 'marquee') {
      if (isClick(g.startScreen, screen)) {
        if (!g.additive) selectionStore.clear();
      } else {
        const { project, activeFloorId } = useProjectStore.getState();
        const annotations = useUiStore.getState().annotations !== 'hide';
        const boxed = itemsInBounds(layerView(project, 'editable'), activeFloorId, boundsFromPoints(g.startWorld, world), annotations);
        selectionStore.select(g.additive ? mergeItems(g.base, boxed) : boxed);
      }
    }
    endGesture();
    setHoverCursor(useUiStore.getState().activeTool === 'select' ? cursorForHit(currentHit(screen)) : 'default');
  };

  const onPointerLeave = () => {
    if (!gesture.current) useViewportStore.getState().setPointerWorld(null);
  };

  // Wheel must be a non-passive native listener to prevent page zoom / scroll.
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * 16 : e.deltaY;
      const { viewport, zoomAt } = useViewportStore.getState();
      zoomAt(localPoint(e), viewport.scale * wheelZoomFactor(delta));
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [containerRef, localPoint]);

  // Route tool keys: Enter finishes the route, Backspace removes its last point, Escape drops it.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const draftNow = routeDraftRef.current;
      if (!draftNow || useUiStore.getState().activeTool !== 'route') return;
      if (e.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === 'Enter') finishRoute(false);
      else if (e.key === 'Escape') setRouteDraft(null);
      else if (e.key === 'Backspace' || e.key === 'Delete') {
        const points = draftNow.points.slice(0, -1);
        setRouteDraft(points.length === 0 ? null : { ...draftNow, points });
      } else return;
      e.preventDefault();
      e.stopImmediatePropagation(); // not also a selection shortcut
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [finishRoute, setRouteDraft]);

  // Escape cancels the current gesture (drawing, moving, resizing, rotating, box selection).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const g = gesture.current;
      if (e.key === 'Escape' && !g && pendingLink.current) {
        e.stopImmediatePropagation();
        cancelGesture();
        return;
      }
      if (e.key === 'Escape' && !g && useUiStore.getState().activeTool === 'measure') {
        setMeasurement(null);
        return;
      }
      if (e.key !== 'Escape' || !g || g.type === 'pan' || g.type === 'point' || g.type === 'none' || g.type === 'routeClick') return;
      e.stopImmediatePropagation(); // do not also clear the selection
      cancelGesture();
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [cancelGesture]);

  // Changing tools mid-gesture keeps what was done so far; a half-made link is dropped. A route
  // being drawn is finished (when it has two points), a measurement cleared.
  useEffect(() => {
    pendingLink.current = null;
    setLinkDraft(null);
    if (gesture.current && gesture.current.type !== 'pan') endGesture();
    if (activeTool !== 'route' && routeDraftRef.current) finishRoute(false);
    if (activeTool !== 'measure') setMeasurement(null);
  }, [activeTool, endGesture, finishRoute]);

  // Another floor: the measurement and a route being drawn belong to the old one.
  const activeFloorId = useProjectStore((s) => s.activeFloorId);
  useEffect(() => {
    setMeasurement(null);
    setRouteDraft(null);
  }, [activeFloorId, setRouteDraft]);

  /** Double-click: finishes a route being drawn; on a point of the selected route, deletes it. */
  const onDoubleClick = (e: { clientX: number; clientY: number }) => {
    const tool = useUiStore.getState().activeTool;
    if (tool === 'route') {
      finishRoute(false);
      return;
    }
    if (tool !== 'select') return;
    const hit = currentHit(localPoint(e));
    if (hit?.type === 'routePoint') actions.onRemoveRoutePoint(hit.routeId, hit.index);
  };

  let cursor: CanvasCursor = 'default';
  if (panning) cursor = 'grabbing';
  else if (spacePan || activeTool === 'pan') cursor = 'grab';
  else if (activeTool === 'rect' || activeTool === 'connect' || activeTool === 'note' || activeTool === 'route' || activeTool === 'measure') {
    cursor = 'crosshair';
  }
  else if (activeTool === 'select' || activeTool === 'link') cursor = dragCursor ?? hoverCursor;

  return {
    draft,
    linkDraft,
    marquee,
    routeDraft,
    measurement,
    finishRoute,
    cancelRoute: () => setRouteDraft(null),
    cursor,
    handlers: {
      onDoubleClick,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: endGesture,
      onLostPointerCapture: endGesture,
      onPointerLeave,
      // Stop Windows middle-click autoscroll.
      onMouseDown: (e: { button: number; preventDefault: () => void }) => {
        if (e.button === 1) e.preventDefault();
      },
    },
  };
}
