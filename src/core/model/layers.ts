import { routeIdsOf, noteIdsOf, type ItemRefs } from './edit';
import { dropDanglingLinks } from './notes';
import { createId, type IdGenerator } from './project';
import type { Layer, Project } from './schema';

/**
 * Layers: project-wide groups (every floor) of objects, notes and routes that are shown,
 * hidden or locked together. `layers` is in drawing order, bottom first. An item without
 * `layerId` belongs to the bottom layer. Pure functions: every change returns a new project.
 */

export class LayerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LayerError';
  }
}

type Layered = { layerId?: string | undefined };

/** The layer an item is on (items without one are on the bottom layer). */
export function layerIdOf(project: Project, item: Layered): string {
  return item.layerId ?? project.layers[0]!.id;
}

export function findLayer(project: Project, layerId: string): Layer | undefined {
  return project.layers.find((l) => l.id === layerId);
}

function requireLayer(project: Project, layerId: string): Layer {
  const layer = findLayer(project, layerId);
  if (!layer) throw new LayerError(`Unknown layer "${layerId}"`);
  return layer;
}

/** Ids of layers that are drawn. */
export function visibleLayerIds(project: Project): Set<string> {
  return new Set(project.layers.filter((l) => l.visible).map((l) => l.id));
}

/** Ids of layers whose items can be selected and edited on the canvas (shown and unlocked). */
export function editableLayerIds(project: Project): Set<string> {
  return new Set(project.layers.filter((l) => l.visible && !l.locked).map((l) => l.id));
}

export const isVisible = (project: Project, item: Layered) => findLayer(project, layerIdOf(project, item))?.visible ?? false;
export const isEditable = (project: Project, item: Layered) => {
  const layer = findLayer(project, layerIdOf(project, item));
  return layer !== undefined && layer.visible && !layer.locked;
};

/** Index of an item's layer in drawing order (bottom = 0). */
export function layerOrder(project: Project): (item: Layered) => number {
  const index = new Map(project.layers.map((l, i) => [l.id, i]));
  return (item) => index.get(layerIdOf(project, item)) ?? 0;
}

/** Items in drawing order: by layer (bottom first), then by their order in the document. */
export function sortByLayer<T extends Layered>(project: Project, items: readonly T[]): T[] {
  const order = layerOrder(project);
  return items
    .map((item, i) => ({ item, i, layer: order(item) }))
    .sort((a, b) => a.layer - b.layer || a.i - b.i)
    .map((e) => e.item);
}

/** Gives every item without a layer the bottom layer explicitly (before reordering layers). */
export function materializeLayers(project: Project): Project {
  const first = project.layers[0]!.id;
  const fix = <T extends Layered>(items: readonly T[]): T[] => items.map((item) => (item.layerId === undefined ? { ...item, layerId: first } : item));
  if (![...project.objects, ...project.notes, ...project.routes].some((item) => item.layerId === undefined)) return project;
  return { ...project, objects: fix(project.objects), notes: fix(project.notes), routes: fix(project.routes) };
}

export function createLayer(name: string, newId: IdGenerator = createId): Layer {
  return { id: newId(), name, visible: true, locked: false };
}

/** Adds a layer just above `aboveLayerId` (default: on top). */
export function addLayer(project: Project, layer: Layer, aboveLayerId?: string): Project {
  if (findLayer(project, layer.id)) throw new LayerError(`Duplicate layer "${layer.id}"`);
  const index = aboveLayerId === undefined ? project.layers.length : project.layers.findIndex((l) => l.id === aboveLayerId) + 1;
  if (index <= 0 && aboveLayerId !== undefined) throw new LayerError(`Unknown layer "${aboveLayerId}"`);
  const layers = [...project.layers];
  layers.splice(index, 0, layer);
  return { ...materializeLayers(project), layers };
}

export type LayerPatch = Partial<Pick<Layer, 'name' | 'visible' | 'locked'>>;

export function updateLayer(project: Project, layerId: string, patch: LayerPatch): Project {
  requireLayer(project, layerId);
  return { ...project, layers: project.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)) };
}

/** Moves a layer one step up (drawn later, on top) or down. */
export function moveLayer(project: Project, layerId: string, direction: 'up' | 'down'): Project {
  const index = project.layers.findIndex((l) => l.id === layerId);
  if (index < 0) throw new LayerError(`Unknown layer "${layerId}"`);
  const target = direction === 'up' ? index + 1 : index - 1;
  if (target < 0 || target >= project.layers.length) return project;
  const base = materializeLayers(project);
  const layers = [...base.layers];
  [layers[index], layers[target]] = [layers[target]!, layers[index]!];
  return { ...base, layers };
}

/**
 * Removes a layer. Its items move to `moveTo`, or are deleted (with their link lines) when
 * `moveTo` is null. The last layer cannot be removed.
 */
export function removeLayer(project: Project, layerId: string, moveTo: string | null): Project {
  requireLayer(project, layerId);
  if (project.layers.length <= 1) throw new LayerError('A project needs at least one layer');
  if (moveTo !== null && (moveTo === layerId || !findLayer(project, moveTo))) throw new LayerError(`Invalid target layer "${moveTo}"`);
  const base = materializeLayers(project);
  const on = (item: Layered) => item.layerId === layerId;
  const layers = base.layers.filter((l) => l.id !== layerId);
  if (moveTo !== null) {
    const move = <T extends Layered>(items: readonly T[]): T[] => items.map((item) => (on(item) ? { ...item, layerId: moveTo } : item));
    return { ...base, layers, objects: move(base.objects), notes: move(base.notes), routes: move(base.routes) };
  }
  return dropDanglingLinks({
    ...base,
    layers,
    objects: base.objects.filter((o) => !on(o)),
    notes: base.notes.filter((n) => !on(n)),
    routes: base.routes.filter((r) => !on(r)),
  });
}

/**
 * Copies a layer with all its items on every floor (fresh ids) just above it. Link lines
 * between two copied items are copied too.
 */
export function duplicateLayer(
  project: Project,
  layerId: string,
  name: string,
  newId: IdGenerator = createId,
): { project: Project; layer: Layer } {
  const source = requireLayer(project, layerId);
  const base = materializeLayers(project);
  const layer: Layer = { ...source, id: newId(), name };
  const renamed = new Map<string, string>();
  const objects = base.objects
    .filter((o) => o.layerId === layerId)
    .map((o) => {
      renamed.set(`object:${o.id}`, newId());
      return { ...o, id: renamed.get(`object:${o.id}`)!, layerId: layer.id, properties: structuredClone(o.properties) };
    });
  const notes = base.notes
    .filter((n) => n.layerId === layerId)
    .map((n) => {
      renamed.set(`note:${n.id}`, newId());
      return { ...n, id: renamed.get(`note:${n.id}`)!, layerId: layer.id };
    });
  const routes = base.routes
    .filter((r) => r.layerId === layerId)
    .map((r) => ({ ...r, id: newId(), layerId: layer.id, points: r.points.map((p) => ({ ...p })) }));
  const links = base.links.flatMap((l) => {
    const from = renamed.get(`${l.from.kind}:${l.from.id}`);
    const to = renamed.get(`${l.to.kind}:${l.to.id}`);
    return from && to ? [{ ...l, id: newId(), from: { ...l.from, id: from }, to: { ...l.to, id: to } }] : [];
  });
  const layers = [...base.layers];
  layers.splice(base.layers.findIndex((l) => l.id === layerId) + 1, 0, layer);
  return {
    project: {
      ...base,
      layers,
      objects: [...base.objects, ...objects],
      notes: [...base.notes, ...notes],
      routes: [...base.routes, ...routes],
      links: [...base.links, ...links],
    },
    layer,
  };
}

/** Puts objects, notes and routes onto a layer. */
export function setItemsLayer(project: Project, items: ItemRefs, layerId: string): Project {
  requireLayer(project, layerId);
  const ids = new Set([...items.objectIds, ...noteIdsOf(items), ...routeIdsOf(items)]);
  const set = <T extends Layered & { id: string }>(list: readonly T[]): T[] =>
    list.map((item) => (ids.has(item.id) && item.layerId !== layerId ? { ...item, layerId } : item));
  return { ...project, objects: set(project.objects), notes: set(project.notes), routes: set(project.routes) };
}

/** Number of objects, notes and routes on a layer (all floors). */
export function layerItemCount(project: Project, layerId: string): number {
  const on = (item: Layered) => layerIdOf(project, item) === layerId;
  return project.objects.filter(on).length + project.notes.filter(on).length + project.routes.filter(on).length;
}

export type OrderMove = 'front' | 'back' | 'forward' | 'backward';

/**
 * Changes the drawing order of objects among the objects on the same floor and layer:
 * to the front / back, or one step forward / backward (past the next unselected object).
 * Other objects keep their places in the document.
 */
export function reorderObjects(project: Project, objectIds: readonly string[], move: OrderMove): Project {
  const selected = new Set(objectIds);
  const groups = new Map<string, number[]>();
  project.objects.forEach((o, index) => {
    const key = `${o.floorId}\u0000${layerIdOf(project, o)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(index);
  });
  const objects = [...project.objects];
  let changed = false;
  for (const slots of groups.values()) {
    const seq = slots.map((i) => project.objects[i]!);
    if (!seq.some((o) => selected.has(o.id))) continue;
    let next: typeof seq;
    if (move === 'front') next = [...seq.filter((o) => !selected.has(o.id)), ...seq.filter((o) => selected.has(o.id))];
    else if (move === 'back') next = [...seq.filter((o) => selected.has(o.id)), ...seq.filter((o) => !selected.has(o.id))];
    else {
      next = [...seq];
      if (move === 'forward') {
        for (let i = next.length - 2; i >= 0; i--) {
          if (selected.has(next[i]!.id) && !selected.has(next[i + 1]!.id)) [next[i], next[i + 1]] = [next[i + 1]!, next[i]!];
        }
      } else {
        for (let i = 1; i < next.length; i++) {
          if (selected.has(next[i]!.id) && !selected.has(next[i - 1]!.id)) [next[i], next[i - 1]] = [next[i - 1]!, next[i]!];
        }
      }
    }
    slots.forEach((slot, k) => {
      if (objects[slot] !== next[k]) changed = true;
      objects[slot] = next[k]!;
    });
  }
  return changed ? { ...project, objects } : project;
}

const views = { visible: new WeakMap<Project, Project>(), editable: new WeakMap<Project, Project>() };

/**
 * The project as the canvas sees it: only items on shown layers ('visible') or on shown and
 * unlocked layers ('editable'), objects sorted into drawing order (by layer, then document
 * order), link lines whose ends are filtered out removed. Cached per project.
 */
export function layerView(project: Project, mode: 'visible' | 'editable'): Project {
  const cached = views[mode].get(project);
  if (cached) return cached;
  const keep = mode === 'visible' ? visibleLayerIds(project) : editableLayerIds(project);
  const view = filterLayers(project, keep);
  views[mode].set(project, view);
  return view;
}

/** Only the items on the given layers, objects in drawing order (used by export too). */
export function filterLayers(project: Project, layerIds: ReadonlySet<string>): Project {
  const on = (item: Layered) => layerIds.has(layerIdOf(project, item));
  const all = project.layers.every((l) => layerIds.has(l.id));
  const filtered: Project = {
    ...project,
    objects: sortByLayer(project, all ? project.objects : project.objects.filter(on)),
    notes: all ? project.notes : project.notes.filter(on),
    routes: all ? project.routes : project.routes.filter(on),
  };
  return all ? filtered : dropDanglingLinks(filtered);
}
