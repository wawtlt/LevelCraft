/**
 * Next default name like "Rectangle 3": one more than the highest "<label> <n>" in use.
 * Names are user data; this only proposes a default.
 */
export function nextObjectName(label: string, existingNames: readonly string[]): string {
  const prefix = `${label} `;
  let max = 0;
  for (const name of existingNames) {
    if (!name.startsWith(prefix)) continue;
    const rest = name.slice(prefix.length);
    if (/^\d+$/.test(rest)) max = Math.max(max, Number(rest));
  }
  return `${prefix}${max + 1}`;
}
