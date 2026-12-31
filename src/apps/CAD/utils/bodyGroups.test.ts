import { describe, expect, it } from 'vitest';

import { type BodyGroup, type Feature } from '../types/Feature';
import {
  getBodyGroups,
  getFollowedIds,
  getFollowers,
  groupBodies,
  sortByGroup,
} from './bodyGroups';

describe('bodyGroups', () => {
  const NEW_GROUP = { id: 'new', name: 'Group 1' };
  const WHEELS = { id: 'wheels', name: 'Wheels' };
  const CAR = { id: 'car', name: 'Car' };
  const car = {
    ...CAR,
    data: '',
    format: 'step',
    type: 'import',
  } as const satisfies Feature;
  const box: Feature = {
    bodyId: '',
    id: 'box',
    name: 'Box',
    operation: 'new',
    plane: 'XY',
    type: 'mirror',
  };
  const bodyIds = ['car', 'car/2', 'car/3', 'car/4', 'box'];
  /** Two of its bodies are wheels. */
  const carWithWheels: Feature = {
    ...car,
    bodyGroups: { 'car/2': [CAR, WHEELS], 'car/4': [CAR, WHEELS] },
  };

  const group = (features: Feature[], ids: string[]) =>
    groupBodies(getBodyGroups(features, bodyIds), ids, NEW_GROUP);

  const getIds = (path: BodyGroup[] | undefined) => path?.map(({ id }) => id);

  it('has a group for each file, under its current name', () => {
    const groups = getBodyGroups(
      [{ ...carWithWheels, name: 'Mazda' }, box],
      bodyIds,
    );

    expect(groups.get('car')).toEqual([{ id: 'car', name: 'Mazda' }]);
    expect(groups.get('car/2')).toEqual([{ id: 'car', name: 'Mazda' }, WHEELS]);
    expect(groups.get('box')).toEqual([]);
    expect(sortByGroup(groups, bodyIds)).toEqual([
      'car',
      'car/2',
      'car/4',
      'car/3',
      'box',
    ]);
  });

  it('forgets a group with a single body', () => {
    const groups = getBodyGroups([carWithWheels], ['car', 'car/2']);
    expect(getIds(groups.get('car/2'))).toEqual(['car']);
    expect(getBodyGroups([car], ['car']).get('car')).toEqual([]);
  });

  it('makes a group inside the file of its bodies', () => {
    const result = group([car, box], ['car/2', 'car/3']);

    expect(result?.group).toBe(NEW_GROUP);
    expect(getIds(result?.groups.get('car/2'))).toEqual(['car', 'new']);
    expect(getIds(result?.groups.get('car/3'))).toEqual(['car', 'new']);
  });

  it('takes the bodies out of their groups when they are not all in the same one', () => {
    const result = group([carWithWheels, box], ['car/2', 'box']);

    expect(getIds(result?.groups.get('car/2'))).toEqual(['new']);
    expect(getIds(result?.groups.get('box'))).toEqual(['new']);
  });

  it('adds bodies to the group that is selected with them', () => {
    const result = group([carWithWheels, box], ['car/3', 'car/2', 'car/4']);

    expect(result?.group).toEqual(WHEELS);
    for (const id of ['car/2', 'car/3', 'car/4']) {
      expect(getIds(result?.groups.get(id))).toEqual(['car', 'wheels']);
    }
    const added = group([carWithWheels, box], bodyIds);
    expect(added?.group).toEqual(CAR);
    expect(getIds(added?.groups.get('box'))).toEqual(['car']);
    expect(getIds(added?.groups.get('car/2'))).toEqual(['car', 'wheels']);
  });

  it('puts whole groups in the new one', () => {
    const SEATS = { id: 'seats', name: 'Seats' };
    const result = group(
      [
        {
          ...car,
          bodyGroups: {
            car: [CAR, SEATS],
            'car/2': [CAR, WHEELS],
            'car/3': [CAR, SEATS],
            'car/4': [CAR, WHEELS],
          },
        },
        box,
      ],
      ['car', 'car/2', 'car/3', 'car/4', 'box'],
    );
    expect(result?.group).toEqual(CAR);

    const loose = Object.fromEntries(
      [
        ['car', SEATS],
        ['car/3', SEATS],
        ['car/2', WHEELS],
        ['car/4', WHEELS],
      ].map(([id, own]) => [id, [own]]),
    ) as Record<string, BodyGroup[]>;
    const nested = group(
      [{ ...car, bodyGroups: loose }, box],
      bodyIds.slice(0, 4),
    );
    expect(nested?.group).toBe(NEW_GROUP);
    expect(getIds(nested?.groups.get('car'))).toEqual(['new', 'seats']);
    expect(getIds(nested?.groups.get('car/2'))).toEqual(['new', 'wheels']);
  });

  it('has nothing to do for a single body or for a whole group', () => {
    expect(group([car, box], ['car'])).toBeUndefined();
    expect(group([carWithWheels, box], ['car/2', 'car/4'])).toBeUndefined();
    expect(group([carWithWheels, box], bodyIds.slice(0, 4))).toBeUndefined();
  });

  it('moves the smallest group of a body with it', () => {
    const features = [carWithWheels, box];
    const follow = (bodyId: string, all = features) => {
      const followers = getFollowers(all, bodyIds, bodyId);
      return {
        ...followers,
        ids: getFollowedIds(all, bodyIds, bodyId, followers),
      };
    };

    expect(follow('car/4')).toEqual({
      ids: ['car/4', 'car/2'],
      isWhole: true,
      otherBodyIds: ['car/2'],
    });
    // The bodies of a file are not listed
    expect(follow('car')).toEqual({
      ids: bodyIds.slice(0, 4),
      isWhole: true,
      otherBodyIds: undefined,
    });
    expect(follow('box').ids).toEqual(['box']);

    const ungrouped = Object.fromEntries(bodyIds.map((id) => [id, []]));
    expect(follow('car', [{ ...car, bodyGroups: ungrouped }]).ids).toEqual([
      'car',
    ]);
  });
});
