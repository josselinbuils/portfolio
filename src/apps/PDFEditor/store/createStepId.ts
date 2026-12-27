import { type StepId } from '../types/Document';

let lastId = 0;

export function createStepId(): StepId {
  return ++lastId;
}
