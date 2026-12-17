import type { ConnectionKind } from '@/core/model/connectionRules';

/**
 * Marker look per kind, shared by the canvas and the panel. The glyph is a language-neutral
 * single letter; the localized kind name is shown next to it in the UI.
 */
export const CONNECTION_STYLE: Record<ConnectionKind, { color: string; glyph: string }> = {
  stairs: { color: '#f5a524', glyph: 'S' },
  elevator: { color: '#a78bfa', glyph: 'E' },
  ladder: { color: '#34d399', glyph: 'L' },
  ramp: { color: '#38bdf8', glyph: 'R' },
  drop: { color: '#f87171', glyph: 'D' },
  warp: { color: '#e879f9', glyph: 'W' },
};

/** Marker radius in screen pixels (markers do not scale with zoom). */
export const MARKER_RADIUS = 9;
