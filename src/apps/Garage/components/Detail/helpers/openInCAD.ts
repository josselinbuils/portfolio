import { CADDescriptor } from '@/apps/CAD/CADDescriptor';
import { windowManager } from '@/platform/services/windowManager/windowManager';

/**
 * Opens a project in the window of CAD, which asks first about what is not saved
 * there. The visitors can only open the samples.
 */
export async function openInCAD(projectId: string): Promise<void> {
  const cad = windowManager
    .getWindowInstances()
    .find(({ appDescriptor }) => appDescriptor === CADDescriptor);

  if (cad) {
    windowManager.showWindow(cad.id);
  } else {
    await windowManager.openApp(CADDescriptor);
  }
  const [
    { openSample, showError },
    { leaveDocument, loadSession, openProject },
    { useProjectStore },
    { getSamples },
  ] = await Promise.all([
    import('@/apps/CAD/store/actions'),
    import('@/apps/CAD/store/projectActions'),
    import('@/apps/CAD/store/useProjectStore'),
    import('@/apps/CAD/utils/projectClient'),
  ]);

  try {
    await loadSession();
    const project = useProjectStore
      .getState()
      .projects.find(
        ({ id, trashedAt }) => id === projectId && trashedAt === undefined,
      );

    if (project) {
      leaveDocument(() => openProject(project).catch(showError));
      return;
    }
    const sample = (await getSamples()).find(({ id }) => id === projectId);

    if (!sample) {
      throw new Error('This project is not public.');
    }
    leaveDocument(() => openSample(sample));
  } catch (error) {
    showError(error);
  }
}
