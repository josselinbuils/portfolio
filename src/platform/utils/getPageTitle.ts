import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

/** Title of the page of an app, or of the home page. */
export function getPageTitle(appDescriptor?: AppDescriptor): string {
  return appDescriptor
    ? `${appDescriptor.name} · Josselin BUILS`
    : 'Josselin BUILS · Full-stack JavaScript developer';
}
