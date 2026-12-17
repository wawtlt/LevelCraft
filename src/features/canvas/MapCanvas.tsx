import { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Layer, Line, Stage } from 'react-konva';
import { useElementSize } from '@/hooks/useElementSize';
import { useUiStore } from '@/stores/uiStore';
import { canvasTheme } from '@/styles/theme';
import { computeGridLines, type GridLineKind } from './grid';
import { GRID_MAJOR_EVERY, useViewportStore } from './viewportStore';

const GRID_STROKE: Record<GridLineKind, string> = {
  minor: canvasTheme.gridMinor,
  major: canvasTheme.gridMajor,
  origin: canvasTheme.gridOrigin,
};

/** Align a 1px line to the pixel grid so it renders crisp. */
const crisp = (position: number) => Math.round(position) + 0.5;

export function MapCanvas() {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height } = useElementSize(containerRef);
  const viewport = useViewportStore((s) => s.viewport);
  const gridSize = useViewportStore((s) => s.gridSize);
  const showGrid = useUiStore((s) => s.showGrid);

  const grid = useMemo(
    () =>
      showGrid
        ? computeGridLines({
            width,
            height,
            offsetX: viewport.offsetX,
            offsetY: viewport.offsetY,
            scale: viewport.scale,
            cellSize: gridSize,
            majorEvery: GRID_MAJOR_EVERY,
          })
        : null,
    [showGrid, width, height, viewport, gridSize],
  );

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={t('canvas.label')}
      data-testid="map-canvas"
      className="absolute inset-0 overflow-hidden bg-canvas"
    >
      {width > 0 && height > 0 && (
        <Stage width={width} height={height}>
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
        </Stage>
      )}
    </div>
  );
}
