import { faVolleyball } from '@fortawesome/free-solid-svg-icons/faVolleyball';

import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

export const VolleyballDescriptor: AppDescriptor = {
  description: 'Volleyball match statistics.',
  factory: () => import('./Volleyball'),
  icon: faVolleyball,
  iconScale: 0.9,
  name: 'Volleyball',
};
