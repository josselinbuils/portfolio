import { type FunctionComponent } from 'preact';

import { ReadingRoom } from './components/ReadingRoom/ReadingRoom';
import { Specimen } from './components/Specimen/Specimen';
import { type LayoutProps } from './interfaces/LayoutProps';

/** Ways to display a dataset, with the same look. */
export const layouts: {
  Component: FunctionComponent<LayoutProps>;
  /** With the choice of the layout, that the title bar shows otherwise. */
  hasOwnBar?: boolean;
  id: string;
  name: string;
}[] = [
  {
    Component: ReadingRoom,
    hasOwnBar: true,
    id: 'reading-room',
    name: 'Reading room',
  },
  { Component: Specimen, id: 'specimen', name: 'Specimen' },
];
