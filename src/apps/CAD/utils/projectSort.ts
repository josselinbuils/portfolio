import { type Project } from '../types/Project';

export type ProjectSort = keyof typeof PROJECT_SORTS;

export const PROJECT_SORTS = { name: 'Name', savedAt: 'Last update' };

const STORAGE_KEY = 'cad-editor-project-sort';

/** The last one that was chosen. */
export function loadProjectSort(): ProjectSort {
  return localStorage.getItem(STORAGE_KEY) === 'name' ? 'name' : 'savedAt';
}

export function saveProjectSort(sort: ProjectSort): void {
  localStorage.setItem(STORAGE_KEY, sort);
}

/** The last updated ones come first. */
export function sortProjects(
  projects: Project[],
  sort: ProjectSort,
): Project[] {
  return projects.toSorted((a, b) =>
    sort === 'name'
      ? a.name.localeCompare(b.name, undefined, { numeric: true })
      : b.savedAt.localeCompare(a.savedAt),
  );
}
