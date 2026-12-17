import { clean } from '../geometry/transform';
import type { Point } from '../geometry/types';
import { polygonArea, polylineLength } from '../geometry/measure';
import { createId, type IdGenerator } from './project';
import { RouteSchema, type LineStyle, type MapObject, type Project, type Route, type RouteKind, type Units } from './schema';

/**
 * Routes: paths drawn on a floor (player / enemy routes, patrol loops, racing lines).
 * Pure functions; invalid results throw RouteError so the document never holds bad data.
 */

export class RouteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RouteError';
  }
}

/** Default look per route kind (the kind is only a label plus these defaults). */
export const ROUTE_KIND_DEFAULTS: Record<RouteKind, { color: string; style: LineStyle; arrow: boolean; closed: boolean }> = {
  player: { color: '#22c55e', style: 'solid', arrow: true, closed: false },
  enemy: { color: '#ef4444', style: 'dashed', arrow: true, closed: false },
  patrol: { color: '#f43f5e', style: 'dashed', arrow: true, closed: true },
  racingLine: { color: '#facc15', style: 'solid', arrow: true, closed: true },
  other: { color: '#a78bfa', style: 'solid', arrow: false, closed: false },
};

export type RouteInput = Partial<Omit<Route, 'id' | 'floorId' | 'points' | 'name'>> &
  Pick<Route, 'floorId' | 'points' | 'name'>;

export function createRoute(input: RouteInput, newId: IdGenerator = createId): Route {
  const kind = input.kind ?? 'player';
  const defaults = ROUTE_KIND_DEFAULTS[kind];
  return {
    id: newId(),
    floorId: input.floorId,
    name: input.name,
    kind,
    points: input.points.map((p) => ({ x: clean(p.x), y: clean(p.y) })),
    closed: input.closed ?? defaults.closed,
    color: input.color ?? defaults.color,
    style: input.style ?? defaults.style,
    arrow: input.arrow ?? defaults.arrow,
    description: input.description ?? '',
  };
}

function requireRoute(project: Project, routeId: string): Route {
  const route = project.routes.find((r) => r.id === routeId);
  if (!route) throw new RouteError(`Unknown route "${routeId}"`);
  return route;
}

function replaceRoute(project: Project, route: Route): Project {
  const result = RouteSchema.safeParse(route);
  if (!result.success) throw new RouteError(result.error.issues.map((i) => i.message).join('; '));
  return { ...project, routes: project.routes.map((r) => (r.id === route.id ? result.data : r)) };
}

export function addRoute(project: Project, route: Route): Project {
  if (!project.floors.some((f) => f.id === route.floorId)) throw new RouteError(`Unknown floor "${route.floorId}"`);
  if (project.routes.some((r) => r.id === route.id)) throw new RouteError(`Duplicate route "${route.id}"`);
  const result = RouteSchema.safeParse(route);
  if (!result.success) throw new RouteError(result.error.issues.map((i) => i.message).join('; '));
  return { ...project, routes: [...project.routes, result.data] };
}

export type RoutePatch = Partial<Pick<Route, 'name' | 'closed' | 'color' | 'style' | 'arrow' | 'description'>>;

export function updateRoute(project: Project, routeId: string, patch: RoutePatch): Project {
  return replaceRoute(project, { ...requireRoute(project, routeId), ...patch });
}

/**
 * Changes the kind. Look settings still at the old kind's defaults follow the new kind's
 * defaults; anything the user changed stays.
 */
export function changeRouteKind(project: Project, routeId: string, kind: RouteKind): Project {
  const route = requireRoute(project, routeId);
  const before = ROUTE_KIND_DEFAULTS[route.kind];
  const after = ROUTE_KIND_DEFAULTS[kind];
  return replaceRoute(project, {
    ...route,
    kind,
    color: route.color.toLowerCase() === before.color ? after.color : route.color,
    style: route.style === before.style ? after.style : route.style,
    arrow: route.arrow === before.arrow ? after.arrow : route.arrow,
  });
}

export function moveRoutePoint(project: Project, routeId: string, index: number, point: Point): Project {
  const route = requireRoute(project, routeId);
  if (!route.points[index]) throw new RouteError('Unknown route point');
  return replaceRoute(project, {
    ...route,
    points: route.points.map((p, i) => (i === index ? { x: clean(point.x), y: clean(point.y) } : p)),
  });
}

/** Inserts a point so that it becomes `points[index]`. */
export function insertRoutePoint(project: Project, routeId: string, index: number, point: Point): Project {
  const route = requireRoute(project, routeId);
  if (index < 0 || index > route.points.length) throw new RouteError('Invalid route point index');
  const points = [...route.points];
  points.splice(index, 0, { x: clean(point.x), y: clean(point.y) });
  return replaceRoute(project, { ...route, points });
}

/** Removes a point; a route always keeps at least two. */
export function removeRoutePoint(project: Project, routeId: string, index: number): Project {
  const route = requireRoute(project, routeId);
  if (route.points.length <= 2) throw new RouteError('A route needs at least two points');
  if (!route.points[index]) throw new RouteError('Unknown route point');
  return replaceRoute(project, { ...route, points: route.points.filter((_, i) => i !== index) });
}

export function reverseRoute(project: Project, routeId: string): Project {
  const route = requireRoute(project, routeId);
  return replaceRoute(project, { ...route, points: [...route.points].reverse() });
}

export function routesOnFloor(project: Project, floorId: string): Route[] {
  return project.routes.filter((r) => r.floorId === floorId);
}

/** The route's segments as point pairs (the closing segment included for closed routes). */
export function routeSegments(route: Pick<Route, 'points' | 'closed'>): Array<[Point, Point]> {
  const segments: Array<[Point, Point]> = [];
  for (let i = 1; i < route.points.length; i++) segments.push([route.points[i - 1]!, route.points[i]!]);
  if (route.closed && route.points.length > 2) segments.push([route.points[route.points.length - 1]!, route.points[0]!]);
  return segments;
}

/** Length in map units (a lap, for closed routes). */
export function routeLength(route: Pick<Route, 'points' | 'closed'>): number {
  return polylineLength(route.points, route.closed);
}

/** Enclosed area in map units² (closed routes with 3+ points), else null. */
export function routeArea(route: Pick<Route, 'points' | 'closed'>): number | null {
  return route.closed && route.points.length >= 3 ? polygonArea(route.points) : null;
}

/** Map units → the project's units. */
export const toUnits = (mapUnits: number, units: Units) => mapUnits * units.scale;
/** Map units² → the project's units². */
export const toSquareUnits = (mapUnits2: number, units: Units) => mapUnits2 * units.scale * units.scale;

/** Travel time in seconds over a distance in map units, or null when no speed is set. */
export function travelSeconds(mapUnits: number, units: Units): number | null {
  return units.speed > 0 ? toUnits(mapUnits, units) / units.speed : null;
}

/**
 * Orders objects for a route through them: by a shared numbered (sequence) field when all
 * objects have one (checkpoints 1, 2, 3...), else by name with numbers compared as numbers.
 */
export function orderForRoute(project: Project, objects: readonly MapObject[]): MapObject[] {
  const sequenceValue = (object: MapObject): number | null => {
    const type = project.objectTypes.find((t) => t.id === object.typeId);
    const field = type?.fields.find((f) => f.sequence);
    const value = field ? object.properties[field.key] : undefined;
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  };
  const values = objects.map(sequenceValue);
  if (values.every((v) => v !== null)) {
    return objects
      .map((object, i) => ({ object, value: values[i]! }))
      .sort((a, b) => a.value - b.value)
      .map((e) => e.object);
  }
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  return [...objects].sort((a, b) => collator.compare(a.name, b.name));
}

/**
 * A route through the centers of objects (all on one floor), in route order. Racing
 * checkpoints make a closed racing line; anything else an open player route.
 */
export function routeThroughObjects(
  project: Project,
  objectIds: readonly string[],
  name: string,
  newId: IdGenerator = createId,
): Route {
  const objects = project.objects.filter((o) => objectIds.includes(o.id));
  if (objects.length < 2) throw new RouteError('A route needs at least two objects');
  const floorId = objects[0]!.floorId;
  if (objects.some((o) => o.floorId !== floorId)) throw new RouteError('Objects must be on one floor');
  const racing = objects.every((o) => project.objectTypes.find((t) => t.id === o.typeId)?.source.startsWith('racing.'));
  return createRoute(
    {
      floorId,
      name,
      kind: racing ? 'racingLine' : 'player',
      points: orderForRoute(project, objects).map((o) => ({ x: o.x, y: o.y })),
    },
    newId,
  );
}
