import { textWidthEm } from '@/core/geometry/linkGeometry';
import type { Note } from '@/core/model/schema';

/** Note typography in map units (notes scale with the map). Shared by canvas and export. */
export const NOTE_FONT = 'Inter, "Segoe UI", "Noto Sans JP", sans-serif';
export const NOTE_TITLE_FONT = 0.36;
export const NOTE_BODY_FONT = 0.3;
export const NOTE_CATEGORY_FONT = 0.26;
export const NOTE_PADDING = 0.2;
export const NOTE_RADIUS = 0.12;
export const NOTE_BODY_LINE_HEIGHT = 1.35;

/** Width given to the category label in the title bar (at most 40 % of the note). */
export function categoryWidth(note: Note): number {
  if (!note.category) return 0;
  return Math.min(note.width * 0.4, textWidthEm(note.category) * NOTE_CATEGORY_FONT + 0.1);
}
