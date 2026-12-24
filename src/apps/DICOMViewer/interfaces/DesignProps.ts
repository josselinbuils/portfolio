import { type Viewport } from '../models/Viewport';
import { type DatasetDescriptor } from './DatasetDescriptor';

export type DesignProps = {
  active: boolean;
  descriptors: DatasetDescriptor[];
  onDatasetSelect: (descriptor: DatasetDescriptor | undefined) => void;
  onError: (message: string) => void;
  onViewportChange: (viewport: Viewport) => void;
  viewport: Viewport;
};
