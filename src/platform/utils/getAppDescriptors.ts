// Open executor dynamically imported in Terminal so no cycle
import { APP_DESCRIPTORS } from '@/platform/appDescriptors';
import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';
import { useSessionStore } from '@/platform/services/session';

/** Finds an app by its name, whatever the case. */
export function getAppDescriptor(
  name: string,
  descriptors = getAvailableApps(),
): AppDescriptor | undefined {
  return descriptors.find(
    (descriptor) => descriptor.name.toLowerCase() === name.toLowerCase(),
  );
}

export function getAppDescriptors(): Record<string, AppDescriptor> {
  const descriptors: Record<string, AppDescriptor> = {};

  getAvailableApps()
    .sort((a, b) => (a.name.toLowerCase() > b.name.toLowerCase() ? 1 : -1))
    .forEach((descriptor) => {
      descriptors[descriptor.name.toLowerCase()] = descriptor;
    });

  return descriptors;
}

/** The private ones are only there for the owner. */
export function getAvailableApps(
  { isSignedIn } = useSessionStore.getState(),
): AppDescriptor[] {
  return APP_DESCRIPTORS.filter(({ isPrivate }) => isSignedIn || !isPrivate);
}
