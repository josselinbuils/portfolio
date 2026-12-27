import { faHeadphones } from '@fortawesome/free-solid-svg-icons/faHeadphones';

import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

export const MusicDescriptor: AppDescriptor = {
  description: 'Royalty free music player.',
  factory: () => import('./Music'),
  icon: faHeadphones,
  name: 'Music',
};
