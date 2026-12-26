import { type useCADStore } from './useCADStore';

type CADState = ReturnType<typeof useCADStore.getState>;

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
