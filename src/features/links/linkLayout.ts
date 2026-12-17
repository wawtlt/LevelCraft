import { linkSegment } from '@/core/geometry/linkGeometry';
import type { Point } from '@/core/geometry/types';
import { linkEndInfo, type LinkEndInfo } from '@/core/model/notes';
import type { Link, LinkEnd, Project } from '@/core/model/schema';

/**
 * Where each link line of a floor is drawn, in world coordinates. Both ends on the floor:
 * edge to edge. One end on another floor: towards that item's position (all floors share
 * one coordinate system), ending in a "far end" marker that names it.
 */
export interface LinkLayout {
  link: Link;
  start: Point;
  end: Point;
  /** Set when the other end is on another floor. */
  far: { end: LinkEnd; info: LinkEndInfo; at: 'from' | 'to' } | null;
}

export function layoutLinks(project: Project, floorId: string): LinkLayout[] {
  const layouts: LinkLayout[] = [];
  for (const link of project.links) {
    const from = linkEndInfo(project, link.from);
    const to = linkEndInfo(project, link.to);
    if (!from || !to) continue;
    const fromHere = from.floorId === floorId;
    const toHere = to.floorId === floorId;
    if (!fromHere && !toHere) continue;
    const { start, end } = linkSegment(from.rect, to.rect);
    layouts.push({
      link,
      start,
      end,
      far: fromHere && toHere ? null : fromHere ? { end: link.to, info: to, at: 'to' } : { end: link.from, info: from, at: 'from' },
    });
  }
  return layouts;
}

/** Links touching any of the given items (to highlight them). */
export function linkTouches(link: Link, objectIds: ReadonlySet<string>, noteIds: ReadonlySet<string>): boolean {
  const touches = (end: LinkEnd) => (end.kind === 'object' ? objectIds : noteIds).has(end.id);
  return touches(link.from) || touches(link.to);
}
