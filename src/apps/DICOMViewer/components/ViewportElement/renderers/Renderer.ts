import { type Awaitable } from '@/platform/interfaces/Awaitable';

import { type Viewport } from '../../../models/Viewport';

export type Renderer = {
  destroy?: () => void;
  init?: (
    viewport: Viewport,
    onProgress: (progress: number) => void,
  ) => Awaitable<void>;
  /** Whether rendering again would improve the image. */
  isConverging?: boolean;
  render: (viewport: Viewport) => Awaitable<void>;
};
