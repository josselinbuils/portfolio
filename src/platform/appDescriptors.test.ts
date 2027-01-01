import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { APP_DESCRIPTORS } from './appDescriptors';
import { PROD_BASE_URL } from './constants';
import { useSessionStore } from './services/session';
import { getAppDescriptor } from './utils/getAppDescriptors';
import { getAppPath } from './utils/getAppPath';

describe('APP_DESCRIPTORS', () => {
  it.each(APP_DESCRIPTORS.filter(({ isPrivate }) => !isPrivate))(
    'gives a page and its picture to $name',
    (app) => {
      const { name } = app;

      // The pages are built from the names of these files
      expect(existsSync(`src/apps/${name}/${name}Descriptor.ts`)).toBe(true);
      expect(existsSync(`public/og/${name}.jpg`)).toBe(true);
      expect(readFileSync('public/sitemap.xml', 'utf8')).toContain(
        `<loc>${PROD_BASE_URL}${getAppPath(app)}</loc>`,
      );
    },
  );

  it('only mentions the private apps to the owner', () => {
    const lists = ['public/sitemap.xml', 'public/llms.txt', 'README.md']
      .map((path) => readFileSync(path, 'utf8'))
      .join('');
    const names = APP_DESCRIPTORS.filter(({ isPrivate }) => isPrivate).map(
      ({ name }) => name,
    );

    expect(names).not.toHaveLength(0);

    for (const name of names) {
      expect(lists).not.toContain(name);
      expect(getAppDescriptor(name)).toBeUndefined();
      useSessionStore.setState({ isSignedIn: true });
      expect(getAppDescriptor(name)?.name).toBe(name);
      useSessionStore.setState({ isSignedIn: false });
    }
  });
});
