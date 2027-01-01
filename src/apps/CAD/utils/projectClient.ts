import {
  type RequestOptions,
  request as sendRequest,
} from '@/platform/utils/request';

import { type Model } from '../types/Model';
import {
  type Project,
  type ProjectChange,
  type ProjectContent,
  type ProjectVersion,
  type Sample,
} from '../types/Project';
import { decodeModel, encodeModel } from './modelFile';

/** The page and the server are on the same site, which receives the cookie of the session. */
const API_URL = '/api/CAD';

/** Shown to the next ones who open this version, until they have built it. */
export async function addModel(
  projectId: string,
  version: number,
  model: Model,
): Promise<void> {
  await request(getModelPath(projectId, version), {
    body: await encodeModel(model),
    method: 'PUT',
  });
}

/** The server refuses it when the last version is not the base one anymore. */
export async function addVersion(
  projectId: string,
  content: ProjectContent & { baseVersion: number },
): Promise<Project> {
  return requestJSON(`/projects/${projectId}/versions`, {
    body: content,
    method: 'POST',
  });
}

export async function createProject(
  project: ProjectContent & { isSample: boolean; name: string },
): Promise<Project> {
  return requestJSON('/projects', { body: project, method: 'POST' });
}

export async function getDocument(
  projectId: string,
  version: number,
): Promise<string> {
  const response = await request(
    `/projects/${projectId}/versions/${version}/document`,
  );
  return response.text();
}

export async function getModel(
  projectId: string,
  version: number,
): Promise<Model | undefined> {
  return requestModel(getModelPath(projectId, version));
}

/** Some projects have none, when they were saved without the 3D view. */
export async function getPicture(
  projectId: string,
  version: number,
): Promise<Blob | undefined> {
  const response = await fetch(getPictureUrl(projectId, version));
  return response.ok ? response.blob() : undefined;
}

export function getPictureUrl(projectId: string, version: number): string {
  return `${API_URL}/projects/${projectId}/versions/${version}/picture`;
}

export async function getProjects(): Promise<Project[]> {
  return requestJSON('/projects');
}

export async function getSampleDocument(
  { id }: Sample,
  signal?: AbortSignal,
): Promise<string> {
  return (await request(`/samples/${id}/document`, { signal })).text();
}

export async function getSampleModel({
  id,
}: Sample): Promise<Model | undefined> {
  return requestModel(`/samples/${id}/model`);
}

/** The version is only there to ask for the new picture when it changes. */
export function getSamplePictureUrl({ id, version }: Sample): string {
  return `${API_URL}/samples/${id}/picture?version=${version}`;
}

export async function getSamples(signal?: AbortSignal): Promise<Sample[]> {
  return requestJSON('/samples', { signal });
}

export async function getVersions(
  projectId: string,
): Promise<ProjectVersion[]> {
  return requestJSON(`/projects/${projectId}/versions`);
}

/** Gives them back in this order. */
export async function orderProjects(projectIds: string[]): Promise<Project[]> {
  return requestJSON('/projects/order', {
    body: { ids: projectIds },
    method: 'PUT',
  });
}

export async function updateProject(
  projectId: string,
  change: ProjectChange,
): Promise<Project> {
  return requestJSON(`/projects/${projectId}`, {
    body: change,
    method: 'PATCH',
  });
}

function getModelPath(projectId: string, version: number): string {
  return `/projects/${projectId}/versions/${version}/model`;
}

async function request(
  path: string,
  options?: RequestOptions,
): Promise<Response> {
  return sendRequest(`${API_URL}${path}`, options);
}

async function requestJSON<Content>(
  path: string,
  options?: RequestOptions,
): Promise<Content> {
  return (await request(path, options)).json() as Promise<Content>;
}

/** Undefined when there is none: the bodies are then only shown once they are built. */
async function requestModel(path: string): Promise<Model | undefined> {
  try {
    return await decodeModel(await (await request(path)).arrayBuffer());
  } catch {
    return undefined;
  }
}
