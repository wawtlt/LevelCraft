import type { Connection, ConnectionStop, Floor } from './schema';

export const CONNECTION_KINDS = ['stairs', 'elevator', 'ladder', 'ramp', 'drop', 'warp'] as const;
export type ConnectionKind = (typeof CONNECTION_KINDS)[number];

export interface ConnectionRule {
  /** More than two stops allowed (elevator shafts). */
  multiStop: boolean;
  /** Stops may be on the same floor. */
  sameFloor: boolean;
  /**
   * 'both': always two-way. 'oneWay': always one-way (stops[0] → stops[1]).
   * 'either': the user chooses.
   */
  direction: 'both' | 'oneWay' | 'either';
  /** The second stop must be on a lower floor than the first. */
  downwardOnly: boolean;
}

export const CONNECTION_RULES: Record<ConnectionKind, ConnectionRule> = {
  stairs: { multiStop: false, sameFloor: false, direction: 'both', downwardOnly: false },
  elevator: { multiStop: true, sameFloor: false, direction: 'both', downwardOnly: false },
  ladder: { multiStop: false, sameFloor: false, direction: 'both', downwardOnly: false },
  ramp: { multiStop: false, sameFloor: false, direction: 'both', downwardOnly: false },
  drop: { multiStop: false, sameFloor: false, direction: 'oneWay', downwardOnly: true },
  warp: { multiStop: false, sameFloor: true, direction: 'either', downwardOnly: false },
};

/** The oneWay value a new connection of this kind gets (user choice only matters for 'either'). */
export function resolveOneWay(kind: ConnectionKind, requested: boolean): boolean {
  const { direction } = CONNECTION_RULES[kind];
  return direction === 'either' ? requested : direction === 'oneWay';
}

/**
 * Checks a connection against the floors it refers to. Returns human-readable problems
 * (empty = valid). Used by the schema and by every connection operation.
 */
export function validateConnection(floors: readonly Floor[], connection: Connection): string[] {
  const problems: string[] = [];
  const rule = CONNECTION_RULES[connection.kind];
  const levels = new Map(floors.map((f) => [f.id, f.level]));
  const { stops } = connection;

  stops.forEach((stop, i) => {
    if (!levels.has(stop.floorId)) problems.push(`stop ${i} refers to unknown floor "${stop.floorId}"`);
  });
  if (stops.length < 2) problems.push('needs at least two stops');
  if (!rule.multiStop && stops.length > 2) problems.push(`${connection.kind} connects exactly two stops`);
  if (!rule.sameFloor && new Set(stops.map((s) => s.floorId)).size !== stops.length) {
    problems.push(`${connection.kind} stops must be on different floors`);
  }
  if (rule.direction === 'both' && connection.oneWay) problems.push(`${connection.kind} is always two-way`);
  if (rule.direction === 'oneWay' && !connection.oneWay) problems.push(`${connection.kind} is always one-way`);
  if (rule.downwardOnly && stops.length === 2) {
    const from = levels.get(stops[0]!.floorId);
    const to = levels.get(stops[1]!.floorId);
    if (from !== undefined && to !== undefined && !(from > to)) problems.push(`${connection.kind} must go downwards`);
  }
  return problems;
}

/**
 * Floors where the next stop of a connection being built may go.
 * `stops` are the stops placed so far (at least one).
 */
export function allowedNextFloors(floors: readonly Floor[], kind: ConnectionKind, stops: readonly ConnectionStop[]): Floor[] {
  const rule = CONNECTION_RULES[kind];
  const first = stops[0];
  if (!first) return [];
  if (!rule.multiStop && stops.length >= 2) return [];

  const used = new Set(stops.map((s) => s.floorId));
  const firstLevel = floors.find((f) => f.id === first.floorId)?.level;
  return floors.filter((floor) => {
    if (!rule.sameFloor && used.has(floor.id)) return false;
    if (rule.downwardOnly && (firstLevel === undefined || !(floor.level < firstLevel))) return false;
    return true;
  });
}
