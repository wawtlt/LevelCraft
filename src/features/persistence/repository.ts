import type { Project } from '@/core/model/schema';
import { loadProjectData, type LoadResult } from '@/core/model/serialization';
import { db, type ProjectSummary, type StoredProject } from './db';
import { deleteProjectBlobs } from '@/features/assets/imageStore';

const LAST_PROJECT_KEY = 'levelcraft.lastProjectId';

export function summarize(project: Project, updatedAt: number): Omit<StoredProject, 'data'> {
  return {
    id: project.id,
    name: project.name,
    updatedAt,
    floorCount: project.floors.length,
    objectCount: project.objects.length,
  };
}

export async function saveProject(project: Project, now = Date.now()): Promise<void> {
  await db.projects.put({ ...summarize(project, now), data: project });
  rememberLastProject(project.id);
}

/** Newest first. */
export async function listProjects(): Promise<ProjectSummary[]> {
  const rows = await db.projects.orderBy('updatedAt').reverse().toArray();
  return rows.map(({ data: _data, ...summary }) => summary);
}

/** null when the project does not exist; otherwise the validated (and migrated) result. */
export async function loadProject(id: string): Promise<LoadResult | null> {
  const row = await db.projects.get(id);
  return row ? loadProjectData(row.data) : null;
}

export async function deleteProject(id: string): Promise<void> {
  await db.projects.delete(id);
  await deleteProjectBlobs(id);
  if (lastProjectId() === id) localStorage.removeItem(LAST_PROJECT_KEY);
}

export function lastProjectId(): string | null {
  try {
    return localStorage.getItem(LAST_PROJECT_KEY);
  } catch {
    return null;
  }
}

export function rememberLastProject(id: string): void {
  try {
    localStorage.setItem(LAST_PROJECT_KEY, id);
  } catch {
    // Storage disabled: reopening the last project is a convenience only.
  }
}
