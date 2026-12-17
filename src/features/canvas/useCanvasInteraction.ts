import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { snapPoint } from '@/core/geometry/snap';
import {
  boundsFromPoints,
  resizeRect,
  rotationTowards,
  snappedMoveDelta,
  type ResizeHandle,
} from '@/core/geometry/transform';
import type { CenterRect, Point } from '@/core/geometry/types';
import { screenToWorld, wheelZoomFactor } from '@/core/geometry/viewport';
import { translateItems, updateObject, type ItemRefs } from '@/core/model/edit';
import type { MapObject } from '@/core/model/schema';
import { clickRect, dragRect, isClick, type PlacementOptions } from '@/features/objects/placement';
import { hitTest, itemsInBounds, moveAnchor, resizeCursor, type Hit } from '@/features/selection/hitTest';
import {
  isObjectSelected,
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
  | { type: 'rotate'; pointerId: number; startScreen: Point; object: MapObject; moved: boolean }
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
  return { objectIds: [hit.objectId], stops: [] };
}

function isHitSelected(selection: ItemRefs, hit: Hit): boolean {
  return hit.type === 'stop' ? isStopSelected(selection, hit.ref) : isObjectSelected(selection, hit.objectId);
}

function currentHit(screen: Point): Hit | null {
  const { project, activeFloorId } = useProjectStore.getState();
  return hitTest(screen, {
    project,
    floorId: activeFloorId,
    viewport: useViewportStore.getState().viewport,
    selection: useSelectionStore.getState().selection,
  });
}

function cursorForHit(hit: Hit | null): CanvasCursor {
  if (!hit) return 'default';
  if (hit.type === 'rotate') return 'grab';
  if (hit.type === 'resize') {
    const object = useProjectStore.getState().project.objects.find((o) => o.id === hit.objectId);
    return resizeCursor(hit.handle, object?.rotation ?? 0);
  }
  return 'move';
}

export interface CanvasActions {
  /** Rectangle tool: a rectangle was drawn or clicked. */
  onPlaceRect: (rect: CenterRect) => void;
  /** Connection tool: a point was clicked (already snapped when snapping applies). */
  onPlacePoint: (point: Point) => void;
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
  const [marquee, setMarquee] = useState<Marquee | null>(null);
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
    resetGesture();
  }, [resetGesture]);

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

    if (e.button === 1 || (e.button === 0 && (tool === 'pan' || space))) {
      gesture.current = { type: 'pan', pointerId: e.pointerId, last: screen };
      setPanning(true);
    } else if (e.button === 0 && tool === 'rect') {
      const startWorld = screenToWorld(useViewportStore.getState().viewport, screen);
      gesture.current = { type: 'draw', pointerId: e.pointerId, startScreen: screen, startWorld };
    } else if (e.button === 0 && tool === 'connect') {
      gesture.current = { type: 'point', pointerId: e.pointerId, startScreen: screen };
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
        break;
    }
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const screen = localPoint(e);
    const world = screenToWorld(useViewportStore.getState().viewport, screen);
    const selectionStore = useSelectionStore.getState();

    if (g.type === 'draw') {
      const options = placementOptions(e.altKey);
      const rect = isClick(g.startScreen, screen) ? clickRect(g.startWorld, options) : dragRect(g.startWorld, world, options);
      if (rect) actions.onPlaceRect(rect);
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
      } else if (!e.shiftKey) {
        selectionStore.select(hitItems(g.hit));
      }
    } else if (g.type === 'marquee') {
      if (isClick(g.startScreen, screen)) {
        if (!g.additive) selectionStore.clear();
      } else {
        const { project, activeFloorId } = useProjectStore.getState();
        const boxed = itemsInBounds(project, activeFloorId, boundsFromPoints(g.startWorld, world));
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

  // Escape cancels the current gesture (drawing, moving, resizing, rotating, box selection).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const g = gesture.current;
      if (e.key !== 'Escape' || !g || g.type === 'pan' || g.type === 'point') return;
      e.stopImmediatePropagation(); // do not also clear the selection
      cancelGesture();
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [cancelGesture]);

  // Changing tools mid-gesture keeps what was done so far.
  useEffect(() => {
    if (gesture.current && gesture.current.type !== 'pan') endGesture();
  }, [activeTool, endGesture]);

  let cursor: CanvasCursor = 'default';
  if (panning) cursor = 'grabbing';
  else if (spacePan || activeTool === 'pan') cursor = 'grab';
  else if (activeTool === 'rect' || activeTool === 'connect') cursor = 'crosshair';
  else if (activeTool === 'select') cursor = dragCursor ?? hoverCursor;

  return {
    draft,
    marquee,
    cursor,
    handlers: {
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
