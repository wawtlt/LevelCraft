import { Circle, Group, Line, Text } from 'react-konva';
import { stopsOnFloor } from '@/core/model/connections';
import { worldToScreen, type Viewport } from '@/core/geometry/viewport';
import type { ConnectionStop, Project } from '@/core/model/schema';
import { canvasTheme } from '@/styles/theme';
import { CONNECTION_STYLE, MARKER_RADIUS } from './connectionStyle';
import type { ConnectionDraft } from './connectionToolStore';
import { stopLabel } from './labels';

const R = MARKER_RADIUS;
const FONT = 'Inter, "Segoe UI", "Noto Sans JP", sans-serif';
const OUTLINE = '#0d0f13';

interface ConnectionMarkersProps {
  project: Project;
  floorId: string;
  viewport: Viewport;
  /** Whether a stop is selected (drawn with a ring). */
  isSelected: (connectionId: string, index: number) => boolean;
  draft: ConnectionDraft | null;
}

/**
 * Connection stops on one floor, drawn in screen space so markers keep their size at any zoom.
 * Must be rendered inside a Konva Layer without a viewport transform.
 */
export function ConnectionMarkers({ project, floorId, viewport, isSelected, draft }: ConnectionMarkersProps) {
  const floorNames = new Map(project.floors.map((f) => [f.id, f.name]));
  const stops = stopsOnFloor(project.connections, floorId);
  const screen = (stop: ConnectionStop) => worldToScreen(viewport, stop);

  // Same-floor warps: a dashed line between both ends.
  const sameFloorLinks = project.connections.filter(
    (c) => c.stops.length === 2 && c.stops.every((s) => s.floorId === floorId),
  );

  // Stops of the connection being built that are not drawn as real markers yet:
  // uncommitted stops, and stops on other floors (shown as faint ghosts to line things up).
  const ghosts = draft
    ? draft.stops.filter((stop) => draft.connectionId === null || stop.floorId !== floorId)
    : [];

  return (
    <>
      {sameFloorLinks.map((c) => {
        const a = screen(c.stops[0]!);
        const b = screen(c.stops[1]!);
        return (
          <Line
            key={`link-${c.id}`}
            points={[a.x, a.y, b.x, b.y]}
            stroke={CONNECTION_STYLE[c.kind].color}
            strokeWidth={1.5}
            dash={[6, 5]}
            opacity={0.7}
          />
        );
      })}

      {ghosts.map((stop, i) => {
        const p = screen(stop);
        const color = CONNECTION_STYLE[draft!.kind].color;
        const here = stop.floorId === floorId;
        return (
          <Group key={`ghost-${i}`} x={p.x} y={p.y} opacity={here ? 1 : 0.55}>
            <Circle radius={R} stroke={color} strokeWidth={2} dash={here ? undefined : [3, 3]} />
            <Text
              x={R + 5}
              y={-6}
              text={floorNames.get(stop.floorId) ?? ''}
              fontSize={11}
              fontFamily={FONT}
              fill={color}
            />
          </Group>
        );
      })}

      {stops.map(({ connection, stop, index }) => {
        const p = screen(stop);
        const style = CONNECTION_STYLE[connection.kind];
        return (
          <Group key={`${connection.id}-${index}`} x={p.x} y={p.y}>
            {isSelected(connection.id, index) && (
              <Circle radius={R + 4} stroke={canvasTheme.selection} strokeWidth={2} />
            )}
            <Circle radius={R} fill={style.color} stroke={OUTLINE} strokeWidth={1.5} />
            <Text
              text={style.glyph}
              width={R * 2}
              height={R * 2}
              offsetX={R}
              offsetY={R}
              align="center"
              verticalAlign="middle"
              fontSize={11}
              fontStyle="bold"
              fontFamily={FONT}
              fill={OUTLINE}
            />
            <Text
              x={R + 5}
              y={-6}
              text={stopLabel(connection, index, floorNames)}
              fontSize={11}
              fontFamily={FONT}
              fill={style.color}
              shadowColor={OUTLINE}
              shadowBlur={3}
              shadowOpacity={1}
            />
          </Group>
        );
      })}
    </>
  );
}
