import { Arrow, Circle, Group, Label, Line, Tag, Text } from 'react-konva';
import { textWidthEm } from '@/core/geometry/linkGeometry';
import { toWorld } from '@/core/geometry/transform';
import type { Point } from '@/core/geometry/types';
import { worldToScreen, type Viewport } from '@/core/geometry/viewport';
import { linkEndInfo } from '@/core/model/notes';
import type { Link, Project } from '@/core/model/schema';
import type { LinkDraft } from '@/features/canvas/useCanvasInteraction';
import { FAR_END_RADIUS } from '@/features/selection/hitTest';
import { canvasTheme } from '@/styles/theme';
import type { LinkLayout } from './linkLayout';
import { LINE_DASH, LINK_FONT as FONT, LINK_LABEL_FONT as LABEL_FONT, MIN_LABELED_LENGTH } from './linkStyle';

interface LinkLinesProps {
  project: Project;
  layouts: readonly LinkLayout[];
  viewport: Viewport;
  /** Selected link ids. */
  selected: ReadonlySet<string>;
  /** Links to draw at full strength; null = all (nothing selected). */
  highlighted: ReadonlySet<string> | null;
  typeLabel: (link: Link) => string;
  floorName: (floorId: string) => string;
  draft: LinkDraft | null;
}

function Pill({ at, text, color }: { at: Point; text: string; color: string }) {
  const width = textWidthEm(text) * LABEL_FONT + 8;
  return (
    <Label x={at.x - width / 2} y={at.y - (LABEL_FONT + 6) / 2} listening={false}>
      <Tag fill={canvasTheme.background} stroke={color} strokeWidth={1} cornerRadius={4} opacity={0.92} />
      <Text text={text} fontSize={LABEL_FONT} fontFamily={FONT} fill={color} padding={3} />
    </Label>
  );
}

/**
 * Link lines of the active floor in screen space (constant width and arrowheads at any zoom).
 * Lines to items on other floors are faded and end in a marker that names the item; clicking
 * the marker focuses it. When something is selected, unrelated lines fade so related ones
 * stand out.
 */
export function LinkLines({ project, layouts, viewport, selected, highlighted, typeLabel, floorName, draft }: LinkLinesProps) {
  const screen = (p: Point) => worldToScreen(viewport, p);
  return (
    <>
      {layouts.map(({ link, start, end, far }) => {
        const a = screen(start);
        const b = screen(end);
        const points = [a.x, a.y, b.x, b.y];
        const isSelected = selected.has(link.id);
        const strong = highlighted === null || highlighted.has(link.id);
        const opacity = (strong ? 1 : 0.25) * (far ? 0.65 : 1);
        const dash = LINE_DASH[link.style];
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        const label = link.label || typeLabel(link);
        const farPoint = far ? (far.at === 'to' ? b : a) : null;
        return (
          <Group key={link.id} opacity={opacity} listening={false}>
            {isSelected && <Line points={points} stroke={canvasTheme.selection} strokeWidth={7} opacity={0.45} lineCap="round" />}
            {link.arrow ? (
              <Arrow points={points} stroke={link.color} fill={link.color} strokeWidth={isSelected ? 2.5 : 1.75} pointerLength={9} pointerWidth={8} dash={dash} />
            ) : (
              <Line points={points} stroke={link.color} strokeWidth={isSelected ? 2.5 : 1.75} dash={dash} lineCap="round" />
            )}
            {length >= MIN_LABELED_LENGTH && <Pill at={{ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }} text={label} color={link.color} />}
            {far && farPoint && (
              <>
                <Circle x={farPoint.x} y={farPoint.y} radius={FAR_END_RADIUS} fill={canvasTheme.background} stroke={link.color} strokeWidth={1.5} dash={[2, 2]} />
                <Text
                  x={farPoint.x + FAR_END_RADIUS + 4}
                  y={farPoint.y - LABEL_FONT / 2}
                  text={`${far.info.name} (${floorName(far.info.floorId)})`}
                  fontSize={LABEL_FONT}
                  fontFamily={FONT}
                  fill={link.color}
                />
              </>
            )}
          </Group>
        );
      })}
      {draft && <DraftLine project={project} draft={draft} viewport={viewport} />}
    </>
  );
}

function DraftLine({ project, draft, viewport }: { project: Project; draft: LinkDraft; viewport: Viewport }) {
  const from = linkEndInfo(project, draft.from);
  if (!from) return null;
  const target = draft.target ? linkEndInfo(project, draft.target) : null;
  const a = worldToScreen(viewport, from.rect);
  const b = worldToScreen(viewport, target ? target.rect : draft.to);
  const outline = (rect: NonNullable<typeof target>['rect']) =>
    [
      { x: -rect.width / 2, y: -rect.height / 2 },
      { x: rect.width / 2, y: -rect.height / 2 },
      { x: rect.width / 2, y: rect.height / 2 },
      { x: -rect.width / 2, y: rect.height / 2 },
    ].flatMap((corner) => {
      const p = worldToScreen(viewport, toWorld(rect, corner));
      return [p.x, p.y];
    });
  return (
    <Group listening={false}>
      <Line points={outline(from.rect)} closed stroke={canvasTheme.draftStroke} strokeWidth={1.5} dash={[4, 3]} />
      {target && <Line points={outline(target.rect)} closed stroke={canvasTheme.selection} strokeWidth={2} />}
      <Arrow points={[a.x, a.y, b.x, b.y]} stroke={canvasTheme.draftStroke} fill={canvasTheme.draftStroke} strokeWidth={1.5} pointerLength={8} pointerWidth={7} dash={[6, 4]} />
    </Group>
  );
}
