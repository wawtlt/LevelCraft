import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Layer, Line, Rect, Stage } from 'react-konva';
import type { CenterRect } from '@/core/geometry/types';
import { objectsOnFloor } from '@/core/model/project';
import { ConnectionMarkers } from '@/features/connections/ConnectionMarkers';
import { ConnectionToolBar } from '@/features/connections/ConnectionToolBar';
import { useConnectionToolStore } from '@/features/connections/connectionToolStore';
import { nextObjectName } from '@/features/objects/naming';
import { useElementSize } from '@/hooks/useElementSize';
import { withAlpha } from '@/lib/format';
import { useProjectStore } from '@/stores/projectStore';
import { useUiStore } from '@/stores/uiStore';
import { canvasTheme } from '@/styles/theme';
import { CanvasStatusBar } from './CanvasStatusBar';
import { computeGridLines, type GridLineKind } from './grid';
import { useCanvasInteraction, type CanvasActions } from './useCanvasInteraction';
import { GRID_MAJOR_EVERY, useViewportStore } from './viewportStore';

const GRID_STROKE: Record<GridLineKind, string> = {
  minor: canvasTheme.gridMinor,
  major: canvasTheme.gridMajor,
  origin: canvasTheme.gridOrigin,
};

/** Align a 1px line to the pixel grid so it renders crisp. */
const crisp = (position: number) => Math.round(position) + 0.5;

const centered = (rect: CenterRect) => ({
  x: rect.x,
  y: rect.y,
  width: rect.width,
  height: rect.height,
  offsetX: rect.width / 2,
  offsetY: rect.height / 2,
});

export function MapCanvas() {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height } = useElementSize(containerRef);
  const viewport = useViewportStore((s) => s.viewport);
  const setCanvasSize = useViewportStore((s) => s.setCanvasSize);
  const showGrid = useUiStore((s) => s.showGrid);
  const project = useProjectStore((s) => s.project);
  const activeFloorId = useProjectStore((s) => s.activeFloorId);
  const addRect = useProjectStore((s) => s.addRect);

  useEffect(() => setCanvasSize(width, height), [setCanvasSize, width, height]);

  const connectionDraft = useConnectionToolStore((s) => s.draft);
  const highlightedConnectionId = useConnectionToolStore((s) => s.highlightedId);

  const actions = useMemo<CanvasActions>(
    () => ({
      onPlaceRect: (rect: CenterRect) => {
        const names = useProjectStore.getState().project.objects.map((o) => o.name);
        addRect(rect, nextObjectName(t('objectKinds.rect'), names));
      },
      onPlacePoint: (point) => useConnectionToolStore.getState().placeStop(point),
    }),
    [addRect, t],
  );

  const { draft, cursor, handlers } = useCanvasInteraction(containerRef, actions);

  const objects = useMemo(() => objectsOnFloor(project, activeFloorId), [project, activeFloorId]);

  const grid = useMemo(
    () =>
      showGrid
        ? computeGridLines({
            width,
            height,
            offsetX: viewport.offsetX,
            offsetY: viewport.offsetY,
            scale: viewport.scale,
            cellSize: project.grid.size,
            majorEvery: GRID_MAJOR_EVERY,
          })
        : null,
    [showGrid, width, height, viewport, project.grid.size],
  );

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={t('canvas.label')}
      data-testid="map-canvas"
      className="absolute inset-0 touch-none overflow-hidden bg-canvas"
      style={{ cursor }}
      {...handlers}
    >
      {width > 0 && height > 0 && (
        <Stage width={width} height={height} listening={false}>
          <Layer listening={false}>
            {grid?.vertical.map((line) => (
              <Line
                key={`v${line.position}`}
                points={[crisp(line.position), 0, crisp(line.position), height]}
                stroke={GRID_STROKE[line.kind]}
                strokeWidth={1}
                perfectDrawEnabled={false}
              />
            ))}
            {grid?.horizontal.map((line) => (
              <Line
                key={`h${line.position}`}
                points={[0, crisp(line.position), width, crisp(line.position)]}
                stroke={GRID_STROKE[line.kind]}
                strokeWidth={1}
                perfectDrawEnabled={false}
              />
            ))}
          </Layer>

          {/* World layer: children use map units; the layer transform applies the viewport. */}
          <Layer
            listening={false}
            x={viewport.offsetX}
            y={viewport.offsetY}
            scaleX={viewport.scale}
            scaleY={viewport.scale}
          >
            {objects.map((object) => (
              <Rect
                key={object.id}
                {...centered(object)}
                rotation={object.rotation}
                fill={withAlpha(object.fill, canvasTheme.objectFillAlpha)}
                stroke={object.fill}
                strokeWidth={1}
                strokeScaleEnabled={false}
                perfectDrawEnabled={false}
              />
            ))}
            {draft && (
              <Rect
                {...centered(draft)}
                fill={canvasTheme.draftFill}
                stroke={canvasTheme.draftStroke}
                strokeWidth={1}
                strokeScaleEnabled={false}
                dash={[5, 4]}
              />
            )}
          </Layer>

          {/* Screen-space overlay: connection markers keep their size at any zoom. */}
          <Layer listening={false}>
            <ConnectionMarkers
              project={project}
              floorId={activeFloorId}
              viewport={viewport}
              highlightedId={highlightedConnectionId}
              draft={connectionDraft}
            />
          </Layer>
        </Stage>
      )}
      <ConnectionToolBar />
      <CanvasStatusBar />
    </div>
  );
}
