import { beforeEach, describe, expect, it } from 'vitest';
import { createProject } from '@/core/model/project';
import { useProjectStore } from './projectStore';

const store = () => useProjectStore.getState();
const rect = { x: 1, y: 1, width: 2, height: 2 };

beforeEach(() => {
  store().newProject();
});

describe('projectStore history', () => {
  it('records every document change as one undo step', () => {
    const a = store().addRect(rect, 'A');
    store().updateObject(a.id, { name: 'Lobby' });
    expect(store().past).toHaveLength(2);

    store().undo();
    expect(store().project.objects[0]?.name).toBe('A');
    store().undo();
    expect(store().project.objects).toHaveLength(0);
    store().redo();
    store().redo();
    expect(store().project.objects[0]?.name).toBe('Lobby');
  });

  it('folds a live edit (drag) into a single step and can cancel it', () => {
    const a = store().addRect(rect, 'A');
    const ref = { objectIds: [a.id], stops: [] };

    store().beginLive();
    store().translateItems(ref, 1, 0); // during a live edit, actions do not add steps
    store().updateLive((base) => ({ ...base, name: 'moving' }));
    store().updateLive((base) => ({ ...base, name: 'moved' }));
    store().endLive();
    expect(store().past).toHaveLength(2);
    expect(store().project.name).toBe('moved');

    store().beginLive();
    store().updateLive((base) => ({ ...base, name: 'cancelled' }));
    store().cancelLive();
    expect(store().project.name).toBe('moved');
    expect(store().past).toHaveLength(2);
  });

  it('does not undo in the middle of a live edit', () => {
    store().addRect(rect, 'A');
    store().beginLive();
    store().undo();
    expect(store().project.objects).toHaveLength(1);
    store().endLive();
  });

  it('keeps the active floor valid when undo removes it', () => {
    const upper = store().addFloor('above');
    expect(store().activeFloorId).toBe(upper.id);
    store().undo();
    expect(store().project.floors).toHaveLength(1);
    expect(store().activeFloorId).toBe(store().project.floors[0]!.id);
  });

  it('does not record a rename that changes nothing', () => {
    store().renameProject('Tower');
    store().renameProject('  Tower ');
    expect(store().past).toHaveLength(1);
    expect(store().project.name).toBe('Tower');
  });
});

describe('projectStore document switching', () => {
  it('loadProject replaces the document, clears history and activates the ground floor', () => {
    store().addRect(rect, 'A');
    const other = createProject({ name: 'Other' });
    store().loadProject(other);
    expect(store().project).toBe(other);
    expect(store().past).toEqual([]);
    expect(store().future).toEqual([]);
    expect(store().activeFloorId).toBe(other.floors[0]!.id);
  });
});
