import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';

import { type WindowComponent } from '@/platform/components/Window/WindowComponent';

export type AppDescriptor = {
  /** Whether it opens what follows its name in the Terminal. */
  acceptsTarget?: boolean;
  description: string;
  factory: () => Promise<{ default: WindowComponent }>;
  icon: IconDefinition;
  iconScale?: number;
  /** Only there for the owner of the site. */
  isPrivate?: boolean;
  name: string;
};
