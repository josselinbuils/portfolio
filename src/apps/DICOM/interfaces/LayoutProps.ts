import { type SelectProps } from '@/platform/components/Select/Select';

import { type Viewport } from '../models/Viewport';
import { type DatasetDescriptor } from './DatasetDescriptor';

export type LayoutProps = {
  active: boolean;
  descriptors: DatasetDescriptor[];
  layoutChoice: Pick<SelectProps, 'onChange' | 'options' | 'value'>;
  onDatasetSelect: (descriptor: DatasetDescriptor | undefined) => void;
  onError: (message: string) => void;
  onViewportChange: (viewport: Viewport) => void;
  viewport: Viewport;
};
