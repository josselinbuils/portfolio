import { type Viewport } from '../../../models/Viewport';

/** Returns what undoes all the changes of a tool. */
export function saveState(viewports: Viewport[]): () => void {
  const [{ dataset }] = viewports;
  const { selectedMeasure } = dataset;
  const measures = dataset.measures.map((measure) => ({
    ends: [...measure.ends],
    measure,
  }));

  const restorers = viewports.map((viewport) => {
    const { camera, viewType, windowCenter, windowWidth } = viewport;
    const { baseFieldOfView, eyePoint, fieldOfView, lookPoint, upVector } =
      camera;

    return () => {
      Object.assign(camera, {
        baseFieldOfView,
        eyePoint,
        fieldOfView,
        lookPoint,
        upVector,
      });
      Object.assign(viewport, { viewType, windowCenter, windowWidth });
    };
  });

  return () => {
    restorers.forEach((restore) => restore());
    dataset.measures = measures.map(({ ends, measure }) =>
      Object.assign(measure, { ends }),
    );
    dataset.selectMeasure(selectedMeasure);
  };
}
