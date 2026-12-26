import { describe, expect, it } from 'vitest';

import { Dataset } from '../models/Dataset';
import { type Frame } from '../models/Frame';
import { getAvailableViewTypes } from './getAvailableViewTypes';

describe('getAvailableViewTypes', () => {
  function createDataset(is3D: boolean, modality = 'CT'): Dataset {
    const dicom = {
      imageOrientation: [],
      imagePosition: [],
      modality,
      pixelSpacing: [],
    };
    const frames = Array.from(
      { length: 31 },
      () => ({ dicom }) as unknown as Frame,
    );
    const dataset = new Dataset({ frames, voxelSpacing: [1, 1, 1] });
    dataset.is3D = is3D;
    return dataset;
  }

  it('only offers the frames of a 2D dataset', () => {
    expect(getAvailableViewTypes(createDataset(false))).toEqual(['native']);
  });

  it('leaves out what needs the densities of a CT scan', () => {
    expect(getAvailableViewTypes(createDataset(true, 'MR'))).toEqual([
      'native',
      'axial',
      'coronal',
      'sagittal',
      'oblique',
      'skin',
      'cut',
    ]);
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
