import { type DatasetDescriptor } from '../../../interfaces/DatasetDescriptor';
import { type Viewport } from '../../../models/Viewport';

export type ReadingRoomProps = {
  active: boolean;
  descriptors: DatasetDescriptor[];
  onDatasetSelect: (descriptor: DatasetDescriptor | undefined) => void;
  onError: (message: string) => void;
  onViewportChange: (viewport: Viewport) => void;
  viewport: Viewport;
};
