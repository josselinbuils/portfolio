import { type Progress } from '../types/Progress';

export function getProgressCount({
  index,
  kind,
  total,
}: Exclude<Progress, { kind: 'download' }>): string {
  return `${kind === 'step' ? 'Step' : 'Body'} ${index + 1} of ${total}`;
}
