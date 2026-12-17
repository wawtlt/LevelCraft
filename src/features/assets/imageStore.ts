import { useSyncExternalStore } from 'react';
import { createId } from '@/core/model/project';
import { IMAGE_MIME_TYPES, type ImageMimeType } from '@/core/model/schema';
import { db } from '@/features/persistence/db';

/**
 * Image bytes (IndexedDB) and decoded images (memory) for the picture library.
 *
 * Memory: an image is read and decoded only when something shows it (canvas, thumbnail),
 * and `pruneImageCache` drops every decoded image the open project no longer uses.
 * Storage: blobs stay in the database while undo may still need them and are collected when
 * the project is opened again (history is empty then) or deleted.
 */

/** Largest accepted file. Top-down sprites and tiles are far smaller. */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
/** Largest accepted side: a decoded 4096² image already takes 64 MB of memory. */
export const MAX_IMAGE_SIDE = 4096;
/** Fallback size for SVG files without an intrinsic size. */
const DEFAULT_SVG_SIDE = 256;

export type ImageImportError = 'type' | 'tooLarge' | 'dimensions' | 'decode' | 'duplicate';

export class ImageImportFailure extends Error {
  constructor(
    readonly reason: ImageImportError,
    /** For 'duplicate': name of the library image with the same bytes. */
    readonly existing = '',
  ) {
    super(`Image import failed: ${reason}`);
    this.name = 'ImageImportFailure';
  }
}

/**
 * SHA-256 of the bytes as hex, for duplicate detection. "" where the browser offers no
 * Web Crypto (pages served over plain http from another machine).
 */
export async function hashBlob(blob: Blob): Promise<string> {
  if (!globalThis.crypto?.subtle) return '';
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function isSupportedImageType(type: string): type is ImageMimeType {
  return (IMAGE_MIME_TYPES as readonly string[]).includes(type);
}

/** File type from the browser, or from the extension when the browser reports none. */
function imageType(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.toLowerCase().split('.').pop();
  return ext === 'png' ? 'image/png' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : ext === 'svg' ? 'image/svg+xml' : '';
}

function decode(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.decoding = 'async';
  image.src = url;
  return image.decode().then(() => image);
}

export interface ImportedImage {
  blobId: string;
  /** SHA-256 of the file ("" when unavailable). */
  hash: string;
  mimeType: ImageMimeType;
  width: number;
  height: number;
  /** File name without extension. */
  name: string;
}

/**
 * Checks, measures and stores an image file for `projectId`. SVG files are only ever shown
 * through <img> / canvas (never inlined into the page), so scripts in them do not run.
 */
export async function importImageFile(
  file: File,
  projectId: string,
  /** Returns the name of a library image with these bytes, to refuse a duplicate. */
  duplicateOf?: (hash: string) => string | undefined,
): Promise<ImportedImage> {
  const mimeType = imageType(file);
  if (!isSupportedImageType(mimeType)) throw new ImageImportFailure('type');
  if (file.size > MAX_IMAGE_BYTES) throw new ImageImportFailure('tooLarge');
  const hash = await hashBlob(file);
  const existing = hash ? duplicateOf?.(hash) : undefined;
  if (existing !== undefined) throw new ImageImportFailure('duplicate', existing);
  const blob = file.type === mimeType ? file : new Blob([file], { type: mimeType });
  const url = URL.createObjectURL(blob);
  let image: HTMLImageElement;
  try {
    image = await decode(url);
  } catch {
    URL.revokeObjectURL(url);
    throw new ImageImportFailure('decode');
  }
  const svg = mimeType === 'image/svg+xml';
  const width = image.naturalWidth || (svg ? DEFAULT_SVG_SIDE : 0);
  const height = image.naturalHeight || (svg ? DEFAULT_SVG_SIDE : 0);
  if (width <= 0 || height <= 0 || width > MAX_IMAGE_SIDE || height > MAX_IMAGE_SIDE) {
    URL.revokeObjectURL(url);
    throw new ImageImportFailure('dimensions');
  }
  const blobId = createId();
  await db.blobs.put({ id: blobId, projectId, mimeType, size: blob.size, data: blob });
  cache.set(blobId, { status: 'ready', image, url });
  notify();
  return { blobId, hash, mimeType, width, height, name: file.name.replace(/\.[^.]+$/, '') || file.name };
}

/** Stores images embedded in an imported project file under fresh blob ids. */
export async function storeEmbeddedImages(
  images: Record<string, string>,
  projectId: string,
): Promise<Map<string, string>> {
  const renamed = new Map<string, string>();
  const rows = [];
  for (const [oldId, dataUrl] of Object.entries(images)) {
    const data = await (await fetch(dataUrl)).blob();
    const id = createId();
    renamed.set(oldId, id);
    rows.push({ id, projectId, mimeType: data.type, size: data.size, data });
  }
  if (rows.length > 0) await db.blobs.bulkPut(rows);
  return renamed;
}

/** Base64 data URLs for export (project files, SVG / PNG). Missing blobs are left out. */
export async function blobDataUrls(blobIds: Iterable<string>): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const id of new Set(blobIds)) {
    const row = await db.blobs.get(id);
    if (!row) continue;
    result[id] = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error ?? new Error('read failed'));
      reader.readAsDataURL(row.data);
    });
  }
  return result;
}

/** Deletes the project's blobs that the saved document no longer uses. */
export async function collectProjectBlobs(projectId: string, keep: ReadonlySet<string>): Promise<void> {
  const unused = await db.blobs.where('projectId').equals(projectId).filter((row) => !keep.has(row.id)).primaryKeys();
  if (unused.length > 0) await db.blobs.bulkDelete(unused);
}

export async function deleteProjectBlobs(projectId: string): Promise<void> {
  await db.blobs.where('projectId').equals(projectId).delete();
}

/** Deletes blobs of projects that were never saved (or were deleted), except the open one. */
export async function removeOrphanBlobs(openProjectId: string): Promise<void> {
  const projectIds = new Set(await db.projects.toCollection().primaryKeys());
  const orphans = await db.blobs.filter((row) => row.projectId !== openProjectId && !projectIds.has(row.projectId)).primaryKeys();
  if (orphans.length > 0) await db.blobs.bulkDelete(orphans);
}

// ---- decoded image cache -------------------------------------------------------------

export type ImageEntry =
  | { status: 'loading' }
  | { status: 'ready'; image: HTMLImageElement; url: string }
  | { status: 'missing' };

const LOADING: ImageEntry = { status: 'loading' };
const cache = new Map<string, ImageEntry>();
const listeners = new Set<() => void>();
let version = 0;

function notify() {
  version++;
  for (const listener of listeners) listener();
}

function load(blobId: string) {
  cache.set(blobId, LOADING);
  void (async () => {
    let entry: ImageEntry = { status: 'missing' };
    try {
      const row = await db.blobs.get(blobId);
      if (row) {
        const url = URL.createObjectURL(row.data);
        try {
          entry = { status: 'ready', image: await decode(url), url };
        } catch {
          URL.revokeObjectURL(url);
        }
      }
    } catch (error) {
      console.error('Reading an image failed', error);
    }
    // Pruned meanwhile: drop the result.
    if (cache.get(blobId) !== LOADING) {
      if (entry.status === 'ready') URL.revokeObjectURL(entry.url);
      return;
    }
    cache.set(blobId, entry);
    notify();
  })();
}

/** Current state of an image; starts loading it on first use. */
export function imageEntry(blobId: string): ImageEntry {
  const entry = cache.get(blobId);
  if (entry) return entry;
  load(blobId);
  return LOADING;
}

/** Frees decoded images (and their object URLs) that are not in `keep`. */
export function pruneImageCache(keep: ReadonlySet<string>): void {
  let changed = false;
  for (const [blobId, entry] of cache) {
    if (keep.has(blobId)) continue;
    if (entry.status === 'ready') URL.revokeObjectURL(entry.url);
    cache.delete(blobId);
    changed = true;
  }
  if (changed) notify();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Re-renders when any image finished loading or was dropped. */
export function useImageCacheVersion(): number {
  return useSyncExternalStore(subscribe, () => version);
}

/** The decoded image for a blob id (undefined → no image / still loading / missing). */
export function useImageEntry(blobId: string | undefined): ImageEntry | undefined {
  useImageCacheVersion();
  return blobId === undefined ? undefined : imageEntry(blobId);
}
