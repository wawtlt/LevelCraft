import { Circle, Ellipse, Group, Line, Path, Rect, Text } from 'react-konva';
import type { MapObject, ObjectType } from '@/core/model/schema';
import { withAlpha } from '@/lib/format';
import { canvasTheme } from '@/styles/theme';
import { mapIconPath } from './mapIcons';
import {
  BADGE_FONT_PX,
  ICON_STROKE_PX,
  iconSize,
  MARKER_ICON_COLOR,
  sequenceBadge,
  SHAPE_FILL_ALPHA,
  ZONE_DASH_PX,
} from './typeStyle';

interface ObjectShapeProps {
  object: MapObject;
  type: ObjectType | undefined;
  /** Screen pixels per map unit (keeps strokes, dashes and badges readable at any zoom). */
  scale: number;
  /** A picture is drawn under the shape: outline only. */
  outlineOnly: boolean;
}

/**
 * An object on the canvas, in map units (inside the world layer). Plain objects are boxes;
 * typed objects are drawn by their type's shape (box, dashed area, round marker) with its
 * icon and, for sequence fields, their number. Hit testing stays the object's box.
 */
export function ObjectShape({ object, type, scale, outlineOnly }: ObjectShapeProps) {
  const shape = type?.shape ?? 'box';
  const color = object.fill;
  const fill = outlineOnly ? undefined : withAlpha(color, SHAPE_FILL_ALPHA[shape]);
  const frame = { x: object.x, y: object.y, rotation: object.rotation };
  const halfW = object.width / 2;
  const halfH = object.height / 2;

  const iconPath = type ? mapIconPath(type.icon) : null;
  const size = iconPath ? iconSize(object, shape, scale) : 0;
  const badge = sequenceBadge(object, type);

  return (
    <>
      <Group {...frame} listening={false}>
        {shape === 'marker' ? (
          <>
            <Ellipse
              radiusX={halfW}
              radiusY={halfH}
              fill={fill}
              stroke={color}
              strokeWidth={1.5}
              strokeScaleEnabled={false}
              perfectDrawEnabled={false}
            />
            {/* Facing: a notch at the marker's "front" (up before rotation). */}
            <Line
              points={[-halfW * 0.28, -halfH * 0.86, 0, -halfH * 1.22, halfW * 0.28, -halfH * 0.86]}
              closed
              fill={color}
              perfectDrawEnabled={false}
            />
          </>
        ) : (
          <Rect
            x={-halfW}
            y={-halfH}
            width={object.width}
            height={object.height}
            fill={fill}
            stroke={color}
            strokeWidth={shape === 'zone' ? 1.5 : 1}
            strokeScaleEnabled={false}
            // strokeScaleEnabled=false strokes in screen space: the dash is in pixels.
            dash={shape === 'zone' ? [...ZONE_DASH_PX] : undefined}
            perfectDrawEnabled={false}
          />
        )}
      </Group>
      {size > 0 && iconPath && (
        // Icons stay upright, centered on the object.
        <Path
          data={iconPath}
          x={object.x - size / 2}
          y={object.y - size / 2}
          scaleX={size / 24}
          scaleY={size / 24}
          stroke={shape === 'marker' ? MARKER_ICON_COLOR : color}
          strokeWidth={ICON_STROKE_PX}
          strokeScaleEnabled={false}
          lineCap="round"
          lineJoin="round"
          listening={false}
          perfectDrawEnabled={false}
        />
      )}
      {badge !== null && (
        <Group x={object.x + halfW} y={object.y - halfH} listening={false}>
          <Circle radius={(BADGE_FONT_PX * 0.85) / scale} fill={canvasTheme.background} stroke={color} strokeWidth={1} strokeScaleEnabled={false} />
          <Text
            text={badge}
            fontSize={BADGE_FONT_PX / scale}
            fontStyle="bold"
            fill={color}
            width={(BADGE_FONT_PX * 3) / scale}
            offsetX={(BADGE_FONT_PX * 1.5) / scale}
            offsetY={(BADGE_FONT_PX * 0.5) / scale}
            align="center"
          />
        </Group>
      )}
    </>
  );
}
