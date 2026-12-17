import { describe, expect, it } from 'vitest';
import type { Connection } from '@/core/model/schema';
import { routeSummary, stopLabel } from './labels';

const names = new Map([
  ['b1', 'B1F'],
  ['g', '1F'],
  ['f2', '2F'],
]);

function conn(kind: Connection['kind'], floors: string[], oneWay = false): Connection {
  return {
    id: 'c',
    kind,
    name: 'c',
    oneWay,
    stops: floors.map((floorId) => ({ floorId, x: 0, y: 0 })),
    properties: {},
  };
}

describe('stopLabel', () => {
  it('shows the other end for two-way links', () => {
    expect(stopLabel(conn('stairs', ['g', 'f2']), 0, names)).toBe('↔ 2F');
    expect(stopLabel(conn('stairs', ['g', 'f2']), 1, names)).toBe('↔ 1F');
  });

  it('lists every other stop for elevators', () => {
    expect(stopLabel(conn('elevator', ['b1', 'g', 'f2']), 1, names)).toBe('↔ B1F, 2F');
  });

  it('shows the direction for one-way links', () => {
    const drop = conn('drop', ['f2', 'b1'], true);
    expect(stopLabel(drop, 0, names)).toBe('→ B1F');
    expect(stopLabel(drop, 1, names)).toBe('← 2F');
  });

  it('copes with unknown floors', () => {
    expect(stopLabel(conn('stairs', ['g', 'gone']), 0, names)).toBe('↔ ?');
  });
});

describe('routeSummary', () => {
  it('joins floors with the direction arrow', () => {
    expect(routeSummary(conn('elevator', ['b1', 'g', 'f2']), names)).toBe('B1F ↔ 1F ↔ 2F');
    expect(routeSummary(conn('drop', ['f2', 'b1'], true), names)).toBe('2F → B1F');
  });
});
