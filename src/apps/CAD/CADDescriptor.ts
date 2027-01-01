import { faCube } from '@fortawesome/free-solid-svg-icons/faCube';

import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

export const CADDescriptor: AppDescriptor = {
  description: 'Parametric 3D CAD editor.',
  factory: async () => {
    // The kernel is long to load: it starts before the app waits for its document
    void import('./kernel/kernelClient').then(({ startKernel }) =>
      startKernel(),
    );
    return import('./CAD');
  },
  icon: faCube,
  iconScale: 0.9,
  name: 'CAD',
};
