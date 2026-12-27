import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';

import { HTTP_BAD_REQUEST, HTTP_NOT_FOUND } from '@/platform/api/constants';
import { HttpError } from '@/platform/api/HttpError';

import {
  type Project,
  type ProjectChange,
  type ProjectVersion,
  type Sample,
} from '../../types/Project';
import { DATA_PATH, HTTP_CONFLICT } from '../constants';
import { createQueue } from '../utils/createQueue';
import { readFile, readJSON, writeFile } from '../utils/files';
import { type PictureType } from './picture';

/** Already checked. */
export type NewVersion = {
  document: string;
  picture?: { content: Buffer; type: PictureType };
  stepCount: number;
};

type StoredProject = {
  createdAt: string;
  id: string;
  name: string;
  sampleVersion?: number;
  trashedAt?: string;
  versions: StoredVersion[];
};

type StoredVersion = ProjectVersion & { pictureType?: PictureType };

export const MAX_VERSION_COUNT = 50;
export const PROJECTS_PATH = path.join(DATA_PATH, 'projects');
export const TRASH_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;
const ID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/;

const compress = promisify(gzip);
/** The changes wait for each other, as each one starts from the last file. */
const enqueue = createQueue();

/** Refuses it when the project has changed since the version it was made from. */
export async function addVersion(
  id: string,
  baseVersion: number,
  version: NewVersion,
): Promise<Project> {
  return enqueue(async () => {
    const project = await getStoredProject(id);

    if (project.trashedAt !== undefined) {
      throw new HttpError(HTTP_NOT_FOUND, 'This project is in the trash');
    }
    if (getLatestVersion(project).number !== baseVersion) {
      throw new HttpError(HTTP_CONFLICT, 'This project has changed');
    }
    return writeVersion(project, version);
  });
}

export async function createProject(
  name: string,
  isSample: boolean,
  version: NewVersion,
): Promise<Project> {
  return enqueue(async () =>
    writeVersion(
      {
        createdAt: new Date().toISOString(),
        id: randomUUID(),
        name,
        ...(isSample && { sampleVersion: 1 }),
        versions: [],
      },
      version,
    ),
  );
}

/** Compressed. */
export async function getDocument(
  id: string,
  version: number,
): Promise<Buffer> {
  const { number } = getStoredVersion(await getStoredProject(id), version);
  return checkFile(await readFile(getDocumentPath(id, number)));
}

export async function getPicture(
  id: string,
  version: number,
): Promise<{ content: Buffer; type: PictureType }> {
  const { number, pictureType } = getStoredVersion(
    await getStoredProject(id),
    version,
  );
  return {
    content: checkFile(
      pictureType && (await readFile(getPicturePath(id, number))),
    ),
    type: pictureType!,
  };
}

/** Version that the visitors see. */
export async function getSampleVersion(id: string): Promise<number> {
  const { sampleVersion, trashedAt } = await getStoredProject(id);

  if (sampleVersion === undefined || trashedAt !== undefined) {
    // Says nothing about the projects that are not samples
    throw createNotFoundError();
  }
  return sampleVersion;
}

/** The last one comes first. */
export async function getVersions(id: string): Promise<ProjectVersion[]> {
  const { versions } = await getStoredProject(id);

  return versions
    .map(({ number, savedAt, stepCount }) => ({ number, savedAt, stepCount }))
    .reverse();
}

/** The last saved one comes first. The ones that were in the trash for too long are deleted. */
export async function listProjects(): Promise<Project[]> {
  const projects = await enqueue(deleteOldTrash);

  return projects
    .map(toProject)
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

/** In the order they were created. */
export async function listSamples(): Promise<Sample[]> {
  return (await readProjects())
    .filter(({ trashedAt }) => trashedAt === undefined)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .flatMap(({ id, name, sampleVersion }) =>
      sampleVersion === undefined ? [] : [{ id, name, version: sampleVersion }],
    );
}

export async function updateProject(
  id: string,
  { isTrashed, name, sampleVersion }: ProjectChange,
): Promise<Project> {
  return enqueue(async () => {
    const project = await getStoredProject(id);

    if (typeof sampleVersion === 'number') {
      getStoredVersion(project, sampleVersion);
    }
    const newProject: StoredProject = {
      ...project,
      ...(name !== undefined && { name }),
      ...(sampleVersion !== undefined && {
        sampleVersion: sampleVersion ?? undefined,
      }),
      ...(isTrashed !== undefined && {
        trashedAt: isTrashed
          ? (project.trashedAt ?? new Date().toISOString())
          : undefined,
      }),
    };
    await writeProject(newProject);
    return toProject(newProject);
  });
}

function checkFile(content: Buffer | undefined): Buffer {
  if (!content) {
    throw createNotFoundError();
  }
  return content;
}

function createNotFoundError(): HttpError {
  return new HttpError(HTTP_NOT_FOUND, 'Not found');
}

async function deleteOldTrash(): Promise<StoredProject[]> {
  const projects = await readProjects();
  const isOld = ({ trashedAt }: StoredProject) =>
    trashedAt !== undefined &&
    Date.now() - Date.parse(trashedAt) > TRASH_DAYS * DAY_MS;

  for (const { id } of projects.filter(isOld)) {
    await fs.rm(getProjectPath(id), { recursive: true });
  }
  return projects.filter((project) => !isOld(project));
}

function getDocumentPath(id: string, version: number): string {
  return path.join(getProjectPath(id), `${version}.cad.gz`);
}

function getLatestVersion({ versions }: StoredProject): StoredVersion {
  return versions[versions.length - 1];
}

function getPicturePath(id: string, version: number): string {
  return path.join(getProjectPath(id), `${version}.picture`);
}

/** The id may come from anyone. */
function getProjectPath(id: string): string {
  if (!ID.test(id)) {
    throw new HttpError(HTTP_BAD_REQUEST, 'Invalid project');
  }
  return path.join(PROJECTS_PATH, id);
}

async function getStoredProject(id: string): Promise<StoredProject> {
  const project = await readJSON<StoredProject>(
    path.join(getProjectPath(id), 'project.json'),
  );

  if (!project) {
    throw createNotFoundError();
  }
  return project;
}

function getStoredVersion(
  { versions }: StoredProject,
  version: number,
): StoredVersion {
  const storedVersion = versions.find(({ number }) => number === version);

  if (!storedVersion) {
    throw createNotFoundError();
  }
  return storedVersion;
}

async function readProjects(): Promise<StoredProject[]> {
  let ids: string[];

  try {
    ids = await fs.readdir(PROJECTS_PATH);
  } catch {
    // There is none yet
    return [];
  }
  const projects = await Promise.all(
    ids
      .filter((id) => ID.test(id))
      .map(async (id) =>
        readJSON<StoredProject>(path.join(getProjectPath(id), 'project.json')),
      ),
  );
  return projects.filter((project) => project !== undefined);
}

function toProject(project: StoredProject): Project {
  const { id, name, sampleVersion, trashedAt } = project;
  const { number, savedAt } = getLatestVersion(project);

  return { id, latestVersion: number, name, sampleVersion, savedAt, trashedAt };
}

async function writeProject(project: StoredProject): Promise<void> {
  await writeFile(
    path.join(getProjectPath(project.id), 'project.json'),
    JSON.stringify(project, null, 2),
  );
}

async function writeVersion(
  project: StoredProject,
  { document, picture, stepCount }: NewVersion,
): Promise<Project> {
  const { id, sampleVersion } = project;
  const number = (project.versions.at(-1)?.number ?? 0) + 1;
  const versions: StoredVersion[] = [
    ...project.versions,
    {
      number,
      pictureType: picture?.type,
      savedAt: new Date().toISOString(),
      stepCount,
    },
  ];
  // The one of the visitors is not a part of the last ones for ever
  const keptVersions = versions.filter(
    (version, index) =>
      index >= versions.length - MAX_VERSION_COUNT ||
      version.number === sampleVersion,
  );
  const newProject = { ...project, versions: keptVersions };

  await writeFile(getDocumentPath(id, number), await compress(document));

  if (picture) {
    await writeFile(getPicturePath(id, number), picture.content);
  }
  // Last, so that it never lists a missing file
  await writeProject(newProject);

  for (const version of versions) {
    if (!keptVersions.includes(version)) {
      await fs.rm(getDocumentPath(id, version.number), { force: true });
      await fs.rm(getPicturePath(id, version.number), { force: true });
    }
  }
  return toProject(newProject);
}
