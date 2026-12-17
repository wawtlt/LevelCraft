import type { LineStyle } from '@/core/model/schema';

/** Dash pattern of each line style, in screen pixels (export divides by pixels per unit). */
export const LINE_DASH: Record<LineStyle, number[] | undefined> = {
  solid: undefined,
  dashed: [8, 5],
  dotted: [1.5, 4],
};

/** Link labels and far-end names, screen pixels. */
export const LINK_LABEL_FONT = 10.5;
export const LINK_FONT = 'Inter, "Segoe UI", "Noto Sans JP", sans-serif';
/** Lines shorter than this (screen px) get no label, so short links stay readable. */
export const MIN_LABELED_LENGTH = 70;
