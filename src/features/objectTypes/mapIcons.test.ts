import { describe, expect, it } from 'vitest';
import { KITS } from '@/core/kits/kits';
import { MAP_ICON_IDS, mapIconPath } from './mapIcons';

describe('map icons', () => {
  it('every kit type uses a known map icon (or none)', () => {
    for (const kit of KITS) {
      for (const type of kit.types) expect(type.icon === '' || mapIconPath(type.icon) !== null, `${kit.id}.${type.key}`).toBe(true);
    }
  });

  it('unknown ids draw nothing', () => {
    expect(mapIconPath('no-such-icon')).toBeNull();
    expect(mapIconPath('toString')).toBeNull();
    expect(MAP_ICON_IDS.length).toBeGreaterThan(30);
  });
});
