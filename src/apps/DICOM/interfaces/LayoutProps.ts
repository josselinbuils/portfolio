import { type SelectProps } from '@/platform/components/Select/Select';

import { type Viewport } from '../models/Viewport';
import { type DatasetDescriptor } from './DatasetDescriptor';

export type LayoutProps = {
  active: boolean;
  descriptors: DatasetDescriptor[];
  /** The window has no title bar on the small screens. */
  isCompact: boolean;
  layoutChoice: Pick<SelectProps, 'onChange' | 'options' | 'value'>;
  onDatasetSelect: (descriptor: DatasetDescriptor | undefined) => void;
  onError: (message: string) => void;
  onViewportChange: (viewport: Viewport) => void;
  /** Where a layout with its own bar puts it, once rendered. */
  titleBar: HTMLElement | null;
  viewport: Viewport;
};
