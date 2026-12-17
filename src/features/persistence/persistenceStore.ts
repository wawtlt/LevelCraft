import { create } from 'zustand';
import { referencedBlobIds } from '@/core/model/assets';
import { createId } from '@/core/model/project';
import type { Project } from '@/core/model/schema';
import { deserializeProjectFile } from '@/core/model/serialization';
import { collectProjectBlobs, pruneImageCache, removeOrphanBlobs, storeEmbeddedImages } from '@/features/assets/imageStore';
import { useProjectStore } from '@/stores/projectStore';
import * as repository from './repository';

/** Delay between the last change and the automatic save. */
export const AUTOSAVE_DELAY_MS = 400;

export type SaveStatus = 'new' | 'saved' | 'pending' | 'saving' | 'error';

interface PersistenceState {
  /**
   * new: untouched new project (not stored until the first change or Ctrl+S),
   * pending: changed, autosave scheduled; saving; saved; error: the last save failed.
   */
  status: SaveStatus;
  lastSavedAt: number | null;
}

export const usePersistenceStore = create<PersistenceState>()(() => ({ status: 'new', lastSavedAt: null }));

const setStatus = (status: SaveStatus, lastSavedAt?: number) =>
  usePersistenceStore.setState(lastSavedAt === undefined ? { status } : { status, lastSavedAt });

/** The document as last stored (or loaded); autosave writes only when the project differs. */
let baseline: Project | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let writing: Promise<void> = Promise.resolve();

function clearTimer() {
  if (timer !== null) clearTimeout(timer);
  timer = null;
}

/** Stores the current document now. Resolves when written; never throws (sets status = error). */
export function saveNow(): Promise<void> {
  clearTimer();
  const project = useProjectStore.getState().project;
  setStatus('saving');
  writing = writing.then(async () => {
    try {
      const now = Date.now();
      await repository.saveProject(project, now);
      baseline = project;
      const current = useProjectStore.getState().project;
      setStatus(current === project ? 'saved' : 'pending', now);
      if (current !== project) schedule();
    } catch (error) {
      console.error('Saving the project failed', error);
      setStatus('error');
    }
  });
  return writing;
}

function schedule() {
  clearTimer();
  timer = setTimeout(() => {
    // Mid-drag the document changes every frame: wait for the drag to end.
    if (useProjectStore.getState().liveBase) schedule();
    else void saveNow();
  }, AUTOSAVE_DELAY_MS);
}

/** Saves pending changes before the document is replaced. */
async function flush(): Promise<void> {
  if (timer !== null || usePersistenceStore.getState().status === 'pending') await saveNow();
  await writing;
}

function adopt(project: Project, status: SaveStatus) {
  clearTimer();
  baseline = project;
  useProjectStore.getState().loadProject(project);
  setStatus(status);
  // Undo history is empty now: images the document no longer uses can go.
  pruneImageCache(referencedBlobIds(project));
  collectProjectBlobs(project.id, referencedBlobIds(project)).catch((error: unknown) =>
    console.warn('Cleaning up unused images failed', error),
  );
}

export async function createNewProject(): Promise<void> {
  await flush();
  clearTimer();
  useProjectStore.getState().newProject();
  baseline = useProjectStore.getState().project;
  setStatus('new', undefined);
  usePersistenceStore.setState({ lastSavedAt: null });
}

export async function openProject(id: string): Promise<{ ok: true } | { ok: false; errors: string[] }> {
  await flush();
  const result = await repository.loadProject(id);
  if (!result) return { ok: false, errors: ['Project not found'] };
  if (!result.ok) return result;
  adopt(result.project, 'saved');
  repository.rememberLastProject(id);
  return { ok: true };
}

/**
 * Imports a project file as a new local project (fresh id, so nothing is overwritten).
 * Embedded images are stored under fresh ids too; `missingImages` names library entries whose
 * picture was not in the file.
 */
export async function importProjectText(
  text: string,
): Promise<{ ok: true; missingImages: string[] } | { ok: false; errors: string[] }> {
  const result = deserializeProjectFile(text);
  if (!result.ok) return result;
  await flush();
  const id = createId();
  const renamed = await storeEmbeddedImages(result.images, id);
  const project: Project = {
    ...result.project,
    id,
    assets: result.project.assets.map((a) => ({ ...a, blobId: renamed.get(a.blobId) ?? a.blobId })),
  };
  adopt(project, 'pending');
  await saveNow();
  return { ok: true, missingImages: result.missingImages };
}

export const listProjects = repository.listProjects;
export const deleteProject = repository.deleteProject;

/**
 * Restores the last opened project (if any) and starts autosaving.
 * Call once before the first render, so the editor never shows a flash of an empty project.
 */
export async function initPersistence(): Promise<void> {
  const id = repository.lastProjectId();
  if (id) {
    try {
      const result = await repository.loadProject(id);
      if (result?.ok) adopt(result.project, 'saved');
      else if (result) console.warn('The last project could not be restored', result.errors);
    } catch (error) {
      console.error('Browser storage is not available', error);
    }
  }
  baseline ??= useProjectStore.getState().project;
  removeOrphanBlobs(useProjectStore.getState().project.id).catch((error: unknown) =>
    console.warn('Cleaning up unused images failed', error),
  );

  // Decoded images of pictures the document dropped are freed (undo reloads them on demand).
  useProjectStore.subscribe((state, previous) => {
    if (state.project.assets !== previous.project.assets) pruneImageCache(referencedBlobIds(state.project));
  });

  useProjectStore.subscribe((state, previous) => {
    if (state.project === previous.project || state.project === baseline) return;
    setStatus('pending');
    schedule();
  });

  // Last chance for a scheduled save when the tab is hidden or closed.
  const flushOnHide = () => {
    if (timer !== null) void saveNow();
  };
  window.addEventListener('pagehide', flushOnHide);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushOnHide();
  });
}
