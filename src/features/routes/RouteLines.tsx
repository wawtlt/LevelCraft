import { Circle, Group, Label, Line, Tag, Text } from 'react-konva';
import { textWidthEm } from '@/core/geometry/linkGeometry';
import type { Point } from '@/core/geometry/types';
import { worldToScreen, type Viewport } from '@/core/geometry/viewport';
import { routeSegments } from '@/core/model/routes';
import type { Route } from '@/core/model/schema';
import type { Measurement, RouteDraft } from '@/features/canvas/useCanvasInteraction';
import { LINE_DASH, LINK_FONT, LINK_LABEL_FONT } from '@/features/links/linkStyle';
import { ROUTE_POINT_RADIUS, routeHandles } from '@/features/selection/hitTest';
import { canvasTheme } from '@/styles/theme';
import type { MeasureResult } from './measureResult';
import { ARROW_SIZE, MIN_ARROW_SEGMENT, ROUTE_WIDTH, START_DOT_RADIUS } from './routeStyle';

const flat = (points: readonly Point[]) => points.flatMap((p) => [p.x, p.y]);

function Pill({ at, text, color }: { at: Point; text: string; color: string }) {
  const width = textWidthEm(text) * LINK_LABEL_FONT + 8;
  return (
    <Label x={at.x - width / 2} y={at.y - (LINK_LABEL_FONT + 6) / 2} listening={false}>
      <Tag fill={canvasTheme.background} stroke={color} strokeWidth={1} cornerRadius={4} opacity={0.92} />
      <Text text={text} fontSize={LINK_LABEL_FONT} fontFamily={LINK_FONT} fill={color} padding={3} />
    </Label>
  );
}

/** Chevrons in the middle of each long enough segment, pointing along the route (screen px). */
function arrowChevrons(segments: ReadonlyArray<[Point, Point]>): number[][] {
  return segments.flatMap(([a, b]) => {
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length < MIN_ARROW_SEGMENT) return [];
    const d = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
    const n = { x: -d.y, y: d.x };
    const tip = { x: (a.x + b.x) / 2 + (d.x * ARROW_SIZE) / 2, y: (a.y + b.y) / 2 + (d.y * ARROW_SIZE) / 2 };
    const back = { x: tip.x - d.x * ARROW_SIZE, y: tip.y - d.y * ARROW_SIZE };
    return [[back.x + n.x * ARROW_SIZE * 0.7, back.y + n.y * ARROW_SIZE * 0.7, tip.x, tip.y, back.x - n.x * ARROW_SIZE * 0.7, back.y - n.y * ARROW_SIZE * 0.7]];
  });
}

interface RouteLinesProps {
  routes: readonly Route[];
  viewport: Viewport;
  selected: ReadonlySet<string>;
  /** The route whose points can be edited (single selection, select tool). */
  editing: Route | null;
}

/** Routes of the active floor in screen space: constant line width and arrows at any zoom. */
export function RouteLines({ routes, viewport, selected, editing }: RouteLinesProps) {
  const screen = (p: Point) => worldToScreen(viewport, p);
  const handles = editing ? routeHandles(editing, viewport) : null;
  return (
    <>
      {routes.map((route) => {
        const points = route.points.map(screen);
        const segments = routeSegments({ points, closed: route.closed });
        const isSelected = selected.has(route.id);
        const start = points[0]!;
        return (
          <Group key={route.id} listening={false}>
            {isSelected && (
              <Line points={flat(points)} closed={route.closed} stroke={canvasTheme.selection} strokeWidth={8} opacity={0.45} lineCap="round" lineJoin="round" />
            )}
            <Line
              points={flat(points)}
              closed={route.closed}
              stroke={route.color}
              strokeWidth={isSelected ? ROUTE_WIDTH + 0.75 : ROUTE_WIDTH}
              dash={LINE_DASH[route.style]}
              lineCap="round"
              lineJoin="round"
            />
            {route.arrow &&
              arrowChevrons(segments).map((chevron, i) => (
                <Line key={i} points={chevron} stroke={route.color} strokeWidth={2} lineCap="round" lineJoin="round" />
              ))}
            <Circle x={start.x} y={start.y} radius={START_DOT_RADIUS} fill={route.color} stroke={canvasTheme.background} strokeWidth={1} />
            {route.name && <Pill at={{ x: start.x, y: start.y - 14 }} text={route.name} color={route.color} />}
          </Group>
        );
      })}
      {handles && (
        <Group listening={false}>
          {handles.inserts.map(({ index, point }) => (
            <Group key={`insert-${index}`} x={point.x} y={point.y}>
              <Circle radius={ROUTE_POINT_RADIUS - 0.5} fill={canvasTheme.background} stroke={canvasTheme.selection} strokeWidth={1.25} />
              <Line points={[-2, 0, 2, 0]} stroke={canvasTheme.selection} strokeWidth={1.25} />
              <Line points={[0, -2, 0, 2]} stroke={canvasTheme.selection} strokeWidth={1.25} />
            </Group>
          ))}
          {handles.points.map(({ index, point }) => (
            <Circle
              key={`point-${index}`}
              x={point.x}
              y={point.y}
              radius={ROUTE_POINT_RADIUS}
              fill={index === 0 ? canvasTheme.selection : canvasTheme.handleFill}
              stroke={canvasTheme.selection}
              strokeWidth={1.5}
            />
          ))}
        </Group>
      )}
    </>
  );
}

/** The route being drawn: placed points, and a dashed rubber band to the pointer. */
export function RouteDraftLine({ draft, viewport, color }: { draft: RouteDraft; viewport: Viewport; color: string }) {
  const points = draft.points.map((p) => worldToScreen(viewport, p));
  const last = points[points.length - 1];
  const pointer = draft.pointer ? worldToScreen(viewport, draft.pointer) : null;
  return (
    <Group listening={false}>
      {points.length >= 2 && <Line points={flat(points)} stroke={color} strokeWidth={ROUTE_WIDTH} lineCap="round" lineJoin="round" />}
      {last && pointer && <Line points={[last.x, last.y, pointer.x, pointer.y]} stroke={color} strokeWidth={1.5} dash={[6, 4]} opacity={0.8} />}
      {points.map((p, i) => (
        <Circle
          key={i}
          x={p.x}
          y={p.y}
          radius={i === 0 && points.length >= 3 ? ROUTE_POINT_RADIUS + 1.5 : 3}
          fill={i === 0 ? color : canvasTheme.handleFill}
          stroke={color}
          strokeWidth={1.25}
        />
      ))}
    </Group>
  );
}

/** Measure tool line with its distance; the part behind a sight blocker turns red. */
export function MeasureLine({ measurement, result, viewport, label }: { measurement: Measurement; result: MeasureResult; viewport: Viewport; label: string }) {
  const a = worldToScreen(viewport, measurement.from);
  const b = worldToScreen(viewport, measurement.to);
  const blocked = result.sight && !result.sight.clear && result.sight.blockedAt ? worldToScreen(viewport, result.sight.blockedAt) : null;
  const freeColor = result.sight ? canvasTheme.sightClear : canvasTheme.measure;
  return (
    <Group listening={false}>
      <Line points={[a.x, a.y, (blocked ?? b).x, (blocked ?? b).y]} stroke={freeColor} strokeWidth={2} />
      {blocked && (
        <>
          <Line points={[blocked.x, blocked.y, b.x, b.y]} stroke={canvasTheme.sightBlocked} strokeWidth={2} dash={[6, 4]} />
          <Line points={[blocked.x - 5, blocked.y - 5, blocked.x + 5, blocked.y + 5]} stroke={canvasTheme.sightBlocked} strokeWidth={2} />
          <Line points={[blocked.x - 5, blocked.y + 5, blocked.x + 5, blocked.y - 5]} stroke={canvasTheme.sightBlocked} strokeWidth={2} />
        </>
      )}
      <Circle x={a.x} y={a.y} radius={3.5} fill={freeColor} />
      <Circle x={b.x} y={b.y} radius={3.5} fill={blocked ? canvasTheme.sightBlocked : freeColor} />
      <Pill at={{ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 12 }} text={label} color={freeColor} />
    </Group>
  );
}

/** The symmetry axis across the canvas (a point marker for point symmetry). */
export function SymmetryAxis({ mode, at, width, height }: { mode: 'vertical' | 'horizontal' | 'point'; at: Point; width: number; height: number }) {
  const color = canvasTheme.symmetry;
  if (mode === 'vertical') return <Line points={[at.x, 0, at.x, height]} stroke={color} strokeWidth={1.25} dash={[10, 5, 2, 5]} opacity={0.85} listening={false} />;
  if (mode === 'horizontal') return <Line points={[0, at.y, width, at.y]} stroke={color} strokeWidth={1.25} dash={[10, 5, 2, 5]} opacity={0.85} listening={false} />;
  return (
    <Group x={at.x} y={at.y} listening={false}>
      <Circle radius={9} stroke={color} strokeWidth={1.25} dash={[3, 3]} />
      <Line points={[-14, 0, 14, 0]} stroke={color} strokeWidth={1.25} />
      <Line points={[0, -14, 0, 14]} stroke={color} strokeWidth={1.25} />
    </Group>
  );
}
