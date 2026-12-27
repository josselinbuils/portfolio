import { type Shape3D } from 'replicad';

import { type KernelState } from './applyFeature';
import { type TimelineStep } from './rebuildTimeline';

type Steps = TimelineStep<KernelState>[];

/** The kernel's memory is not garbage collected. */
export function deleteUnusedShapes(steps: Steps, keptSteps: Steps): void {
  getShapes(steps)
    .difference(getShapes(keptSteps))
    .forEach((shape) => shape.delete());
}

function getShapes(steps: Steps): Set<Shape3D> {
  return new Set(
    steps.flatMap(({ state: { bodies, tools } }) => [
      ...bodies.values(),
      ...[...tools.values()].flatMap(({ solids }) => solids),
    ]),
  );
}
