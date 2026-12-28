import { type Model } from '../types/Model';
import { type useCADStore } from './useCADStore';

type CADState = ReturnType<typeof useCADStore.getState>;

/** Model of a document until it is built. */
export const EMPTY_MODEL: Model = {
  bodies: [],
  errors: {},
  importedLabels: {},
  movedSketches: {},
  sketchPlanes: {},
};

/** Whether the last feature is a file whose bodies are not there yet. */
export function isImporting({
  draft,
  history,
  isBusy,
  model,
}: CADState): boolean {
  const feature = history.present.at(-1);

  return (
    isBusy &&
    !draft &&
    model !== undefined &&
    feature?.type === 'import' &&
    !(feature.id in model.errors) &&
    !model.bodies.some(({ id }) => id.startsWith(feature.id))
  );
}

/** Whether what was opened or imported cannot be seen yet. */
export function isLoading(state: CADState): boolean {
  const { isBusy, model } = state;

  return (
    isBusy &&
    (model === undefined || model === EMPTY_MODEL || isImporting(state))
  );
}
