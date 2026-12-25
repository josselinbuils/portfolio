import { describe, expect, it } from 'vitest';

import { Dataset } from '../models/Dataset';
import { getAvailableViewTypes } from './getAvailableViewTypes';

describe('getAvailableViewTypes', () => {
  function createDataset(is3D: boolean): Dataset {
    const dataset = new Dataset({ frames: [], voxelSpacing: [1, 1, 1] });
    dataset.is3D = is3D;
    return dataset;
  }

  it('only offers the frames of a 2D dataset', () => {
    expect(getAvailableViewTypes(createDataset(false))).toEqual(['native']);
  });

  it('offers the vessels once a contrast product is found', () => {
    const dataset = createDataset(true);
    expect(getAvailableViewTypes(dataset)).toContain('bones');
    expect(getAvailableViewTypes(dataset)).toContain('oblique');
    expect(getAvailableViewTypes(dataset)).not.toContain('vessels');

    dataset.setHasContrast(true);
    expect(getAvailableViewTypes(dataset)).toContain('vessels');
  });
});
