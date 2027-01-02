import { blobToBase64 } from '@/apps/shared/utils/blobToBase64';
import {
  isOwnerBrowser,
  loadSession as loadSiteSession,
  signIn as signInToSite,
  useSessionStore,
} from '@/platform/services/session';
import { RequestError } from '@/platform/utils/request';

import { type Project, type ProjectChange } from '../types/Project';
import {
  addModel,
  addVersion,
  createProject,
  getDocument,
  getModel,
  getPicture,
  getProjects,
  orderProjects,
  updateProject,
} from '../utils/projectClient';
import { PROJECT_EXTENSION } from '../utils/savedDocument';
import {
  exportProject,
  openJSON,
  saveInBrowser,
  serialiseCurrentDocument,
  showError,
  showModel,
} from './actions';
import { getDocumentLink, startDocument } from './documentLinks';
import { useCADStore } from './useCADStore';
import { followDownload } from './useProgressStore';
import {
  type OpenedVersion,
  type UnsentVersion,
  useProjectStore,
} from './useProjectStore';

/** What is kept in the browser, with the document. */
type SavedLink = Omit<OpenedVersion, 'json'> & {
  isSaved: boolean;
  /** Undefined when the document is not saved online. */
  projectId?: string;
};

const LINK_KEY = 'cad-editor-project';
const OFFLINE_STATUSES = [502, 503, 504];
const RETRY_MS = 30_000;

const { getState, setState } = useProjectStore;

let isSending = false;
let loading: Promise<void> | undefined;
/** Version of each project that the server has without its bodies. */
const modellessVersions = new Map<string, number>();
let retryId: ReturnType<typeof setTimeout> | undefined;
/** The last one of each project. */
const unsentVersions = new Map<string, UnsentVersion>();

loadLink();
window.addEventListener('online', () => {
  if (unsentVersions.size > 0) {
    void sendVersions();
  }
});
useCADStore.subscribe((state, previousState) => {
  if (
    state.draft !== previousState.draft ||
    state.history !== previousState.history ||
    state.toggledIds !== previousState.toggledIds
  ) {
    saveLink();
  }
  if (previousState.isBusy && !state.isBusy) {
    void sendModel();
  }
});
// The owner can also sign in or out from the Terminal
useSessionStore.subscribe(({ isSignedIn }, previousState) => {
  if (isSignedIn && !previousState.isSignedIn) {
    void loadSession();
  } else if (!isSignedIn) {
    forgetProjects();
  }
});
useProjectStore.subscribe((state, previousState) => {
  if (state.openedVersions !== previousState.openedVersions) {
    // Another tab may have kept its own document
    void saveInBrowser();
    saveLink();
  }
});

export async function changeProject(
  projectId: string,
  change: ProjectChange,
): Promise<void> {
  keepProject(await updateProject(projectId, change));
}

/** Another project with the same content, which is the one that is open from now on. */
export async function copyCurrentProject(name: string): Promise<void> {
  await createCurrentProject(name, false);
}

export async function copyProject(project: Project): Promise<void> {
  const { id, latestVersion, name } = project;
  const [document, picture] = await Promise.all([
    getDocument(id, latestVersion),
    getPicture(id, latestVersion),
  ]);
  const copy = await createProject({
    document,
    isSample: false,
    name: `${name} copy`,
    picture: picture && (await toPicture(picture)),
  });
  keepProject(copy);
}

/** Saves the open document online for the first time. */
export async function createCurrentProject(
  name: string,
  isSample: boolean,
): Promise<void> {
  const { dialog } = getState();
  const link = getDocumentLink(useCADStore.getState().history.present);
  const document = serialiseCurrentDocument();
  const project = await createProject({
    document,
    isSample,
    name,
    picture: await takePicture(),
  });

  link.projectId = project.id;
  setState({ dialog: undefined });
  keepProject(project);
  keepVersion(project.id, {
    baseVersion: project.latestVersion,
    json: document,
    version: project.latestVersion,
  });
  modellessVersions.set(project.id, project.latestVersion);
  void sendModel();

  if (dialog?.kind === 'create') {
    await dialog.next?.();
  }
}

/** What the open document is on the server. Undefined when it is not there. */
export function getCurrentProject(): Project | undefined {
  const { projectId } = getDocumentLink(useCADStore.getState().history.present);
  return getState().projects.find(
    ({ id, trashedAt }) => id === projectId && trashedAt === undefined,
  );
}

/** Whether the server has everything of the open document. */
export function isCurrentProjectSaved(projectId: string): boolean {
  return (
    getState().openedVersions[projectId]?.json === serialiseCurrentDocument()
  );
}

/** Replaces the open document, once told what to do with its changes when they are not saved. */
export function leaveDocument(next: () => unknown): void {
  if (hasUnsavedChanges()) {
    setState({ dialog: { kind: 'leave', next } });
  } else {
    void next();
  }
}

/** Finds the projects again when the owner is signed in. */
export async function loadSession(): Promise<void> {
  try {
    if (await loadSiteSession()) {
      await loadProjects();
    }
  } catch (error) {
    // The app also works offline
    console.error(error);
  }
}

/** Without a next project, it becomes the last one. */
export async function moveProject(
  projectId: string,
  nextProjectId: string | undefined,
): Promise<void> {
  const ids = getState().projects.map(({ id }) => id);
  const newIds = ids.filter((id) => id !== projectId);
  const index = newIds.findIndex((id) => id === nextProjectId);

  newIds.splice(index === -1 ? newIds.length : index, 0, projectId);
  sortProjects(newIds);

  try {
    setState({ projects: await orderProjects(newIds) });
  } catch (error) {
    sortProjects(ids);
    throw error;
  }
}

/** Without a version, opens the last one. */
export async function openProject(
  { id, latestVersion, name }: Project,
  version = latestVersion,
): Promise<void> {
  const model = getModel(id, version);
  openJSON(await followDownload(name, getDocument(id, version)), id);
  keepVersion(id, {
    baseVersion: latestVersion,
    json: serialiseCurrentDocument(),
    version,
  });
  void showProjectModel(id, version, model);
}

/** Another computer may have changed them. */
export async function refreshProjects(): Promise<void> {
  setState({ projects: await getProjects() });
}

/** Comes after what was saved from another computer, which stays in the versions. */
export async function saveAnyway(
  { id, latestVersion }: Project,
  unsentVersion: UnsentVersion,
): Promise<void> {
  keepVersion(id, {
    version: latestVersion,
    ...getState().openedVersions[id],
    baseVersion: latestVersion,
  });
  unsentVersions.set(id, unsentVersion);
  await sendVersions();
}

/** Online for the owner, in a file for the visitors. Then does what comes next, unless it failed. */
export async function saveProject(next?: () => unknown): Promise<void> {
  if (!getState().isSignedIn) {
    if (!isOwnerBrowser()) {
      exportProject();
      await next?.();
      return;
    }
    // The page may have been loaded without any connection
    await loadSession();
  }
  if (!getState().isSignedIn) {
    setState({
      dialog: { kind: 'signIn', next: () => saveProject(next) },
    });
    return;
  }
  const project = getCurrentProject();

  if (!project) {
    setState({ dialog: { kind: 'create', next } });
    return;
  }
  const { baseVersion, version } = getState().openedVersions[project.id] ?? {};

  // An older version becomes the last one, even without any change
  if (
    version !== baseVersion ||
    !isCurrentProjectSaved(project.id) ||
    unsentVersions.has(project.id)
  ) {
    unsentVersions.set(project.id, {
      document: serialiseCurrentDocument(),
      picture: await takePicture(),
      projectId: project.id,
    });
    await sendVersions();
  }
  if (!hasUnsavedChanges()) {
    await next?.();
  }
}

export async function signIn(
  password: string,
  isRemembered: boolean,
): Promise<void> {
  const { dialog } = getState();
  await signInToSite(password, isRemembered);
  await loadProjects();
  setState({ dialog: undefined });

  if (dialog?.kind === 'signIn') {
    await dialog.next?.();
  }
}

/** A file of each project, as they were last saved. */
export async function zipProjects(): Promise<Blob> {
  const { strToU8, zipSync } =
    await import('three/addons/libs/fflate.module.js');
  const files: Record<string, Uint8Array<ArrayBuffer>> = {};

  for (const { id, latestVersion, name, trashedAt } of getState().projects) {
    if (trashedAt === undefined) {
      const fileName = name.replace(/[\\/:*?"<>|]/g, '-');
      // Two projects can have the same name
      const path = Object.hasOwn(files, `${fileName}${PROJECT_EXTENSION}`)
        ? `${fileName} (${id})`
        : fileName;

      files[`${path}${PROJECT_EXTENSION}`] = strToU8(
        await getDocument(id, latestVersion),
      );
    }
  }
  return new Blob([zipSync(files)], { type: 'application/zip' });
}

/** The open document stays there. */
function forgetProjects(): void {
  unsentVersions.clear();
  clearTimeout(retryId);

  setState({
    dialog: undefined,
    isSignedIn: false,
    projects: [],
    saving: undefined,
  });
}

/** Asks what to do, unless the last version is this one: the connection was lost before the answer. */
async function handleConflict(version: UnsentVersion): Promise<void> {
  const { document, projectId } = version;

  try {
    await refreshProjects();
    const latestVersion = getState().projects.find(
      ({ id }) => id === projectId,
    )?.latestVersion;

    if (
      latestVersion !== undefined &&
      (await getDocument(projectId, latestVersion)) === document
    ) {
      keepVersion(projectId, {
        baseVersion: latestVersion,
        json: document,
        version: latestVersion,
      });
    } else {
      setState({ dialog: { kind: 'conflict', version } });
    }
  } catch (error) {
    showError(error);
  }
}

function handleSendError(error: unknown, version: UnsentVersion): void {
  const status = error instanceof RequestError ? error.status : undefined;

  if (status === undefined || OFFLINE_STATUSES.includes(status)) {
    setState({ saving: 'offline' });
    clearTimeout(retryId);
    retryId = setTimeout(() => void sendVersions(), RETRY_MS);
    return;
  }
  setState({ saving: undefined });

  if (status === 401) {
    setState({
      dialog: { kind: 'signIn', next: sendVersions },
      isSignedIn: false,
    });
    return;
  }
  unsentVersions.delete(version.projectId);

  if (status === 409) {
    void handleConflict(version);
  } else {
    showError(error);
  }
}

/** Whether opening another document would lose something. */
function hasUnsavedChanges(): boolean {
  const { draft, history } = useCADStore.getState();
  const features = history.present;
  const { projectId, savedFeatures } = getDocumentLink(features);

  if (projectId === undefined) {
    return (
      (features.length > 0 && features !== savedFeatures) ||
      (draft !== undefined && draft.past.length > 0)
    );
  }
  return (
    !isCurrentProjectSaved(projectId) &&
    // Sent later when it is offline
    unsentVersions.get(projectId)?.document !== serialiseCurrentDocument()
  );
}

/** Replaces a project. The new ones come last, and the new samples too, as on the server. */
function keepProject(project: Project): void {
  setState(({ projects }) => {
    const previous = projects.find(({ id }) => id === project.id);
    const isNewSample =
      project.sampleVersion !== undefined &&
      previous?.sampleVersion === undefined;

    return {
      projects:
        previous && !isNewSample
          ? projects.map((other) => (other === previous ? project : other))
          : [...projects.filter((other) => other !== previous), project],
    };
  });
}

function keepVersion(projectId: string, openedVersion: OpenedVersion): void {
  setState(({ openedVersions }) => ({
    openedVersions: { ...openedVersions, [projectId]: openedVersion },
  }));
}

/** Gives its project back to the document that was kept in the browser. */
function loadLink(): void {
  try {
    const link = JSON.parse(
      localStorage.getItem(LINK_KEY) ?? 'null',
    ) as SavedLink | null;

    if (link) {
      const { baseVersion, isSaved, projectId, version } = link;
      const documentLink = startDocument(
        useCADStore.getState().history.present,
        projectId,
      );

      if (projectId === undefined) {
        if (!isSaved) {
          documentLink.savedFeatures = undefined;
        }
        return;
      }
      keepVersion(projectId, {
        baseVersion,
        json: isSaved ? serialiseCurrentDocument() : undefined,
        version,
      });

      if (isSaved && isOwnerBrowser()) {
        void showProjectModel(projectId, version);
      }
    }
  } catch {
    // The storage is not available
  }
}

/** Only once for those who ask at the same time. */
async function loadProjects(): Promise<void> {
  loading ??= getProjects()
    .then((projects) => setState({ isSignedIn: true, projects }))
    .finally(() => {
      loading = undefined;
    });
  return loading;
}

function saveLink(): void {
  const { projectId } = getDocumentLink(useCADStore.getState().history.present);

  try {
    if (projectId === undefined) {
      localStorage.setItem(
        LINK_KEY,
        JSON.stringify({ isSaved: !hasUnsavedChanges() }),
      );
      return;
    }
    const openedVersion = getState().openedVersions[projectId];

    if (openedVersion) {
      const { baseVersion, version } = openedVersion;

      localStorage.setItem(
        LINK_KEY,
        JSON.stringify({
          baseVersion,
          isSaved: isCurrentProjectSaved(projectId),
          projectId,
          version,
        } satisfies SavedLink),
      );
    }
  } catch {
    // The document itself tells when the storage is not available
  }
}

/** Once the open version is built, so that the next ones who open it see it sooner. */
async function sendModel(): Promise<void> {
  const { draft, history, isBusy, model } = useCADStore.getState();
  const { projectId = '' } = getDocumentLink(history.present);
  const version = modellessVersions.get(projectId);

  if (
    version === undefined ||
    version !== getState().openedVersions[projectId]?.version ||
    !isCurrentProjectSaved(projectId) ||
    draft ||
    isBusy ||
    !model?.bodies.length
  ) {
    return;
  }
  modellessVersions.delete(projectId);

  try {
    await addModel(projectId, version, model);
  } catch (error) {
    // The project itself is saved
    console.error(error);
  }
}

async function sendVersions(): Promise<void> {
  // The current sending also takes what was just added
  if (isSending) {
    return;
  }
  isSending = true;
  clearTimeout(retryId);
  setState({ saving: 'running' });

  while (unsentVersions.size > 0) {
    const [version] = unsentVersions.values();
    const { document, picture, projectId } = version;

    try {
      const project = await addVersion(projectId, {
        baseVersion: getState().openedVersions[projectId]!.baseVersion,
        document,
        picture,
      });
      keepProject(project);
      keepVersion(projectId, {
        baseVersion: project.latestVersion,
        json: document,
        version: project.latestVersion,
      });
      modellessVersions.set(projectId, project.latestVersion);
      void sendModel();
    } catch (error) {
      handleSendError(error, version);
      break;
    }
    // Unless it was saved again meanwhile
    if (unsentVersions.get(projectId) === version) {
      unsentVersions.delete(projectId);
    }
  }
  if (unsentVersions.size === 0) {
    setState({ saving: undefined });
  }
  isSending = false;
}

/** The server gets its bodies once they are built, when it does not have them. */
async function showProjectModel(
  id: string,
  version: number,
  model = getModel(id, version),
): Promise<void> {
  void showModel(model);

  if (!(await model)) {
    modellessVersions.set(id, version);
    await sendModel();
  }
}

/** Before the server does it. */
function sortProjects(ids: string[]): void {
  setState(({ projects }) => ({
    projects: projects.toSorted(
      (a, b) => ids.indexOf(a.id) - ids.indexOf(b.id),
    ),
  }));
}

async function takePicture(): Promise<string | undefined> {
  const picture = await useCADStore.getState().scene?.takePicture();
  return picture && toPicture(picture);
}

/** Without the beginning of the data URL. */
async function toPicture(blob: Blob): Promise<string> {
  return (await blobToBase64(blob)).split(',')[1];
}
