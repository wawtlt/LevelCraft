import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import type { CenterRect, Point } from '@/core/geometry/types';
import { snapPoint } from '@/core/geometry/snap';
import { screenToWorld, wheelZoomFactor } from '@/core/geometry/viewport';
import { clickRect, dragRect, isClick, type PlacementOptions } from '@/features/objects/placement';
import { useProjectStore } from '@/stores/projectStore';
import { useUiStore } from '@/stores/uiStore';
import { useViewportStore } from './viewportStore';

type Gesture =
  | { type: 'pan'; pointerId: number; last: Point }
  | { type: 'draw'; pointerId: number; startScreen: Point; startWorld: Point }
  | { type: 'point'; pointerId: number; startScreen: Point };

export type CanvasCursor = 'default' | 'crosshair' | 'grab' | 'grabbing';

/** Holding Alt temporarily disables snapping (common editor convention). */
function placementOptions(altKey: boolean): PlacementOptions {
  return {
    gridSize: useProjectStore.getState().project.grid.size,
    snap: useUiStore.getState().snapToGrid && !altKey,
  };
}

export interface CanvasActions {
  /** Rectangle tool: a rectangle was drawn or clicked. */
  onPlaceRect: (rect: CenterRect) => void;
  /** Connection tool: a point was clicked (already snapped when snapping applies). */
  onPlacePoint: (point: Point) => void;
}

/**
 * Pointer / wheel handling for the map canvas: pan (pan tool, middle button, Space+drag),
 * wheel zoom around the pointer, rectangle placement and connection points.
 * Rendering stays in MapCanvas; placement math lives in features/objects/placement.
 */
export function useCanvasInteraction(containerRef: RefObject<HTMLDivElement | null>, actions: CanvasActions) {
  const gesture = useRef<Gesture | null>(null);
  const [draft, setDraft] = useState<CenterRect | null>(null);
  const [panning, setPanning] = useState(false);

  const activeTool = useUiStore((s) => s.activeTool);
  const spacePan = useUiStore((s) => s.spacePan);

  const localPoint = useCallback(
    (e: { clientX: number; clientY: number }): Point => {
      const box = containerRef.current?.getBoundingClientRect();
      return { x: e.clientX - (box?.left ?? 0), y: e.clientY - (box?.top ?? 0) };
    },
    [containerRef],
  );

  const endGesture = useCallback(() => {
    gesture.current = null;
    setDraft(null);
    setPanning(false);
  }, []);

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
    } else {
      return;
    }
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const screen = localPoint(e);
    const viewportStore = useViewportStore.getState();
    const world = screenToWorld(viewportStore.viewport, screen);
    viewportStore.setPointerWorld(world);

    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    if (g.type === 'pan') {
      viewportStore.panBy(screen.x - g.last.x, screen.y - g.last.y);
      g.last = screen;
    } else if (g.type === 'draw') {
      setDraft(isClick(g.startScreen, screen) ? null : dragRect(g.startWorld, world, placementOptions(e.altKey)));
    }
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    if (g.type === 'draw') {
      const screen = localPoint(e);
      const options = placementOptions(e.altKey);
      const rect = isClick(g.startScreen, screen)
        ? clickRect(g.startWorld, options)
        : dragRect(g.startWorld, screenToWorld(useViewportStore.getState().viewport, screen), options);
      if (rect) actions.onPlaceRect(rect);
    } else if (g.type === 'point') {
      const screen = localPoint(e);
      // A drag is not a click: ignore it so an accidental drag never places a stop.
      if (isClick(g.startScreen, screen)) {
        const options = placementOptions(e.altKey);
        const world = screenToWorld(useViewportStore.getState().viewport, screen);
        actions.onPlacePoint(snapPoint(world, options.gridSize, options.snap));
      }
    }
    endGesture();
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

  // Escape cancels a rectangle being drawn.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && gesture.current?.type === 'draw') endGesture();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [endGesture]);

  let cursor: CanvasCursor = 'default';
  if (panning) cursor = 'grabbing';
  else if (spacePan || activeTool === 'pan') cursor = 'grab';
  else if (activeTool === 'rect' || activeTool === 'connect') cursor = 'crosshair';

  return {
    draft,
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
