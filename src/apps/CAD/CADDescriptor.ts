import { faCube } from '@fortawesome/free-solid-svg-icons/faCube';

import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

export const CADDescriptor: AppDescriptor = {
  description: 'Parametric 3D CAD editor.',
  factory: () => import('./CAD'),
  icon: faCube,
  iconScale: 0.9,
  name: 'CAD',
};
