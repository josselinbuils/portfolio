import { type ToolDescriptor } from '../types/ToolDescriptor';
import { eraserDescriptor, pencilDescriptor } from './draw/eraserAndPencil';
import { polygonDescriptor, starDescriptor } from './draw/polygonStar';
import { circleDescriptor, rectDescriptor } from './draw/shapes';
import { objectDescriptor } from './object/object';
import { paintBucketDescriptor } from './paintBucket';
import { colorPickerDescriptor } from './palette/colorPicker';
import { lassoDescriptor } from './selection/lasso';
import { magicWandDescriptor } from './selection/magicWand';
import { selectDescriptor } from './selection/selection';
import { textDescriptor } from './text';

export const tools = [
  selectDescriptor,
  lassoDescriptor,
  magicWandDescriptor,
  pencilDescriptor,
  rectDescriptor,
  circleDescriptor,
  polygonDescriptor,
  starDescriptor,
  textDescriptor,
  paintBucketDescriptor,
  eraserDescriptor,
  objectDescriptor,
  colorPickerDescriptor,
] satisfies ToolDescriptor[];

export type Tool = (typeof tools)[number]['name'];
