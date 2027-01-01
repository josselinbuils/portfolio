import { CADDescriptor } from '@/apps/CAD/CADDescriptor';
import { windowManager } from '@/platform/services/windowManager/windowManager';

/** Opens a sample in the window of CAD, which asks first about what is not saved there. */
export async function openInCAD(sampleId: string): Promise<void> {
  const cad = windowManager
    .getWindowInstances()
    .find(({ appDescriptor }) => appDescriptor === CADDescriptor);

  if (cad) {
    windowManager.showWindow(cad.id);
  } else {
    await windowManager.openApp(CADDescriptor);
  }
  const [{ openSample, showError }, { leaveDocument }, { getSamples }] =
    await Promise.all([
      import('@/apps/CAD/store/actions'),
      import('@/apps/CAD/store/projectActions'),
      import('@/apps/CAD/utils/projectClient'),
    ]);

  try {
    const sample = (await getSamples()).find(({ id }) => id === sampleId);

    if (!sample) {
      throw new Error('This project is no longer online.');
    }
    leaveDocument(() => openSample(sample));
  } catch (error) {
    showError(error);
  }
}
