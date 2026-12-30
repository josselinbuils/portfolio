import { afterEach, describe, expect, it, vi } from 'vitest';

import { SAMPLE_FEATURES } from '../store/sampleFeatures';
import {
  loadDocument,
  parseDocument,
  saveDocument,
  serialiseDocument,
} from './savedDocument';
import { getClosedShapes } from './sketchProfile';
import { containsPoint, getArea } from './sketchSides';

describe('savedDocument', () => {
  it('restores what was serialised', () => {
    const savedDocument = {
      draft: SAMPLE_FEATURES[0],
      features: SAMPLE_FEATURES,
      toggledIds: [SAMPLE_FEATURES[0].id],
    };
    expect(parseDocument(serialiseDocument(savedDocument))).toEqual(
      savedDocument,
    );
  });

  it.each([
    ['another version', { features: [], toggledIds: [], version: 0 }],
    ['no features', { toggledIds: [], version: 1 }],
    [
      'an unknown feature',
      { features: [{ type: 'loft' }], toggledIds: [], version: 1 },
    ],
  ])('ignores a document with %s', (_, content) => {
    expect(parseDocument(JSON.stringify(content))).toBeUndefined();
  });

  it('keeps the credit of a part, and the part without what is not one', () => {
    const credit = {
      id: 'iso4032_hex_nut_m3',
      licence: 'MIT',
      name: 'ISO 4032 M3',
      source: 'step.parts',
    };
    const model = {
      name: 'clip.stl',
      source: 'Thangs',
      sourceUrl: 'https://thangs.com/m/1',
    };
    const file = { data: '', format: 'step', name: 'Nut', type: 'import' };
    const content = {
      features: [
        { ...file, id: '1', part: credit },
        { ...file, id: '2', part: { ...credit, id: '<script>' } },
        { ...file, id: '3' },
        { ...file, id: '4', part: model },
        { ...file, id: '5', part: { ...model, sourceUrl: 'javascript:1' } },
      ],
      toggledIds: [],
      version: 2,
    };
    expect(parseDocument(JSON.stringify(content))?.features).toEqual([
      { ...file, id: '1', part: credit },
      { ...file, id: '2' },
      { ...file, id: '3' },
      { ...file, id: '4', part: model },
      { ...file, id: '5' },
    ]);
  });

  describe('from the first version', () => {
    const square = (x: number, width: number) => ({
      height: 20,
      type: 'rectangle' as const,
      width,
      x,
      y: 0,
    });
    const migrate = (profiles?: number[]) => {
      const sketch = {
        id: 'sketch',
        name: 'Sketch',
        offset: 0,
        plane: 'XY',
        // The first two overlap from 0 to 10, and the third one is a hole of the second one
        shapes: [
          square(0, 20),
          square(15, 30),
          { diameter: 4, type: 'circle', x: 20, y: 0 },
        ],
        type: 'sketch',
      } as const;
      const extrusion = {
        distance: 1,
        id: 'extrude',
        name: 'Extrude',
        operation: 'new',
        profiles,
        sketchId: 'sketch',
        targetId: '',
        throughAll: false,
        type: 'extrude',
      } as const;
      const migrated = parseDocument(
        JSON.stringify({
          features: [sketch, extrusion],
          toggledIds: [],
          version: 1,
        }),
      )!.features[1] as { profiles?: number[] };

      return {
        migrated,
        points: ([-5, 5, 15, 20] as const).map((x) => {
          const areas = getClosedShapes({ shapes: [...sketch.shapes] });
          // The smallest area around it
          const [area] = areas
            .map((shape, index) => ({ index, shape }))
            .filter(({ shape }) => containsPoint(shape, [x, 1]))
            .sort((a, b) => getArea(a.shape) - getArea(b.shape));

          return migrated.profiles?.includes(area.index);
        }),
      };
    };

    it('fills the same parts of the sketches', () => {
      expect(migrate([0]).points).toEqual([true, true, false, false]);
      expect(migrate([1]).points).toEqual([false, true, true, false]);
      expect(migrate([0, 1]).points).toEqual([true, true, true, false]);
      expect(migrate([1, 2]).points).toEqual([false, true, true, true]);
      expect(migrate([2]).points).toEqual([false, false, false, true]);
      expect(migrate([]).migrated.profiles).toEqual([]);
    });

    it('still fills what it did when nothing was picked', () => {
      expect(migrate().migrated.profiles).toBeUndefined();
    });
  });

  describe('in the browser', () => {
    const small = { draft: undefined, features: [], toggledIds: [] };
    const large = { ...small, toggledIds: ['a'.repeat(1000)] };

    function stubStorages(): void {
      const items = new Map<string, string>();
      const responses = new Map<string, Response>();

      vi.stubGlobal('localStorage', {
        getItem: (key: string) => items.get(key) ?? null,
        removeItem: (key: string) => items.delete(key),
        setItem: (key: string, value: string) => {
          if (value.length > 1000) {
            throw new Error('Full');
          }
          items.set(key, value);
        },
      });
      vi.stubGlobal('caches', {
        match: (url: string) => Promise.resolve(responses.get(url)?.clone()),
        open: () =>
          Promise.resolve({
            put: (url: string, response: Response) =>
              Promise.resolve(responses.set(url, response)),
          }),
      });
    }

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('keeps the documents too large for the local storage', async () => {
      stubStorages();
      await saveDocument(small);
      await saveDocument(large);

      expect(await loadDocument()).toEqual(large);
    });

    it('keeps the last document when it changes during a write', async () => {
      stubStorages();
      const write = saveDocument(large);
      await saveDocument(small);
      await write;

      expect(await loadDocument()).toEqual(small);
    });
  });
});
