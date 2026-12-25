import { type FunctionComponent } from 'preact';

import { LinkedPlanes } from './components/LinkedPlanes/LinkedPlanes';
import { ReadingRoom } from './components/ReadingRoom/ReadingRoom';
import { Specimen } from './components/Specimen/Specimen';
import { type LayoutProps } from './interfaces/LayoutProps';

/** Ways to display a dataset, with the same look. */
export const layouts: {
  Component: FunctionComponent<LayoutProps>;
  id: string;
  name: string;
}[] = [
  { Component: ReadingRoom, id: 'reading-room', name: 'Reading room' },
  { Component: LinkedPlanes, id: 'linked-planes', name: 'Linked planes' },
  { Component: Specimen, id: 'specimen', name: 'Specimen' },
];
