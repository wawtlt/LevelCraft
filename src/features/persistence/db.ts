import Dexie, { type EntityTable } from 'dexie';

/**
 * Browser storage (IndexedDB via Dexie). Projects are stored as plain objects together with a
 * small summary for the project list. Data read back is always re-validated (and migrated)
 * through core/model/serialization before use — the database is not trusted blindly.
 */
export interface StoredProject {
  id: string;
  name: string;
  /** Epoch milliseconds of the last save. */
  updatedAt: number;
  floorCount: number;
  objectCount: number;
  data: unknown;
}

export type ProjectSummary = Omit<StoredProject, 'data'>;

/**
 * Image bytes of a project's picture library (PixelAsset.blobId → Blob). Kept apart from the
 * document so saving / undo never copies image data. Rows are owned by one project.
 */
export interface StoredBlob {
  id: string;
  projectId: string;
  mimeType: string;
  size: number;
  data: Blob;
}

class LevelCraftDatabase extends Dexie {
  projects!: EntityTable<StoredProject, 'id'>;
  blobs!: EntityTable<StoredBlob, 'id'>;

  constructor() {
    super('levelcraft');
    this.version(1).stores({ projects: 'id, updatedAt' });
    // v2: picture library. Adding a table keeps existing projects untouched.
    this.version(2).stores({ projects: 'id, updatedAt', blobs: 'id, projectId' });
  }
}

export const db = new LevelCraftDatabase();
