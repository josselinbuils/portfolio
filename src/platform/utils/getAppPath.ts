import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

/** Address of an app, or of what it opens. */
export function getAppPath({ name }: AppDescriptor, target = ''): string {
  return `/app/${name}${target && `#${encodeURIComponent(target)}`}`;
}
