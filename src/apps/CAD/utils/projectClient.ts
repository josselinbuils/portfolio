import {
  type Project,
  type ProjectChange,
  type ProjectContent,
  type ProjectVersion,
  type Sample,
} from '../types/Project';

/** The page and the server are on the same site, which receives the cookie of the session. */
const API_URL = '/api/CAD';

type RequestOptions = {
  body?: unknown;
  method?: 'DELETE' | 'GET' | 'PATCH' | 'POST' | 'PUT';
  signal?: AbortSignal;
};

export class RequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'RequestError';
    this.status = status;
  }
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

export async function hasSession(): Promise<boolean> {
  const { isSignedIn } = await requestJSON<{ isSignedIn: boolean }>('/session');
  return isSignedIn;
}

/** Gives them back in this order. */
export async function orderProjects(projectIds: string[]): Promise<Project[]> {
  return requestJSON('/projects/order', {
    body: { ids: projectIds },
    method: 'PUT',
  });
}

export async function signIn(
  password: string,
  isRemembered: boolean,
): Promise<void> {
  await request('/session', {
    body: { isRemembered, password },
    method: 'POST',
  });
}

export async function signOut(isEverywhere: boolean): Promise<void> {
  await request(`/session${isEverywhere ? '?everywhere=true' : ''}`, {
    method: 'DELETE',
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

async function getMessage(response: Response): Promise<string> {
  try {
    const { error } = (await response.json()) as { error: string };
    return error;
  } catch {
    return `The server answered with an error (${response.status})`;
  }
}

async function request(
  path: string,
  { body, method = 'GET', signal }: RequestOptions = {},
): Promise<Response> {
  const response = await fetch(`${API_URL}${path}`, {
    ...(body !== undefined && {
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    }),
    method,
    signal,
  });

  if (!response.ok) {
    throw new RequestError(response.status, await getMessage(response));
  }
  return response;
}

async function requestJSON<Content>(
  path: string,
  options?: RequestOptions,
): Promise<Content> {
  return (await request(path, options)).json() as Promise<Content>;
}
