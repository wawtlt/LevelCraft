import { describe, expect, it } from 'vitest';
import { polygonArea, polylineLength, segmentEntersRect, sightLine } from '../geometry/measure';
import { ensureKitType, type KitTypeText } from '../kits/kitTypes';
import { removeItems, translateItems } from './edit';
import { addFloor, duplicateFloor, removeFloor } from './floors';
import { setObjectsType } from './objectTypes';
import { addObject, createProject } from './project';
import {
  addRoute,
  changeRouteKind,
  createRoute,
  insertRoutePoint,
  moveRoutePoint,
  orderForRoute,
  removeRoutePoint,
  reverseRoute,
  routeArea,
  routeLength,
  routeThroughObjects,
  travelSeconds,
  updateRoute,
} from './routes';
import type { MapObject, Project } from './schema';
import { parseProject } from './schema';
import { deserializeProject, migrate, serializeProject } from './serialization';
import { mirrorCopy, mirrorPoint, mirrorRotation, unmatchedObjects } from './symmetry';

function counter(prefix = 'id') {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

const text: KitTypeText = {
  name: 'Checkpoint',
  category: 'Track',
  description: '',
  fieldLabel: (key) => key,
  optionLabel: (key) => key,
};

function setup() {
  const newId = counter();
  const project = createProject({ name: 'T', newId });
  const floorId = project.floors[0]!.id;
  const rect = (id: string, extra: Partial<MapObject> = {}): MapObject => ({
    id,
    floorId,
    kind: 'rect',
    name: id,
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    rotation: 0,
    fill: '#ffffff',
    properties: {},
    ...extra,
  });
  return { project, floorId, newId, rect };
}

describe('measurement geometry', () => {
  it('measures polylines, closed loops and polygon areas', () => {
    const square = [
      { x: 0, y: 0 },
      { x: 3, y: 0 },
      { x: 3, y: 4 },
      { x: 0, y: 4 },
    ];
    expect(polylineLength(square)).toBe(10);
    expect(polylineLength(square, true)).toBe(14);
    expect(polygonArea(square)).toBe(12);
    expect(polygonArea([...square].reverse())).toBe(12);
  });

  it('finds where a segment enters a rotated rectangle', () => {
    const wall = { x: 5, y: 0, width: 2, height: 4, rotation: 0 };
    expect(segmentEntersRect({ x: 0, y: 0 }, { x: 10, y: 0 }, wall)).toBeCloseTo(0.4);
    expect(segmentEntersRect({ x: 0, y: 5 }, { x: 10, y: 5 }, wall)).toBeNull();
    // Rotated 90°: now 4 wide, 2 tall → entered at x = 3.
    expect(segmentEntersRect({ x: 0, y: 0 }, { x: 10, y: 0 }, { ...wall, rotation: 90 })).toBeCloseTo(0.3);
    expect(segmentEntersRect({ x: 0, y: 0 }, { x: 2, y: 0 }, wall)).toBeNull();
  });

  it('reports the first blocker on a sight line and ignores blockers around an end', () => {
    const near = { id: 'near', x: 3, y: 0, width: 1, height: 1, rotation: 0 };
    const far = { id: 'far', x: 7, y: 0, width: 1, height: 1, rotation: 0 };
    const result = sightLine({ x: 0, y: 0 }, { x: 10, y: 0 }, [far, near]);
    expect(result.clear).toBe(false);
    expect(result.blocker?.id).toBe('near');
    expect(result.blockedAt).toEqual({ x: 2.5, y: 0 });
    expect(sightLine({ x: 0, y: 3 }, { x: 10, y: 3 }, [near, far]).clear).toBe(true);
    // Standing inside "near" does not block the view out of it.
    expect(sightLine({ x: 3, y: 0 }, { x: 5, y: 0 }, [near]).clear).toBe(true);
  });
});

describe('routes', () => {
  it('are created with kind defaults, validated and edited point by point', () => {
    const { project, floorId, newId } = setup();
    const route = createRoute({ floorId, name: 'Lap', kind: 'racingLine', points: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }] }, newId);
    expect(route).toMatchObject({ closed: true, arrow: true, color: '#facc15', style: 'solid' });
    let next = addRoute(project, route);
    expect(routeLength(next.routes[0]!)).toBe(12);
    expect(routeArea(next.routes[0]!)).toBe(6);

    next = moveRoutePoint(next, route.id, 1, { x: 8, y: 0 });
    next = insertRoutePoint(next, route.id, 1, { x: 2, y: -1 });
    expect(next.routes[0]!.points.map((p) => p.x)).toEqual([0, 2, 8, 4]);
    next = removeRoutePoint(next, route.id, 1);
    next = removeRoutePoint(next, route.id, 2);
    expect(() => removeRoutePoint(next, route.id, 0)).toThrow(/at least two/);
    next = reverseRoute(next, route.id);
    expect(next.routes[0]!.points).toEqual([{ x: 8, y: 0 }, { x: 0, y: 0 }]);
    expect(() => updateRoute(next, route.id, { color: 'red' })).toThrow();
    expect(parseProject(next).ok).toBe(true);
  });

  it('follow kind defaults only where the look was not changed', () => {
    const { project, floorId, newId } = setup();
    const route = createRoute({ floorId, name: 'R', kind: 'player', points: [{ x: 0, y: 0 }, { x: 1, y: 0 }] }, newId);
    let next = addRoute(project, route);
    next = updateRoute(next, route.id, { color: '#123456' });
    next = changeRouteKind(next, route.id, 'enemy');
    expect(next.routes[0]).toMatchObject({ kind: 'enemy', color: '#123456', style: 'dashed', arrow: true });
  });

  it('move, delete, copy with floors and survive save / load', () => {
    const { project, floorId, newId } = setup();
    const route = createRoute({ floorId, name: 'R', points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }, newId);
    let next = addRoute(project, route);
    next = translateItems(next, { objectIds: [], stops: [], routeIds: [route.id] }, 2, 0.5);
    expect(next.routes[0]!.points).toEqual([{ x: 2, y: 0.5 }, { x: 3, y: 1.5 }]);
    const copied = duplicateFloor(next, floorId, { copyName: (n) => `${n} copy`, newId });
    expect(copied.project.routes).toHaveLength(2);
    expect(copied.project.routes[1]!.floorId).toBe(copied.floor.id);
    const loaded = deserializeProject(serializeProject(copied.project));
    expect(loaded.ok && loaded.project.routes).toEqual(copied.project.routes);
    expect(removeItems(next, { objectIds: [], stops: [], routeIds: [route.id] }).routes).toEqual([]);
    const withUpper = addFloor(next, 'above', newId).project;
    expect(removeFloor(withUpper, floorId).routes).toEqual([]);
  });

  it('run through checkpoints in their numbered order and estimate travel time', () => {
    const { project, newId, rect } = setup();
    let next = ensureKitType(project, 'racing', 'checkpoint', text, newId).project;
    const typeId = next.objectTypes[0]!.id;
    next = addObject(next, rect('c', { name: 'Checkpoint 10', x: 10, y: 0 }));
    next = addObject(next, rect('a', { name: 'Checkpoint 2', x: 0, y: 0 }));
    next = addObject(next, rect('b', { name: 'Checkpoint 1', x: 5, y: 5 }));
    // Untyped: by name, numbers compared as numbers.
    expect(orderForRoute(next, next.objects).map((o) => o.id)).toEqual(['b', 'a', 'c']);
    // Typed: sequence numbers 1, 2, 3 in placing order (c, a, b).
    next = setObjectsType(next, ['c', 'a', 'b'], typeId);
    expect(next.objects.map((o) => o.properties.order)).toEqual([1, 2, 3]);
    const route = routeThroughObjects(next, ['a', 'b', 'c'], 'Racing line', newId);
    expect(route.kind).toBe('racingLine');
    expect(route.closed).toBe(true);
    expect(route.points).toEqual([{ x: 10, y: 0 }, { x: 0, y: 0 }, { x: 5, y: 5 }]);
    expect(travelSeconds(10, { name: 'm', scale: 2, speed: 4 })).toBe(5);
    expect(travelSeconds(10, { name: 'm', scale: 2, speed: 0 })).toBeNull();
  });
});

describe('symmetry', () => {
  const vertical = { mode: 'vertical', x: 10, y: 0 } as const;

  it('mirrors points and facing', () => {
    expect(mirrorPoint({ x: 3, y: 4 }, vertical)).toEqual({ x: 17, y: 4 });
    expect(mirrorPoint({ x: 3, y: 4 }, { mode: 'horizontal', x: 0, y: 10 })).toEqual({ x: 3, y: 16 });
    expect(mirrorPoint({ x: 3, y: 4 }, { mode: 'point', x: 10, y: 10 })).toEqual({ x: 17, y: 16 });
    expect(mirrorRotation(30, vertical)).toBe(330);
    expect(mirrorRotation(30, { mode: 'horizontal', x: 0, y: 0 })).toBe(150);
    expect(mirrorRotation(30, { mode: 'point', x: 0, y: 0 })).toBe(210);
  });

  it('copies selected items mirrored and finds objects without a counterpart', () => {
    const { project, floorId, newId, rect } = setup();
    let next: Project = { ...project, symmetry: vertical };
    next = addObject(next, rect('spawn', { x: 2, y: 3, width: 2, rotation: 90 }));
    next = addObject(next, rect('center', { x: 10, y: 5 }));
    next = addRoute(next, createRoute({ floorId, name: 'R', points: [{ x: 1, y: 1 }, { x: 4, y: 2 }] }, newId));
    expect(unmatchedObjects(next, floorId)).toEqual(['spawn']);
    const result = mirrorCopy(next, { objectIds: ['spawn'], stops: [], routeIds: [next.routes[0]!.id] }, newId);
    const copy = result.project.objects.find((o) => o.id === result.items.objectIds[0])!;
    expect(copy).toMatchObject({ x: 18, y: 3, rotation: 270, width: 2 });
    expect(result.project.routes[1]!.points).toEqual([{ x: 19, y: 1 }, { x: 16, y: 2 }]);
    expect(unmatchedObjects(result.project, floorId)).toEqual([]);
    expect(mirrorCopy({ ...next, symmetry: { ...vertical, mode: 'none' } }, { objectIds: ['spawn'], stops: [] }).project.objects).toHaveLength(2);
  });
});

describe('migration v4 → v5', () => {
  it('adds routes, units and symmetry, and marks built-in walls as blocking sight', () => {
    const { project, newId } = setup();
    const withWall = ensureKitType(project, 'common', 'wall', { ...text, name: 'Wall' }, newId).project;
    const withDoor = ensureKitType(withWall, 'common', 'door', { ...text, name: 'Door' }, newId).project;
    const { routes: _r, units: _u, symmetry: _s, ...rest } = withDoor;
    const v4 = { ...rest, schemaVersion: 4, objectTypes: rest.objectTypes.map(({ blocksSight: _b, ...t }) => t) };
    const migrated = migrate(v4);
    expect(migrated).toMatchObject({
      ok: true,
      from: 4,
      doc: { schemaVersion: 6, routes: [], units: { name: '', scale: 1, speed: 0 }, symmetry: { mode: 'none' } },
    });
    const loaded = deserializeProject(JSON.stringify(v4));
    expect(loaded.ok && loaded.project.objectTypes.map((t) => t.blocksSight)).toEqual([true, false]);
  });
});
