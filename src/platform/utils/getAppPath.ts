import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

export function getAppPath({ name }: AppDescriptor): string {
  return `/app/${name}`;
}
