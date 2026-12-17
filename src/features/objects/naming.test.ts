import { describe, expect, it } from 'vitest';
import { nextObjectName } from './naming';

describe('nextObjectName', () => {
  it('starts at 1', () => {
    expect(nextObjectName('Rectangle', [])).toBe('Rectangle 1');
  });

  it('continues after the highest number in use, ignoring other names', () => {
    expect(nextObjectName('Rectangle', ['Rectangle 2', 'Rectangle 7', 'Lobby', 'Rectangle x', 'Rectangle 3b'])).toBe(
      'Rectangle 8',
    );
  });

  it('only matches the exact label', () => {
    expect(nextObjectName('Stairs', ['Stairs 1', 'Stairs case 5', 'Stairs1'])).toBe('Stairs 2');
  });
});
