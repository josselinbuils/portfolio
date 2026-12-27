import { faCode } from '@fortawesome/free-solid-svg-icons/faCode';

import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

export const CodeDescriptor: AppDescriptor = {
  description: 'Collaborative code editor.',
  factory: () => import('./Code'),
  icon: faCode,
  iconScale: 0.85,
  name: 'Code',
};
