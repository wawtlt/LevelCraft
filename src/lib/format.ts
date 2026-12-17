/** Formats a coordinate / size for display: at most `digits` decimals, no trailing zeros. */
export function formatNumber(value: number, digits = 3): string {
  const rounded = Number(value.toFixed(digits));
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

/** Appends an alpha channel to a #RRGGBB color. #RRGGBBAA input is returned unchanged. */
export function withAlpha(hex: string, alpha: number): string {
  if (hex.length !== 7) return hex;
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255);
  return `${hex}${a.toString(16).padStart(2, '0')}`;
}
