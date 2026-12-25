import { describe, expect, it } from 'vitest';

import { designs } from '../designs';
import { findTheme } from './findTheme';

describe('findTheme', () => {
  function getIds(themeId: string | null): string[] {
    const { design, skin } = findTheme(themeId);
    return [design.id, skin.id];
  }

  it('finds a design and its skin', () => {
    expect(getIds('chrome/roseGold')).toEqual(['chrome', 'roseGold']);
  });

  it('falls back to the first skin of the design', () => {
    expect(getIds('candy')).toEqual(['candy', 'lagoon']);
    expect(getIds('candy/brass')).toEqual(['candy', 'lagoon']);
  });

  it('falls back to the default theme', () => {
    expect(getIds(null)).toEqual(['chrome', 'mercury']);
    expect(getIds('unknown/roseGold')).toEqual(['chrome', 'roseGold']);
  });

  it('has a class for the skins of every design', () => {
    for (const { classes, skins } of designs) {
      for (const { id } of skins) {
        expect(classes[id]).toBeDefined();
      }
    }
  });
});
