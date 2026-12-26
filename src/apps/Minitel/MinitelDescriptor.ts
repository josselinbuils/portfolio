import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';

import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

/** A screen above a keyboard that folds. */
const faMinitel = {
  icon: [
    512,
    512,
    [],
    '',
    'M96 32h320c26.5 0 48 21.5 48 48v240c0 26.5-21.5 48-48 48H96c-26.5 0-48-21.5-48-48V80c0-26.5 21.5-48 48-48zM136 88c-13.3 0-24 10.7-24 24v176c0 13.3 10.7 24 24 24h240c13.3 0 24-10.7 24-24V112c0-13.3-10.7-24-24-24zM77 400h358c11 0 20.7 7 24.3 17.3L488 480H24l28.7-62.7C56.3 407 66 400 77 400z',
  ],
  iconName: 'minitel',
  prefix: 'fas',
} as unknown as IconDefinition;

export const MinitelDescriptor: AppDescriptor = {
  acceptsTarget: true,
  description: 'Reddit and Hacker News reader.',
  factory: () => import('./Minitel'),
  icon: faMinitel,
  name: 'Minitel',
};
