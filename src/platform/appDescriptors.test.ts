import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { APP_DESCRIPTORS } from './appDescriptors';
import { PROD_BASE_URL } from './constants';
import { getAppPath } from './utils/getAppPath';

describe('APP_DESCRIPTORS', () => {
  it.each(APP_DESCRIPTORS)('gives a page and its picture to $name', (app) => {
    const { name } = app;

    // The pages are built from the names of these files
    expect(existsSync(`src/apps/${name}/${name}Descriptor.ts`)).toBe(true);
    expect(existsSync(`public/og/${name}.jpg`)).toBe(true);
    expect(readFileSync('public/sitemap.xml', 'utf8')).toContain(
      `<loc>${PROD_BASE_URL}${getAppPath(app)}</loc>`,
    );
  });
});
