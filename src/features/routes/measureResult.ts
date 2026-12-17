import { distance, sightLine, type SightResult } from '@/core/geometry/measure';
import type { MapObject, Project } from '@/core/model/schema';
import type { Measurement } from '@/features/canvas/useCanvasInteraction';

export interface MeasureResult {
  /** Straight distance, map units. */
  length: number;
  dx: number;
  dy: number;
  /** Sight check against objects whose type blocks sight; null when the floor has none. */
  sight: SightResult<MapObject> | null;
}

/** Objects on a floor whose type blocks sight (walls, cover...). */
export function sightBlockers(project: Project, floorId: string): MapObject[] {
  const blocking = new Set(project.objectTypes.filter((t) => t.blocksSight).map((t) => t.id));
  return project.objects.filter((o) => o.floorId === floorId && o.typeId !== undefined && blocking.has(o.typeId));
}

export function measure(project: Project, floorId: string, m: Measurement): MeasureResult {
  const blockers = sightBlockers(project, floorId);
  return {
    length: distance(m.from, m.to),
    dx: Math.abs(m.to.x - m.from.x),
    dy: Math.abs(m.to.y - m.from.y),
    sight: blockers.length === 0 ? null : sightLine(m.from, m.to, blockers),
  };
}
