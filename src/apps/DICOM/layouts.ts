import { type FunctionComponent } from 'preact';

import { CompactReadingRoom } from './components/ReadingRoom/CompactReadingRoom';
import { ReadingRoom } from './components/ReadingRoom/ReadingRoom';
import { Specimen } from './components/Specimen/Specimen';
import { type LayoutProps } from './interfaces/LayoutProps';

/** Ways to display a dataset, with the same look. */
export const layouts: {
  /** For the small screens, with the choice of the layout. */
  CompactComponent?: FunctionComponent<LayoutProps>;
  Component: FunctionComponent<LayoutProps>;
  id: string;
  name: string;
}[] = [
  {
    CompactComponent: CompactReadingRoom,
    Component: ReadingRoom,
    id: 'reading-room',
    name: 'Reading room',
  },
  { Component: Specimen, id: 'specimen', name: 'Specimen' },
];
