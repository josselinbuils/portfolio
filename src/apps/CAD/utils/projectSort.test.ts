import { describe, expect, it } from 'vitest';

import { type Project } from '../types/Project';
import { sortProjects } from './projectSort';

describe('sortProjects', () => {
  const projects = [
    ['Box 10', '2026-12-27T09:00:00.000Z'],
    ['hook', '2026-12-27T17:00:00.000Z'],
    ['Box 2', '2026-11-30T20:00:00.000Z'],
  ].map(([name, savedAt]): Project => ({
    id: name,
    latestVersion: 1,
    name,
    savedAt,
  }));
  const getNames = (...parameters: Parameters<typeof sortProjects>) =>
    sortProjects(...parameters).map(({ name }) => name);

  it('starts with the last updated ones, or follows their names', () => {
    expect(getNames(projects, 'savedAt')).toEqual(['hook', 'Box 10', 'Box 2']);
    expect(getNames(projects, 'name')).toEqual(['Box 2', 'Box 10', 'hook']);
  });
});
