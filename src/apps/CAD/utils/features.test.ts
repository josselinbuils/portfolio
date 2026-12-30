import { describe, expect, it } from 'vitest';

import { BODY_COLORS, MATERIALS } from '../constants';
import { type Feature, type FeatureOf, type SeatRef } from '../types/Feature';
import {
  getBodyLook,
  getBodyName,
  haveSameShapes,
  isVisible,
  nameScrews,
  toggleFace,
  toggleProfile,
  toggleTarget,
  usesSketch,
  withMaterial,
} from './features';

const extrusion: FeatureOf<'extrude'> = {
  distance: 10,
  id: 'extrude',
  name: 'Extrude',
  operation: 'cut',
  sketchId: 'first',
  targetId: 'a',
  throughAll: false,
  type: 'extrude',
};

describe('toggleFace', () => {
  const createRef = (bodyId: string, index: number): SeatRef => ({
    bodyId,
    center: [0, 0, 0],
    count: 6,
    index,
    kind: 'face',
  });
  const [top, side, other] = [
    createRef('a', 0),
    createRef('a', 1),
    createRef('b', 1),
  ];

  it('adds a face, or removes it', () => {
    const deletion: Feature = {
      faces: [top],
      id: 'deletion',
      name: 'Deletion',
      type: 'deleteFace',
    };

    expect(toggleFace(deletion, side).faces).toEqual([top, side]);
    expect(toggleFace(deletion, other).faces).toEqual([top, other]);
    expect(toggleFace(deletion, top).faces).toEqual([]);
  });

  it('hollows the body of the last face', () => {
    const hollow: Feature = {
      bodyId: 'a',
      faces: [top],
      id: 'hollow',
      name: 'Hollow',
      thickness: 2,
      type: 'hollow',
    };

    expect(toggleFace(hollow, side)).toMatchObject({
      bodyId: 'a',
      faces: [top, side],
    });
    expect(toggleFace(hollow, other)).toMatchObject({
      bodyId: 'b',
      faces: [other],
    });
  });
});

describe('toggleProfile', () => {
  const sketches = ['first', 'second'].map((id): Feature => ({
    id,
    name: id,
    offset: 0,
    plane: 'XY',
    shapes: [0, 20].map((x) => ({ diameter: 10, type: 'circle', x, y: 0 })),
    type: 'sketch',
  }));
  const toggle = (
    feature: FeatureOf<'extrude'>,
    sketchId: string,
    index: number,
  ) => toggleProfile(feature, { index, kind: 'profile', sketchId }, sketches);

  it('leaves out a part of the sketch', () => {
    const result = toggle(extrusion, 'first', 0);

    expect(result.profiles).toEqual([1]);
    expect(toggle(result, 'first', 0).profiles).toEqual([1, 0]);
  });

  it('adds the parts of another sketch, until none is left', () => {
    const one = toggle(extrusion, 'second', 1);
    const both = toggle(one, 'second', 0);

    expect(one.otherProfiles).toEqual([{ profiles: [1], sketchId: 'second' }]);
    expect(both.otherProfiles).toEqual([
      { profiles: [1, 0], sketchId: 'second' },
    ]);
    expect(toggle(one, 'second', 1).otherProfiles).toEqual([]);
    expect(
      toggle(
        { ...extrusion, otherProfiles: [{ sketchId: 'second' }] },
        'second',
        1,
      ).otherProfiles,
    ).toEqual([{ profiles: [0], sketchId: 'second' }]);
  });

  it('hides all the sketches it uses', () => {
    const feature = toggle(extrusion, 'second', 1);

    expect(usesSketch(feature, 'second')).toBe(true);
    expect(isVisible([...sketches, feature], [], 'second')).toBe(false);
    expect(isVisible([...sketches, extrusion], [], 'second')).toBe(true);
  });
});

describe('toggleTarget', () => {
  it('always keeps a body', () => {
    const both = toggleTarget(extrusion, 'b');

    expect(both).toMatchObject({ otherTargetIds: ['b'], targetId: 'a' });
    expect(toggleTarget(both, 'b')).toMatchObject({
      otherTargetIds: [],
      targetId: 'a',
    });
    expect(toggleTarget(both, 'a')).toMatchObject({
      otherTargetIds: [],
      targetId: 'b',
    });
    expect(toggleTarget(extrusion, 'a')).toMatchObject({
      otherTargetIds: [],
      targetId: 'a',
    });
  });
});

describe('features', () => {
  const file: Feature = {
    bodyLooks: {
      file: { color: '#112233' },
      'file/2': { material: 'brass' },
      'file/3': { color: '#445566', material: 'brass' },
      'file/4': { material: 'matte' },
    },
    bodyNames: { 'file/2': 'Lid' },
    data: '',
    format: 'step',
    id: 'file',
    name: 'Box.step',
    type: 'import',
  };

  it('names the bodies after their feature by default', () => {
    expect(
      ['file', 'file/2', 'file/3', 'other'].map((id) =>
        getBodyName([file], id),
      ),
    ).toEqual(['Box.step', 'Lid', 'Box.step (3)', 'Body']);
  });

  it('names the parts of a cut body after it', () => {
    const lid: FeatureOf<'lid'> = {
      bodyId: 'file/2',
      gap: 0.2,
      height: 10,
      id: 'cut',
      join: 'lip',
      lip: 4,
      name: 'Box and lid 1',
      pin: 5,
      plane: 'XY',
      type: 'lid',
    };

    expect(getBodyName([file, { ...lid, bodyId: 'file' }], 'cut')).toBe(
      'Box.step lid',
    );
    expect(
      ['cut', 'cut/2', 'cut/3'].map((id) =>
        getBodyName([file, { ...lid, join: 'pins' }], id),
      ),
    ).toEqual(['Lid part 2', 'Lid pin 1', 'Lid pin 2']);
  });

  it('completes the look of a body', () => {
    const ids = ['file', 'file/2', 'file/3', 'file/4', 'file/5', 'other'];

    expect(ids.map((id, index) => getBodyLook([file], id, index))).toEqual([
      { color: '#112233', material: 'plastic' },
      { color: MATERIALS.brass.color, material: 'brass' },
      { color: '#445566', material: 'brass' },
      { color: BODY_COLORS[3], material: 'matte' },
      { color: BODY_COLORS[4], material: 'plastic' },
      { color: BODY_COLORS[0], material: 'plastic' },
    ]);
  });

  it('names the screws after their size, unless the user has named them', () => {
    const screw: FeatureOf<'screw'> = {
      bodyNames: {
        screw: 'ISO 4762 M3 × 12',
        'screw/2': 'Long screw',
        'screw/nut1': 'ISO 4032 M3',
      },
      hasWasher: false,
      holes: [],
      id: 'screw',
      ignoredIds: [],
      isAll: true,
      isFlipped: false,
      name: 'Screw 1',
      type: 'screw',
    };
    const bodyNames = {
      screw: 'ISO 4762 M3 × 16',
      'screw/2': 'ISO 4762 M3 × 16 (2)',
    };
    const named = nameScrews([file, screw], { screw: { bodyNames } });

    expect(named).toEqual([
      file,
      { ...screw, bodyNames: { ...bodyNames, 'screw/2': 'Long screw' } },
    ]);
    // Nothing to save
    expect(nameScrews(named, { screw: { bodyNames } })[1]).toBe(named[1]);
    expect(nameScrews(named, {})[1]).toBe(named[1]);
  });

  it('makes the screws of steel and their inserts of brass', () => {
    const screw = { id: 'screw', type: 'screw' } as Feature;

    expect(
      ['screw', 'screw/nut2', 'screw/insert1'].map(
        (id) => getBodyLook([screw], id, 0).material,
      ),
    ).toEqual(['steel', 'steel', 'brass']);
  });

  it('only keeps the color with a material that has none', () => {
    expect(withMaterial({ color: '#112233' }, 'matte')).toEqual({
      color: '#112233',
      material: 'matte',
    });
    expect(withMaterial({ color: '#112233' }, 'brass')).toEqual({
      material: 'brass',
    });
  });

  it.each<[string, Feature[], boolean]>([
    ['nothing', [file], true],
    ['a name', [{ ...file, name: 'Lid' }], true],
    [
      'the names and the looks of the bodies',
      [{ ...file, bodyLooks: undefined, bodyNames: { file: 'Box' } }],
      true,
    ],
    ['a value', [{ ...file, data: 'data:,' }], false],
    ['an added value', [{ ...file, suppressed: true }], false],
    ['the number of features', [file, file], false],
  ])('tells whether the shapes are the same after changing %s', (...args) => {
    const [, features, areSame] = args;

    expect(haveSameShapes([file], features)).toBe(areSame);
    expect(haveSameShapes(features, [file])).toBe(areSame);
  });
});
