import { faRedditAlien } from '@fortawesome/free-brands-svg-icons/faRedditAlien';

import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

export const RedditDescriptor: AppDescriptor = {
  description:
    'Reddit in pictures on a Minitel, the French terminal of the 1980s.',
  factory: () => import('./Reddit'),
  icon: faRedditAlien,
  iconScale: 1.1,
  name: 'Reddit',
};
