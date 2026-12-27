import { type Box } from './Geometry';
import { type PageId } from './Page';

/** Only http, https and mailto addresses are given. */
export type LinkTarget =
  | { pageId: PageId; type: 'page'; y: number }
  | { type: 'address'; url: string };

export type OutlineItem = {
  children: OutlineItem[];
  isOpen: boolean;
  target?: LinkTarget;
  title: string;
};

export type PageLink = {
  box: Box;
  target: LinkTarget;
};
