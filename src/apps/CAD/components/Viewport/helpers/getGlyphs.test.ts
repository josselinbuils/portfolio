import { describe, expect, it } from 'vitest';

import { type SketchShape } from '../../../types/Feature';
import { avoidGlyphs, getGlyphs } from './getGlyphs';
import { getLabels } from './sketchShapes';

describe('avoidGlyphs', () => {
  const shape: SketchShape = {
    height: 10,
    type: 'rectangle',
    width: 20,
    x: 0,
    y: 0,
  };

  it('moves the size of a side below its constraints', () => {
    const [width, height] = getLabels(shape);
    const glyphs = getGlyphs(
      [shape],
      [
        {
          entities: [{ index: 0, kind: 'edge', shape: 0 }],
          type: 'horizontal',
        },
      ],
      [],
    );
    const [glyph] = glyphs;

    expect(glyph.point).toEqual(width.point);
    expect(avoidGlyphs(width, glyphs).offset[1]).toBeGreaterThan(
      glyph.offset[1] + 16,
    );
    expect(avoidGlyphs(height, glyphs)).toBe(height);
    expect(avoidGlyphs(width, [])).toBe(width);
  });
});
