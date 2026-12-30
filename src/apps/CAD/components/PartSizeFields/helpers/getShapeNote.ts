import { type CataloguePart } from '../../../types/CataloguePart';

export const SMOOTH_THREAD_NOTE =
  'Its thread is a smooth cylinder: good to check a fit, not to print.';

const THREADED_TAGS = [
  'bolt',
  'nut',
  'screw',
  'standoff',
  'stud',
  'threaded-rod',
];

/** What the files of the catalogue do not draw. */
export function getShapeNote({
  attributes,
  tags,
}: CataloguePart): string | undefined {
  if ('teeth' in attributes) {
    return 'Its teeth are not drawn: good to check the room it takes, not to print.';
  }
  return tags.some((tag) => THREADED_TAGS.includes(tag))
    ? SMOOTH_THREAD_NOTE
    : undefined;
}
