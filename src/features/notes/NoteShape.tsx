import { Group, Rect, Text } from 'react-konva';
import { NOTE_TITLE_HEIGHT, noteRect } from '@/core/model/notes';
import type { Note } from '@/core/model/schema';
import { withAlpha } from '@/lib/format';
import { canvasTheme } from '@/styles/theme';
import {
  categoryWidth,
  NOTE_BODY_FONT,
  NOTE_BODY_LINE_HEIGHT,
  NOTE_CATEGORY_FONT,
  NOTE_FONT,
  NOTE_PADDING,
  NOTE_RADIUS,
  NOTE_TITLE_FONT,
} from './noteStyle';

/** One note on the canvas (world layer, map units). */
export function NoteShape({ note, selected }: { note: Note; selected: boolean }) {
  const rect = noteRect(note);
  const height = rect.height;
  const bar = Math.min(NOTE_TITLE_HEIGHT, height);
  const catWidth = categoryWidth(note);
  const titleX = NOTE_TITLE_HEIGHT * 0.8;
  return (
    <Group x={note.x - note.width / 2} y={note.y - note.height / 2} listening={false}>
      <Rect width={note.width} height={height} fill={canvasTheme.noteBackground} cornerRadius={NOTE_RADIUS} perfectDrawEnabled={false} />
      <Rect
        width={note.width}
        height={height}
        fill={withAlpha(note.color, 0.1)}
        stroke={note.color}
        strokeWidth={1}
        strokeScaleEnabled={false}
        cornerRadius={NOTE_RADIUS}
        perfectDrawEnabled={false}
      />
      <Rect
        width={note.width}
        height={bar}
        fill={withAlpha(note.color, 0.32)}
        cornerRadius={note.collapsed ? NOTE_RADIUS : [NOTE_RADIUS, NOTE_RADIUS, 0, 0]}
        perfectDrawEnabled={false}
      />
      <Text
        x={NOTE_PADDING * 0.6}
        y={(bar - NOTE_TITLE_FONT) / 2}
        text={note.collapsed ? '▸' : '▾'}
        fontSize={NOTE_TITLE_FONT}
        fill={note.color}
        fontFamily={NOTE_FONT}
      />
      <Text
        x={titleX}
        y={(bar - NOTE_TITLE_FONT) / 2}
        width={Math.max(0.1, note.width - titleX - NOTE_PADDING - catWidth)}
        height={NOTE_TITLE_FONT * 1.2}
        text={note.title}
        fontSize={NOTE_TITLE_FONT}
        fontStyle="bold"
        fontFamily={NOTE_FONT}
        fill={canvasTheme.noteText}
        wrap="none"
        ellipsis
      />
      {catWidth > 0 && (
        <Text
          x={note.width - NOTE_PADDING - catWidth}
          y={(bar - NOTE_CATEGORY_FONT) / 2}
          width={catWidth}
          text={note.category}
          align="right"
          fontSize={NOTE_CATEGORY_FONT}
          fontFamily={NOTE_FONT}
          fill={note.color}
          wrap="none"
          ellipsis
        />
      )}
      {!note.collapsed && note.body !== '' && (
        <Text
          x={NOTE_PADDING}
          y={bar + NOTE_PADDING}
          width={Math.max(0.1, note.width - NOTE_PADDING * 2)}
          height={Math.max(0.1, height - bar - NOTE_PADDING * 2)}
          text={note.body}
          fontSize={NOTE_BODY_FONT}
          lineHeight={NOTE_BODY_LINE_HEIGHT}
          fontFamily={NOTE_FONT}
          fill={canvasTheme.noteBody}
          wrap="word"
          ellipsis
        />
      )}
      {selected && (
        <Rect
          width={note.width}
          height={height}
          stroke={canvasTheme.selection}
          strokeWidth={2}
          strokeScaleEnabled={false}
          cornerRadius={NOTE_RADIUS}
        />
      )}
    </Group>
  );
}
