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

class LevelCraftDatabase extends Dexie {
  projects!: EntityTable<StoredProject, 'id'>;

  constructor() {
    super('levelcraft');
    this.version(1).stores({ projects: 'id, updatedAt' });
  }
}

export const db = new LevelCraftDatabase();
