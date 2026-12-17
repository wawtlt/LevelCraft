import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Circle, Group, Layer, Line, Rect, Stage } from 'react-konva';
import type { CenterRect } from '@/core/geometry/types';
import { objectsOnFloor } from '@/core/model/project';
import type { MapObject } from '@/core/model/schema';
import { imageEntry, useImageCacheVersion } from '@/features/assets/imageStore';
import { ObjectPicture } from '@/features/assets/ObjectPicture';
import { ConnectionMarkers } from '@/features/connections/ConnectionMarkers';
import { ConnectionToolBar } from '@/features/connections/ConnectionToolBar';
import { useConnectionToolStore } from '@/features/connections/connectionToolStore';
import { nextObjectName } from '@/features/objects/naming';
import { HANDLE_SIZE, singleSelectedObject, transformHandles } from '@/features/selection/hitTest';
import { isStopSelected, useSelectionStore } from '@/features/selection/selectionStore';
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
  const activeTool = useUiStore((s) => s.activeTool);
  const viewMode = useUiStore((s) => s.viewMode);
  // Re-render when a picture finished loading.
  useImageCacheVersion();
  const project = useProjectStore((s) => s.project);
  const activeFloorId = useProjectStore((s) => s.activeFloorId);
  const addRect = useProjectStore((s) => s.addRect);

  useEffect(() => setCanvasSize(width, height), [setCanvasSize, width, height]);

  const connectionDraft = useConnectionToolStore((s) => s.draft);
  const selection = useSelectionStore((s) => s.selection);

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

  const { draft, marquee, cursor, handlers } = useCanvasInteraction(containerRef, actions);

  const objects = useMemo(() => objectsOnFloor(project, activeFloorId), [project, activeFloorId]);
  const assetById = useMemo(() => new Map(project.assets.map((a) => [a.id, a])), [project.assets]);

  /** The picture to draw for an object in the current view mode, once it has loaded. */
  const pictureOf = (object: MapObject) => {
    if (viewMode === 'shapes' || !object.image) return null;
    const asset = assetById.get(object.image.assetId);
    if (!asset) return null;
    const entry = imageEntry(asset.blobId);
    return entry.status === 'ready' ? { picture: object.image, asset, image: entry.image } : null;
  };
  const selectedObjects = objects.filter((o) => selection.objectIds.includes(o.id));
  const single = singleSelectedObject(project, selection);
  // Handles only make sense where they can be used: with the select tool.
  const handles = single && activeTool === 'select' ? transformHandles(single, viewport) : null;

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
      tabIndex={-1}
      className="absolute inset-0 touch-none overflow-hidden bg-canvas outline-none"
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
            {objects.map((object) => {
              const picture = pictureOf(object);
              // Pixel view shows only the picture; objects without one keep their shape so
              // nothing disappears. Combined view outlines pictured objects.
              const shape =
                picture && viewMode === 'pixel' ? null : (
                  <Rect
                    {...centered(object)}
                    rotation={object.rotation}
                    fill={picture ? undefined : withAlpha(object.fill, canvasTheme.objectFillAlpha)}
                    stroke={object.fill}
                    strokeWidth={1}
                    strokeScaleEnabled={false}
                    perfectDrawEnabled={false}
                  />
                );
              return (
                <Group key={object.id} listening={false}>
                  {picture && <ObjectPicture object={object} {...picture} />}
                  {shape}
                </Group>
              );
            })}
            {selectedObjects.map((object) => (
              <Rect
                key={`sel-${object.id}`}
                {...centered(object)}
                rotation={object.rotation}
                stroke={canvasTheme.selection}
                strokeWidth={2}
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
              isSelected={(connectionId, index) => isStopSelected(selection, { connectionId, index })}
              draft={connectionDraft}
            />
            {handles && (
              <>
                <Line
                  points={[handles.topCenter.x, handles.topCenter.y, handles.rotate.x, handles.rotate.y]}
                  stroke={canvasTheme.selection}
                  strokeWidth={1}
                />
                <Circle
                  x={handles.rotate.x}
                  y={handles.rotate.y}
                  radius={HANDLE_SIZE + 0.5}
                  fill={canvasTheme.handleFill}
                  stroke={canvasTheme.selection}
                  strokeWidth={1.5}
                />
                {handles.handles.map(({ handle, point }) => (
                  <Rect
                    key={handle}
                    x={Math.round(point.x) - HANDLE_SIZE}
                    y={Math.round(point.y) - HANDLE_SIZE}
                    width={HANDLE_SIZE * 2}
                    height={HANDLE_SIZE * 2}
                    fill={canvasTheme.handleFill}
                    stroke={canvasTheme.selection}
                    strokeWidth={1.5}
                  />
                ))}
              </>
            )}
            {marquee && (
              <Rect
                {...marquee}
                fill={canvasTheme.marqueeFill}
                stroke={canvasTheme.selection}
                strokeWidth={1}
                dash={[4, 3]}
              />
            )}
          </Layer>
        </Stage>
      )}
      <ConnectionToolBar />
      <CanvasStatusBar />
    </div>
  );
}
