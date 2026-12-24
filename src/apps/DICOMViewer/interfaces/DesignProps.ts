import { type Viewport } from '../models/Viewport';
import { type DatasetDescriptor } from './DatasetDescriptor';
import { type RendererType } from './RendererType';

export type DesignProps = {
  active: boolean;
  descriptors: DatasetDescriptor[];
  onDatasetSelect: (descriptor: DatasetDescriptor | undefined) => void;
  onError: (message: string) => void;
  onRendererTypeSwitch: (rendererType: RendererType) => void;
  onViewportChange: (viewport: Viewport) => void;
  viewport: Viewport;
};
