import { type Box3 } from 'three';

import { type MaterialName } from '../materials';
import { type Field } from './fields';
import { type Patch } from './polygonise';

/** Something that a rider wears. */
export type Cloth = Shape & {
  color: string;
  material: MaterialName;
  patches?: Patch[];
  /** What multiplies its color. */
  wear?: Field;
};

export type Shape = {
  /** Around it, in metres. */
  box: Box3;
  field: Field;
};
