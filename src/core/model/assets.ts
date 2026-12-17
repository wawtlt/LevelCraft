import { ObjectImageSchema, PixelAssetSchema, type ObjectImage, type PixelAsset, type Project } from './schema';

/**
 * Image library operations. Pure: they return a new project and keep references valid
 * (an object's picture always points at an existing asset).
 */

export class AssetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AssetError';
  }
}

function findAsset(project: Project, assetId: string): PixelAsset {
  const asset = project.assets.find((a) => a.id === assetId);
  if (!asset) throw new AssetError(`Unknown asset "${assetId}"`);
  return asset;
}

function validAsset(asset: unknown): PixelAsset {
  const result = PixelAssetSchema.safeParse(asset);
  if (!result.success) throw new AssetError(result.error.issues.map((i) => i.message).join('; '));
  return result.data;
}

export function addAsset(project: Project, asset: PixelAsset): Project {
  if (project.assets.some((a) => a.id === asset.id)) throw new AssetError(`Duplicate asset "${asset.id}"`);
  return { ...project, assets: [...project.assets, validAsset(asset)] };
}

export type AssetPatch = Partial<Pick<PixelAsset, 'name' | 'pixelated'>>;

export function updateAsset(project: Project, assetId: string, patch: AssetPatch): Project {
  const updated = validAsset({ ...findAsset(project, assetId), ...patch });
  return { ...project, assets: project.assets.map((a) => (a.id === assetId ? updated : a)) };
}

/** Swaps the picture of an asset; every object using it shows the new picture. */
export function replaceAssetImage(
  project: Project,
  assetId: string,
  image: Pick<PixelAsset, 'blobId' | 'mimeType' | 'width' | 'height'>,
): Project {
  const updated = validAsset({ ...findAsset(project, assetId), ...image });
  return { ...project, assets: project.assets.map((a) => (a.id === assetId ? updated : a)) };
}

/** Removes an asset and the pictures that used it (the objects themselves stay). */
export function removeAsset(project: Project, assetId: string): Project {
  findAsset(project, assetId);
  return {
    ...project,
    assets: project.assets.filter((a) => a.id !== assetId),
    objects: project.objects.map((o) => {
      if (o.image?.assetId !== assetId) return o;
      const { image: _image, ...rest } = o;
      return rest;
    }),
  };
}

/** Number of objects (on any floor) showing the asset. */
export function assetUsage(project: Project, assetId: string): number {
  return project.objects.filter((o) => o.image?.assetId === assetId).length;
}

export function defaultObjectImage(assetId: string): ObjectImage {
  return { assetId, fit: 'stretch', offsetX: 0, offsetY: 0, scale: 1, rotation: 0, opacity: 1, clip: true };
}

/**
 * Sets (or with `null` removes) the picture of an object. A patch is merged into the current
 * picture; assigning a different asset keeps the current fit / offset / scale settings.
 */
export function setObjectImage(project: Project, objectId: string, image: Partial<ObjectImage> | null): Project {
  const object = project.objects.find((o) => o.id === objectId);
  if (!object) throw new AssetError(`Unknown object "${objectId}"`);
  if (image === null) {
    if (!object.image) return project;
    const { image: _image, ...rest } = object;
    return { ...project, objects: project.objects.map((o) => (o.id === objectId ? rest : o)) };
  }
  const assetId = image.assetId ?? object.image?.assetId;
  if (!assetId) throw new AssetError('An image needs an asset');
  findAsset(project, assetId);
  const result = ObjectImageSchema.safeParse({ ...defaultObjectImage(assetId), ...object.image, ...image, assetId });
  if (!result.success) throw new AssetError(result.error.issues.map((i) => i.message).join('; '));
  return { ...project, objects: project.objects.map((o) => (o.id === objectId ? { ...o, image: result.data } : o)) };
}

/** Gives every listed object the asset's picture (one document change). */
export function assignImage(project: Project, objectIds: readonly string[], assetId: string): Project {
  return objectIds.reduce((next, objectId) => setObjectImage(next, objectId, { assetId }), project);
}

/** Blob ids the document needs (to keep in storage / embed in exported files). */
export function referencedBlobIds(project: Project): Set<string> {
  return new Set(project.assets.map((a) => a.blobId));
}
