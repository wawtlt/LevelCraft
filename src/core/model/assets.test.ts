import { describe, expect, it } from 'vitest';
import { imageRectInBox } from '../geometry/imageFit';
import {
  addAsset,
  AssetError,
  assetUsage,
  referencedBlobIds,
  removeAsset,
  replaceAssetImage,
  setObjectImage,
  updateAsset,
} from './assets';
import { duplicateFloor } from './floors';
import { addObject, createProject } from './project';
import { parseProject, SCHEMA_VERSION, type PixelAsset, type Project } from './schema';
import {
  deserializeProject,
  deserializeProjectFile,
  isImageDataUrl,
  loadProjectData,
  serializeProject,
  serializeProjectFile,
} from './serialization';

const tree: PixelAsset = {
  id: 'tree',
  name: 'Tree',
  blobId: 'blob-1',
  mimeType: 'image/png',
  width: 32,
  height: 16,
  pixelated: true,
  category: '',
  tags: [],
  favorite: false,
  hash: '',
};

function setup(): Project {
  let n = 0;
  let project = createProject({ name: 'T', newId: () => `id-${++n}` });
  const floorId = project.floors[0]!.id;
  for (const id of ['a', 'b']) {
    project = addObject(project, {
      id,
      floorId,
      kind: 'rect',
      name: id,
      x: 0,
      y: 0,
      width: 4,
      height: 2,
      rotation: 0,
      fill: '#4c8dff',
      properties: {},
    });
  }
  return addAsset(project, tree);
}

function expectValid(project: Project) {
  const result = parseProject(project);
  expect(result.ok ? [] : result.errors).toEqual([]);
}

describe('asset library', () => {
  it('adds, renames and replaces assets', () => {
    let project = setup();
    expect(() => addAsset(project, tree)).toThrow(AssetError);
    project = updateAsset(project, 'tree', { name: 'Oak', pixelated: false });
    project = replaceAssetImage(project, 'tree', { blobId: 'blob-2', mimeType: 'image/webp', width: 64, height: 64 });
    expect(project.assets[0]).toEqual({ ...tree, name: 'Oak', pixelated: false, blobId: 'blob-2', mimeType: 'image/webp', width: 64, height: 64 });
    expect(referencedBlobIds(project)).toEqual(new Set(['blob-2']));
    expectValid(project);
  });

  it('rejects invalid assets', () => {
    expect(() => addAsset(setup(), { ...tree, id: 'x', width: 0 })).toThrow(AssetError);
    expect(() => updateAsset(setup(), 'missing', { name: 'x' })).toThrow(AssetError);
  });

  it('removing an asset clears the pictures that use it, keeping the objects', () => {
    let project = setObjectImage(setup(), 'a', { assetId: 'tree' });
    project = setObjectImage(project, 'b', { assetId: 'tree', scale: 2 });
    expect(assetUsage(project, 'tree')).toBe(2);
    project = removeAsset(project, 'tree');
    expect(project.assets).toEqual([]);
    expect(project.objects.map((o) => o.image)).toEqual([undefined, undefined]);
    expect(project.objects).toHaveLength(2);
    expectValid(project);
  });
});

describe('setObjectImage', () => {
  it('assigns with defaults, merges patches and keeps settings when swapping assets', () => {
    let project = setObjectImage(setup(), 'a', { assetId: 'tree' });
    expect(project.objects[0]?.image).toEqual({
      assetId: 'tree',
      fit: 'stretch',
      offsetX: 0,
      offsetY: 0,
      scale: 1,
      rotation: 0,
      opacity: 1,
      clip: true,
    });
    project = setObjectImage(project, 'a', { fit: 'contain', offsetX: 0.5, rotation: 90 });
    project = addAsset(project, { ...tree, id: 'rock', blobId: 'blob-9' });
    project = setObjectImage(project, 'a', { assetId: 'rock' });
    expect(project.objects[0]?.image).toMatchObject({ assetId: 'rock', fit: 'contain', offsetX: 0.5, rotation: 90 });
    expectValid(project);
  });

  it('validates the asset and values, and removes pictures', () => {
    const project = setObjectImage(setup(), 'a', { assetId: 'tree' });
    expect(() => setObjectImage(project, 'a', { assetId: 'missing' })).toThrow(AssetError);
    expect(() => setObjectImage(project, 'a', { scale: 0 })).toThrow(AssetError);
    expect(() => setObjectImage(project, 'a', { opacity: 2 })).toThrow(AssetError);
    expect(() => setObjectImage(setup(), 'a', { fit: 'cover' })).toThrow(AssetError); // no asset yet
    expect(setObjectImage(project, 'a', null).objects[0]?.image).toBeUndefined();
  });

  it('the schema rejects pictures pointing at missing assets', () => {
    const project = setObjectImage(setup(), 'a', { assetId: 'tree' });
    const broken = { ...project, assets: [] };
    expect(parseProject(broken)).toMatchObject({ ok: false, errors: [expect.stringMatching(/unknown asset/)] });
  });

  it('duplicated floors keep the pictures of their objects', () => {
    let project = setObjectImage(setup(), 'a', { assetId: 'tree' });
    project = duplicateFloor(project, project.floors[0]!.id, { copyName: (n) => `${n} copy`, newId: (() => { let i = 0; return () => `copy-${++i}`; })() }).project;
    expect(project.objects.filter((o) => o.image?.assetId === 'tree')).toHaveLength(2);
    expectValid(project);
  });
});

describe('migration v1 → v2', () => {
  it('opens a v0.1.0 (schemaVersion 1) file with an empty image library', () => {
    const v1 = {
      schemaVersion: 1,
      id: 'p',
      name: 'Old',
      grid: { size: 1 },
      floors: [{ id: 'g', name: '1F', level: 0, kind: 'floor' }],
      objects: [
        { id: 'o', floorId: 'g', kind: 'rect', name: 'Hall', x: 1.5, y: 2, width: 3, height: 1, rotation: 0, fill: '#4c8dff', properties: {} },
      ],
      connections: [],
    };
    const result = loadProjectData(v1);
    expect(result).toMatchObject({ ok: true, migratedFrom: 1 });
    if (result.ok) {
      expect(result.project.schemaVersion).toBe(SCHEMA_VERSION);
      expect(result.project.assets).toEqual([]);
      expect(result.project.objects[0]).toEqual({ ...v1.objects[0], layerId: result.project.layers[0]!.id });
    }
  });

  it('round-trips v2 projects with pictures', () => {
    const project = setObjectImage(setup(), 'b', { assetId: 'tree', fit: 'cover', opacity: 0.5 });
    expect(deserializeProject(serializeProject(project))).toEqual({ ok: true, project, migratedFrom: null });
  });
});

describe('imageRectInBox', () => {
  const base = { offsetX: 0, offsetY: 0, scale: 1 };

  it('stretch fills the box', () => {
    expect(imageRectInBox(4, 2, 32, 32, { ...base, fit: 'stretch' })).toEqual({ x: -2, y: -1, width: 4, height: 2 });
  });

  it('contain fits inside keeping the aspect ratio', () => {
    expect(imageRectInBox(4, 2, 32, 32, { ...base, fit: 'contain' })).toEqual({ x: -1, y: -1, width: 2, height: 2 });
    expect(imageRectInBox(2, 4, 32, 16, { ...base, fit: 'contain' })).toEqual({ x: -1, y: -0.5, width: 2, height: 1 });
  });

  it('cover fills the box keeping the aspect ratio', () => {
    expect(imageRectInBox(4, 2, 32, 32, { ...base, fit: 'cover' })).toEqual({ x: -2, y: -2, width: 4, height: 4 });
  });

  it('applies scale around the center, then the offset', () => {
    expect(imageRectInBox(4, 2, 1, 1, { fit: 'stretch', offsetX: 1, offsetY: -0.5, scale: 0.5 })).toEqual({
      x: 0,
      y: -1,
      width: 2,
      height: 1,
    });
  });
});

describe('project files with embedded images', () => {
  const png = 'data:image/png;base64,iVBORw0KGgo=';

  it('embeds only the images the project uses and reads them back', () => {
    const project = setObjectImage(setup(), 'a', { assetId: 'tree' });
    const text = serializeProjectFile(project, { 'blob-1': png, stale: png });
    expect(JSON.parse(text).images).toEqual({ 'blob-1': png });
    const result = deserializeProjectFile(text);
    expect(result).toEqual({ ok: true, project, migratedFrom: null, images: { 'blob-1': png }, missingImages: [] });
  });

  it('files without images still open, listing the assets whose picture is missing', () => {
    const project = setup();
    expect(serializeProjectFile(project, {})).toBe(serializeProject(project));
    expect(deserializeProjectFile(serializeProject(project))).toMatchObject({ ok: true, images: {}, missingImages: ['Tree'] });
  });

  it('rejects embedded data that is not a supported image', () => {
    const doc = { ...setup(), images: { 'blob-1': 'data:text/html;base64,PHNjcmlwdD4=' } };
    expect(deserializeProjectFile(JSON.stringify(doc))).toMatchObject({ ok: false, errors: [expect.stringMatching(/^images\.blob-1/)] });
    expect(deserializeProjectFile(JSON.stringify({ ...setup(), images: [] }))).toMatchObject({ ok: false });
    expect(deserializeProjectFile('{')).toMatchObject({ ok: false });
  });

  it('accepts PNG, JPEG, WebP and SVG data URLs only', () => {
    for (const type of ['png', 'jpeg', 'webp', 'svg+xml']) expect(isImageDataUrl(`data:image/${type};base64,AAAA`)).toBe(true);
    for (const bad of ['data:image/gif;base64,AAAA', 'data:image/png,raw', 'https://example.com/a.png', 42]) {
      expect(isImageDataUrl(bad)).toBe(false);
    }
  });
});
