import { describe, expect, it } from 'vitest';

import { SAMPLE_FEATURES } from '../store/sampleFeatures';
import { parseDocument, serialiseDocument } from './savedDocument';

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
});
