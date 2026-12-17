export type GridLineKind = 'minor' | 'major' | 'origin';

export interface GridLine {
  /** Screen-space position in pixels (x for vertical lines, y for horizontal lines). */
  position: number;
  kind: GridLineKind;
}

export interface GridParams {
  /** Visible area in screen pixels. */
  width: number;
  height: number;
  /** Screen position of the logical origin. */
  offsetX: number;
  offsetY: number;
  /** Screen pixels per logical unit. */
  scale: number;
  /** Logical units per grid cell. */
  cellSize: number;
  /** Every n-th line is a major line. Values < 2 disable major lines. */
  majorEvery: number;
  /** Lines closer than this (in pixels) are thinned out. Default 6. */
  minSpacing?: number;
}

export interface GridLines {
  vertical: GridLine[];
  horizontal: GridLine[];
}

const EMPTY: GridLines = { vertical: [], horizontal: [] };

function axisLines(
  length: number,
  offset: number,
  spacing: number,
  majorEvery: number,
  minSpacing: number,
): GridLine[] {
  // When zoomed out, skip cells in multiples of majorEvery so remaining lines stay aligned.
  const growth = majorEvery >= 2 ? majorEvery : 2;
  let stride = 1;
  while (spacing * stride < minSpacing) stride *= growth;

  const lines: GridLine[] = [];
  const first = Math.ceil(-offset / (spacing * stride)) * stride;
  for (let index = first; ; index += stride) {
    const position = offset + index * spacing;
    if (position > length) break;
    let kind: GridLineKind = 'minor';
    if (index === 0) kind = 'origin';
    else if (majorEvery >= 2 && index % (majorEvery * stride) === 0) kind = 'major';
    lines.push({ position, kind });
  }
  return lines;
}

/** Computes the grid lines visible in the viewport. Pure: no rendering, no DOM. */
export function computeGridLines(params: GridParams): GridLines {
  const { width, height, offsetX, offsetY, scale, cellSize, majorEvery } = params;
  const minSpacing = params.minSpacing ?? 6;
  const valid = [width, height, scale, cellSize, minSpacing].every((v) => Number.isFinite(v) && v > 0);
  if (!valid || !Number.isFinite(offsetX) || !Number.isFinite(offsetY)) return EMPTY;

  const spacing = cellSize * scale;
  return {
    vertical: axisLines(width, offsetX, spacing, majorEvery, minSpacing),
    horizontal: axisLines(height, offsetY, spacing, majorEvery, minSpacing),
  };
}
