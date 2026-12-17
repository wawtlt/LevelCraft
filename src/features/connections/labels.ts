import type { Connection } from '@/core/model/schema';

/**
 * Short label shown next to a connection stop: where you can go from here.
 *   two-way:  "↔ 2F"  (elevator: "↔ B1F, 2F, RF")
 *   one-way:  "→ B1F" at the start, "← 2F" at the end
 */
export function stopLabel(connection: Connection, stopIndex: number, floorNames: ReadonlyMap<string, string>): string {
  const name = (floorId: string | undefined) => (floorId ? (floorNames.get(floorId) ?? '?') : '?');
  if (connection.oneWay) {
    return stopIndex === 0 ? `→ ${name(connection.stops[1]?.floorId)}` : `← ${name(connection.stops[0]?.floorId)}`;
  }
  const others = connection.stops.filter((_, i) => i !== stopIndex).map((s) => name(s.floorId));
  return `↔ ${others.join(', ')}`;
}

/** Summary of all floors a connection touches, for lists: "1F ↔ 2F", "2F → B1F", "B1F ↔ 1F ↔ RF". */
export function routeSummary(connection: Connection, floorNames: ReadonlyMap<string, string>): string {
  const names = connection.stops.map((s) => floorNames.get(s.floorId) ?? '?');
  return names.join(connection.oneWay ? ' → ' : ' ↔ ');
}
