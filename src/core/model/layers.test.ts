import { describe, expect, it } from 'vitest';
import { assetCategories, assetMatches, findDuplicateAsset, parseTags, replaceAssetImage } from './assets';
import { pruneItems } from './edit';
import {
  addLayer,
  createLayer,
  duplicateLayer,
  filterLayers,
  layerIdOf,
  layerItemCount,
  layerView,
  moveLayer,
  removeLayer,
  reorderObjects,
  setItemsLayer,
  updateLayer,
} from './layers';
import { addLink, addNote, createLink, createNote } from './notes';
import { addObject, createProject } from './project';
import { addRoute, createRoute } from './routes';
import type { MapObject, PixelAsset, Project } from './schema';
import { parseProject } from './schema';
import { deserializeProject, migrate } from './serialization';

function counter(prefix = 'id') {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

function rect(id: string, floorId: string, layerId?: string): MapObject {
  return {
    id,
    floorId,
    kind: 'rect',
    name: id,
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    rotation: 0,
    fill: '#888888',
    properties: {},
    ...(layerId ? { layerId } : {}),
  };
}

/** A project with a bottom layer "base" (implicit) and a top layer "top". */
function setup() {
  const newId = counter();
  let project = createProject({ name: 'L', newId });
  const floorId = project.floors[0]!.id;
  const base = project.layers[0]!.id;
  for (const id of ['a', 'b', 'c']) project = addObject(project, rect(id, floorId));
  project = addLayer(project, { id: 'top', name: 'Top', visible: true, locked: false });
  project = addObject(project, rect('t', floorId, 'top'));
  return { project, floorId, base, newId };
}

const ids = (project: Project) => project.objects.map((o) => o.id);

describe('layers', () => {
  it('starts with one layer; items without a layer are on the bottom one', () => {
    const { project, base } = setup();
    expect(project.layers.map((l) => l.id)).toEqual([base, 'top']);
    // Adding a layer writes the bottom layer onto existing items, so reordering is safe.
    expect(project.objects.find((o) => o.id === 'a')?.layerId).toBe(base);
    expect(layerIdOf(project, { layerId: undefined })).toBe(base);
    expect(parseProject(project).ok).toBe(true);
  });

  it('draws by layer order, and hidden layers drop out of the view (with their links)', () => {
    let { project, floorId } = setup();
    project = moveLayer(project, 'top', 'down');
    expect(ids(layerView(project, 'visible'))).toEqual(['t', 'a', 'b', 'c']);
    const note = createNote({ floorId, x: 0, y: 0, title: 'N' }, () => 'n1');
    project = addNote(project, { ...note, layerId: 'top' });
    project = addLink(project, createLink({ kind: 'object', id: 'a' }, { kind: 'note', id: 'n1' }, 'relation', () => 'l1'));
    project = updateLayer(project, 'top', { visible: false });
    const view = layerView(project, 'visible');
    expect(ids(view)).toEqual(['a', 'b', 'c']);
    expect(view.notes).toEqual([]);
    expect(view.links).toEqual([]);
    expect(layerView(project, 'visible')).toBe(view); // cached
  });

  it('locked layers are drawn but not editable, and the selection drops their items', () => {
    let { project, floorId } = setup();
    project = updateLayer(project, 'top', { locked: true });
    expect(ids(layerView(project, 'visible'))).toContain('t');
    expect(ids(layerView(project, 'editable'))).not.toContain('t');
    expect(pruneItems(project, { objectIds: ['a', 't'], stops: [] }, floorId).objectIds).toEqual(['a']);
  });

  it('removes a layer by moving its items, or by deleting them with their links', () => {
    let { project, floorId, base } = setup();
    const route = { ...createRoute({ floorId, name: 'R', kind: 'player', points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }, () => 'r1'), layerId: 'top' };
    project = addRoute(project, route);
    project = addLink(project, createLink({ kind: 'object', id: 'a' }, { kind: 'object', id: 't' }, 'relation', () => 'l1'));
    const moved = removeLayer(project, 'top', base);
    expect(moved.layers.map((l) => l.id)).toEqual([base]);
    expect(moved.objects.find((o) => o.id === 't')?.layerId).toBe(base);
    expect(moved.routes[0]?.layerId).toBe(base);
    expect(moved.links).toHaveLength(1);
    const deleted = removeLayer(project, 'top', null);
    expect(ids(deleted)).toEqual(['a', 'b', 'c']);
    expect(deleted.routes).toEqual([]);
    expect(deleted.links).toEqual([]);
    expect(() => removeLayer(removeLayer(project, 'top', null), base, null)).toThrow();
  });

  it('duplicates a layer with its items and the links between them', () => {
    let { project, floorId } = setup();
    project = addObject(project, rect('u', floorId, 'top'));
    project = addLink(project, createLink({ kind: 'object', id: 't' }, { kind: 'object', id: 'u' }, 'relation', () => 'l1'));
    project = addLink(project, createLink({ kind: 'object', id: 'a' }, { kind: 'object', id: 't' }, 'relation', () => 'l2'));
    const { project: next, layer } = duplicateLayer(project, 'top', 'Top copy', counter('copy'));
    expect(next.layers.map((l) => l.name)).toEqual(['', 'Top', 'Top copy']);
    expect(layerItemCount(next, layer.id)).toBe(2);
    expect(next.links).toHaveLength(3); // t–u copied; a–t not (only one end copied)
    const parsed = parseProject(next);
    expect(parsed.ok ? [] : parsed.errors).toEqual([]);
  });

  it('moves items to another layer', () => {
    const { project } = setup();
    const next = setItemsLayer(project, { objectIds: ['a', 'b'], stops: [] }, 'top');
    expect(layerItemCount(next, 'top')).toBe(3);
    expect(() => setItemsLayer(project, { objectIds: ['a'], stops: [] }, 'nope')).toThrow();
  });

  it('exports only the chosen layers', () => {
    const { project, base } = setup();
    expect(ids(filterLayers(project, new Set([base])))).toEqual(['a', 'b', 'c']);
    expect(ids(filterLayers(project, new Set(['top'])))).toEqual(['t']);
  });

  it('adds a layer above another one', () => {
    const { project, base } = setup();
    const next = addLayer(project, createLayer('Middle', () => 'mid'), base);
    expect(next.layers.map((l) => l.id)).toEqual([base, 'mid', 'top']);
  });
});

describe('draw order', () => {
  it('brings objects to the front / back within their floor and layer', () => {
    const { project } = setup();
    expect(ids(reorderObjects(project, ['a'], 'front'))).toEqual(['b', 'c', 'a', 't']);
    expect(ids(reorderObjects(project, ['c'], 'back'))).toEqual(['c', 'a', 'b', 't']);
    expect(ids(reorderObjects(project, ['a'], 'forward'))).toEqual(['b', 'a', 'c', 't']);
    expect(ids(reorderObjects(project, ['b', 'c'], 'backward'))).toEqual(['b', 'c', 'a', 't']);
    // Already in front: nothing changes (same project, no undo step).
    expect(reorderObjects(project, ['c'], 'front')).toBe(project);
  });
});

describe('image library', () => {
  const asset = (id: string, extra: Partial<PixelAsset> = {}): PixelAsset => ({
    id,
    name: id,
    blobId: `blob-${id}`,
    mimeType: 'image/png',
    width: 16,
    height: 16,
    pixelated: true,
    category: '',
    tags: [],
    favorite: false,
    hash: '',
    ...extra,
  });

  it('parses tags, searches and finds duplicates by hash', () => {
    expect(parseTags('tree, forest ,tree、 ,')).toEqual(['tree', 'forest']);
    const project = {
      ...createProject({ name: 'A', newId: counter() }),
      assets: [asset('oak', { category: 'Nature', tags: ['tree'], hash: 'abc' }), asset('door', { category: 'Props' }), asset('old')],
    };
    expect(project.assets.filter((a) => assetMatches(a, 'TREE nat')).map((a) => a.id)).toEqual(['oak']);
    expect(assetCategories(project)).toEqual(['Nature', 'Props']);
    expect(findDuplicateAsset(project, 'abc')?.id).toBe('oak');
    expect(findDuplicateAsset(project, '')).toBeUndefined();
    const replaced = replaceAssetImage(project, 'old', { blobId: 'b2', mimeType: 'image/png', width: 8, height: 8, hash: 'def' });
    expect(replaced.assets[2]?.hash).toBe('def');
  });
});

describe('migration v5 → v6', () => {
  it('puts everything on one layer and adds library fields', () => {
    const { layers: _l, ...rest } = createProject({ name: 'Old', newId: counter() });
    const v5 = {
      ...rest,
      schemaVersion: 5,
      objects: [rect('a', rest.floors[0]!.id)],
      assets: [{ id: 'x', name: 'x', blobId: 'b', mimeType: 'image/png', width: 1, height: 1, pixelated: false }],
    };
    const migrated = migrate(v5);
    expect(migrated).toMatchObject({ ok: true, from: 5, doc: { schemaVersion: 6, layers: [{ name: '', visible: true, locked: false }] } });
    const loaded = deserializeProject(JSON.stringify(v5));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.project.objects[0]?.layerId).toBe(loaded.project.layers[0]?.id);
    expect(loaded.project.assets[0]).toMatchObject({ category: '', tags: [], favorite: false, hash: '' });
  });
});
