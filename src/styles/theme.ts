/**
 * Colors used inside the Konva canvas (Konva cannot read CSS variables).
 * Keep in sync with the @theme tokens in ./index.css.
 */
export const canvasTheme = {
  background: '#0f1116',
  gridMinor: '#1a1e26',
  gridMajor: '#262c38',
  gridOrigin: '#3b4a66',
  objectFillAlpha: 0.28,
  draftStroke: '#7aa9ff',
  draftFill: '#4c8dff1f',
  /** Selection outline and handles: --color-accent. */
  selection: '#4c8dff',
  handleFill: '#e4e7ec',
  marqueeFill: '#4c8dff1a',
  /** Notes: opaque card behind the note's tint, title and body text. */
  noteBackground: '#171b23',
  noteText: '#e4e7ec',
  noteBody: '#c3cad5',
  /** Symmetry axis and objects without a mirrored counterpart. */
  symmetry: '#e879f9',
  asymmetric: '#fb923c',
  /** Measure tool: free and blocked parts of a sight line. */
  measure: '#7aa9ff',
  sightClear: '#22c55e',
  sightBlocked: '#ef4444',
} as const;
