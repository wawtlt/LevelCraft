import { rectContainsPoint, toWorld, type RotatedRect } from './transform';
import type { Point } from './types';

/**
 * Point where the ray from the rectangle's center towards `target` leaves the rectangle
 * (rotation respected). Returns the center when the target is the center itself.
 */
export function rectEdgePoint(rect: RotatedRect, target: Point): Point {
  const rad = (-rect.rotation * Math.PI) / 180;
  const dx = target.x - rect.x;
  const dy = target.y - rect.y;
  // Direction in the rectangle's local frame.
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
  if (lx === 0 && ly === 0) return { x: rect.x, y: rect.y };
  const tx = lx === 0 ? Infinity : rect.width / 2 / Math.abs(lx);
  const ty = ly === 0 ? Infinity : rect.height / 2 / Math.abs(ly);
  const t = Math.min(tx, ty);
  return toWorld(rect, { x: lx * t, y: ly * t });
}

/**
 * The visible part of a line between two rectangles: from edge to edge, so arrowheads touch
 * the boxes. Overlapping rectangles fall back to center-to-center.
 */
export function linkSegment(a: RotatedRect, b: RotatedRect): { start: Point; end: Point } {
  const ca = { x: a.x, y: a.y };
  const cb = { x: b.x, y: b.y };
  if (rectContainsPoint(a, cb) || rectContainsPoint(b, ca)) return { start: ca, end: cb };
  return { start: rectEdgePoint(a, cb), end: rectEdgePoint(b, ca) };
}

/** Shortest distance from a point to a segment. */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Rough text width in em: CJK and full-width characters count 1, others about 0.55. */
export function textWidthEm(text: string): number {
  let width = 0;
  for (const ch of text) width += /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/.test(ch) ? 1 : 0.55;
  return width;
}

/**
 * Breaks text into lines no wider than `maxEm` (estimated with textWidthEm). Breaks at spaces
 * where possible, anywhere inside long words and CJK text. Keeps explicit line breaks.
 */
export function wrapText(text: string, maxEm: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = '';
    for (const token of paragraph.split(/(\s+)/)) {
      if (token === '') continue;
      if (textWidthEm(line + token) <= maxEm) {
        line += token;
        continue;
      }
      if (/^\s+$/.test(token)) {
        lines.push(line);
        line = '';
        continue;
      }
      if (line.trim() !== '' && textWidthEm(token) <= maxEm) {
        lines.push(line.trimEnd());
        line = token;
        continue;
      }
      for (const ch of token) {
        if (textWidthEm(line + ch) > maxEm && line !== '') {
          lines.push(line.trimEnd());
          line = '';
        }
        line += ch;
      }
    }
    lines.push(line.trimEnd());
  }
  return lines;
}
