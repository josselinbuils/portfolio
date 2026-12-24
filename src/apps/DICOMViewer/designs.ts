import { type FunctionComponent } from 'preact';

import { LinkedPlanes } from './components/LinkedPlanes/LinkedPlanes';
import linkedPlanesClasses from './components/LinkedPlanes/LinkedPlanes.module.css';
import { ReadingRoom } from './components/ReadingRoom/ReadingRoom';
import readingRoomClasses from './components/ReadingRoom/ReadingRoom.module.css';
import { Specimen } from './components/Specimen/Specimen';
import specimenClasses from './components/Specimen/Specimen.module.css';
import { type DesignProps } from './interfaces/DesignProps';

export const designs: {
  Component: FunctionComponent<DesignProps>;
  id: string;
  name: string;
  windowClassName: string;
}[] = [
  {
    Component: ReadingRoom,
    id: 'reading-room',
    name: 'Reading room',
    windowClassName: readingRoomClasses.window,
  },
  {
    Component: LinkedPlanes,
    id: 'linked-planes',
    name: 'Linked planes',
    windowClassName: linkedPlanesClasses.window,
  },
  {
    Component: Specimen,
    id: 'specimen',
    name: 'Specimen',
    windowClassName: specimenClasses.window,
  },
];
