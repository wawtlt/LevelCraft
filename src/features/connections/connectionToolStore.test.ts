import i18n from 'i18next';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { en } from '@/i18n/locales/en';
import { useSelectionStore } from '@/features/selection/selectionStore';
import { useProjectStore } from '@/stores/projectStore';
import { useConnectionToolStore } from './connectionToolStore';

const project = () => useProjectStore.getState();
const tool = () => useConnectionToolStore.getState();

/** Floors bottom-up: B1F, 1F, 2F, 3F. Returns their ids by name; 1F is active. */
function setupFloors() {
  project().newProject();
  const ground = project().project.floors[0]!.id;
  const f2 = project().addFloor('above').id;
  const f3 = project().addFloor('above').id;
  const b1 = project().addFloor('basement').id;
  project().setActiveFloor(ground);
  return { b1, ground, f2, f3 };
}

beforeAll(async () => {
  await i18n.init({ lng: 'en', resources: { en: { translation: en } } });
});

beforeEach(() => {
  useConnectionToolStore.setState({ draft: null, kind: 'stairs', oneWay: false });
});

describe('connection tool', () => {
  it('builds stairs from two clicks on two floors and returns to the starting floor', () => {
    const { ground, f2 } = setupFloors();
    tool().placeStop({ x: 1, y: 1 });
    expect(tool().draft?.stops).toHaveLength(1);

    tool().chooseFloor(f2);
    expect(project().activeFloorId).toBe(f2);
    tool().placeStop({ x: 3, y: 1 });

    const [connection] = project().project.connections;
    expect(connection).toMatchObject({ kind: 'stairs', name: 'Stairs 1', oneWay: false });
    expect(connection?.stops).toEqual([
      { floorId: ground, x: 1, y: 1 },
      { floorId: f2, x: 3, y: 1 },
    ]);
    expect(tool().draft).toBeNull();
    expect(project().activeFloorId).toBe(ground);
    // The stop on the starting floor is selected for editing.
    expect(useSelectionStore.getState().selection.stops).toEqual([{ connectionId: connection!.id, index: 0 }]);
  });

  it('ignores floors the kind cannot reach', () => {
    const { ground } = setupFloors();
    tool().setKind('drop');
    tool().placeStop({ x: 1, y: 1 });
    tool().chooseFloor(ground); // same floor: not allowed for drops
    expect(tool().draft?.targetFloorId).toBeNull();
    expect(project().project.connections).toHaveLength(0);
  });

  it('keeps an elevator open for more floors and finishes when every floor is used', () => {
    const { b1, f2, f3 } = setupFloors();
    tool().setKind('elevator');
    tool().placeStop({ x: 2, y: 2 });
    for (const floor of [f2, f3]) {
      tool().chooseFloor(floor);
      tool().placeStop({ x: 2, y: 2 });
    }
    expect(tool().draft).not.toBeNull();
    expect(project().project.connections[0]?.stops).toHaveLength(3);
    tool().chooseFloor(b1);
    tool().placeStop({ x: 2, y: 2 });
    expect(tool().draft).toBeNull();
    expect(project().project.connections[0]?.stops).toHaveLength(4);
  });

  it('finish() without a second stop creates nothing', () => {
    const { ground, f2 } = setupFloors();
    tool().placeStop({ x: 1, y: 1 });
    tool().chooseFloor(f2);
    tool().finish();
    expect(project().project.connections).toHaveLength(0);
    expect(project().activeFloorId).toBe(ground);
  });

  it('drops the draft when undo removes the connection being built', () => {
    const { f2, f3 } = setupFloors();
    tool().setKind('elevator');
    tool().placeStop({ x: 1, y: 1 });
    tool().chooseFloor(f2);
    tool().placeStop({ x: 1, y: 1 });
    expect(tool().draft?.connectionId).not.toBeNull();
    project().undo();
    expect(tool().draft).toBeNull();
    // Nothing breaks afterwards.
    tool().placeStop({ x: 1, y: 1 });
    tool().chooseFloor(f3);
    tool().placeStop({ x: 1, y: 1 });
    expect(project().project.connections).toHaveLength(1);
  });
});
