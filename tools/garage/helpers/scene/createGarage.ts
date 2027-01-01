import { Group } from 'three';

import { createBench } from './createBench';
import { createBlackboard } from './createBlackboard';
import { createBuilding, createLamp, createSigns } from './createBuilding';
import { createFloor } from './createFloor';
import { createShelves } from './createShelves';
import { createStorage } from './createStorage';
import { createToolboard } from './createToolboard';

/** Its parts are placed in decimetres from the middle of the floor: to the right, up and towards us. */
export function createGarage(hasBlackboard: boolean): Group {
  const garage = new Group();

  garage.add(
    createFloor(),
    ...createBuilding(),
    ...createToolboard(),
    ...createBench(),
    ...createStorage(),
    ...createShelves(),
    ...createLamp(-34, -8),
    ...(hasBlackboard
      ? createBlackboard()
      : // They would hide it
        [...createSigns(), ...createLamp(0, -8), ...createLamp(34, -8)]),
  );
  garage.scale.setScalar(0.1);

  return garage;
}
