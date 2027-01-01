import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';

import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

/** A clapperboard that plays. */
const faClapperboardPlay = {
  icon: [
    512,
    512,
    [],
    '',
    'M64 32h384c35.3 0 64 28.7 64 64v80H0V96c0-35.3 28.7-64 64-64zM104 80l-56 64h64l56-64zM232 80l-56 64h64l56-64zM360 80l-56 64h64l56-64zM0 208h512v208c0 35.3-28.7 64-64 64H64c-35.3 0-64-28.7-64-64zM196 268v152l136-76z',
  ],
  iconName: 'clapperboard-play',
  prefix: 'fas',
} as unknown as IconDefinition;

export const VideoDescriptor: AppDescriptor = {
  description: 'Video editor.',
  factory: () => import('./Video'),
  icon: faClapperboardPlay,
  name: 'Video',
};
