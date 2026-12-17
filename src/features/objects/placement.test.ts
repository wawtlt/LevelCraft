import { describe, expect, it } from 'vitest';
import { nextObjectName } from './naming';
import { clickRect, dragRect, isClick } from './placement';

describe('dragRect', () => {
  it('snaps both corners to the grid when snapping is on', () => {
    expect(dragRect({ x: 1.2, y: 0.9 }, { x: 3.7, y: 3.1 }, { gridSize: 1, snap: true })).toEqual({
      x: 2.5,
      y: 2,
      width: 3,
      height: 2,
    });
  });

  it('keeps exact fractional corners when snapping is off', () => {
    expect(dragRect({ x: 0.5, y: 0.5 }, { x: 1.75, y: 1.25 }, { gridSize: 1, snap: false })).toEqual({
      x: 1.125,
      y: 0.875,
      width: 1.25,
      height: 0.75,
    });
  });

  it('works when dragging up-left', () => {
    expect(dragRect({ x: 4, y: 4 }, { x: 2, y: 3 }, { gridSize: 1, snap: true })).toEqual({
      x: 3,
      y: 3.5,
      width: 2,
      height: 1,
    });
  });

  it('returns null for a rectangle without area', () => {
    expect(dragRect({ x: 1.1, y: 1.1 }, { x: 1.3, y: 5 }, { gridSize: 1, snap: true })).toBeNull();
    expect(dragRect({ x: 1, y: 1 }, { x: 1, y: 5 }, { gridSize: 1, snap: false })).toBeNull();
  });
});

describe('clickRect', () => {
  it('fills the cell under the pointer with snapping', () => {
    expect(clickRect({ x: 2.3, y: -0.4 }, { gridSize: 1, snap: true })).toEqual({ x: 2.5, y: -0.5, width: 1, height: 1 });
    expect(clickRect({ x: 5, y: 5 }, { gridSize: 4, snap: true })).toEqual({ x: 6, y: 6, width: 4, height: 4 });
  });

  it('centers a one-cell square on the pointer without snapping', () => {
    expect(clickRect({ x: 2.3, y: -0.4 }, { gridSize: 1, snap: false })).toEqual({ x: 2.3, y: -0.4, width: 1, height: 1 });
  });
});

describe('isClick', () => {
  it('distinguishes clicks from drags', () => {
    expect(isClick({ x: 10, y: 10 }, { x: 12, y: 11 })).toBe(true);
    expect(isClick({ x: 10, y: 10 }, { x: 20, y: 10 })).toBe(false);
  });
});

describe('nextObjectName', () => {
  it('numbers after the highest existing name', () => {
    expect(nextObjectName('Rectangle', [])).toBe('Rectangle 1');
    expect(nextObjectName('Rectangle', ['Rectangle 1', 'Rectangle 7', 'Wall 9'])).toBe('Rectangle 8');
    expect(nextObjectName('矩形', ['矩形 2', '矩形 x', 'Rectangle 5'])).toBe('矩形 3');
  });
});

describe('clickRect with an object type size', () => {
  it('puts the top-left corner on the clicked cell (snap) or centers on the pointer', () => {
    expect(clickRect({ x: 2.4, y: 3.7 }, { gridSize: 1, snap: true }, { width: 6, height: 4 })).toEqual({ x: 5, y: 5, width: 6, height: 4 });
    expect(clickRect({ x: 2.4, y: 3.7 }, { gridSize: 1, snap: false }, { width: 1, height: 1 })).toEqual({ x: 2.4, y: 3.7, width: 1, height: 1 });
    expect(clickRect({ x: 2.4, y: 3.7 }, { gridSize: 1, snap: true }, { width: 1, height: 1 })).toEqual(clickRect({ x: 2.4, y: 3.7 }, { gridSize: 1, snap: true }));
  });
});
