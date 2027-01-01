import { describe, expect, it } from 'vitest';
import {
  CRYSTAL_OPACITY,
  DARK_CRYSTAL_COLORS,
  LIGHT_CRYSTAL_COLORS,
  getCrystalColors,
  getCrystalTierConfig,
} from '../CrystalSnow';

describe('CrystalSnow configuration', () => {
  it('uses mobile config below 768px (360px, 390px, 767px)', () => {
    for (const width of [360, 390, 767]) {
      expect(getCrystalTierConfig(width)).toEqual({
        count: 18,
        minRadius: 4,
        maxRadius: 8,
        minSpeed: 50,
        maxSpeed: 100,
      });
    }
  });

  it('uses laptop config at or above 768px (768px, 1366px)', () => {
    for (const width of [768, 1366]) {
      expect(getCrystalTierConfig(width)).toEqual({
        count: 38,
        minRadius: 5,
        maxRadius: 11,
        minSpeed: 65,
        maxSpeed: 130,
      });
    }
  });

  it('uses exact light and dark mode palettes and 45% opacity', () => {
    expect(getCrystalColors('light')).toEqual(['#5B8DEF', '#7FB2F5', '#8E7CE8']);
    expect(getCrystalColors('dark')).toEqual(['#FFFFFF', '#CFE4FF']);
    expect(LIGHT_CRYSTAL_COLORS).toHaveLength(3);
    expect(DARK_CRYSTAL_COLORS).toHaveLength(2);
    expect(CRYSTAL_OPACITY).toBe(0.45);
  });
});
