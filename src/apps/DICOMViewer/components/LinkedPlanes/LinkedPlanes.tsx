import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { VIEW_TYPE_LABELS, VIEW_TYPES_3D } from '../../constants';
import { useAvailableViewTypes } from '../../hooks/useAvailableViewTypes';
import { type DesignProps } from '../../interfaces/DesignProps';
import { type ViewType } from '../../interfaces/ViewType';
import { Viewport } from '../../models/Viewport';
import { switchViewType } from '../../utils/switchViewType';
import { Pane } from './components/Pane';
import classes from './LinkedPlanes.module.css';

export const LinkedPlanes: FunctionComponent<DesignProps> = ({
  onDatasetSelect,
  onError,
  onViewportChange,
  viewport,
}) => {
  const { dataset } = viewport;
  const [panes, setPanes] = useState(() => createPanes(viewport));
  // The enlarged pane shows the viewport kept from a design to another
  const mainPane = panes.includes(viewport) ? viewport : panes[0];
  const [pane3D, ...planes] = panes;
  const viewTypes = useAvailableViewTypes(dataset);

  function switch3DView(viewType: ViewType): void {
    const newPane3D = switchViewType(pane3D, viewType);
    setPanes([newPane3D, ...planes]);

    if (mainPane === pane3D) {
      onViewportChange(newPane3D);
    }
  }

  return (
    <div className={classes.linkedPlanes}>
      <nav className={classes.nav}>
        <button onClick={() => onDatasetSelect(undefined)} type="button">
          All datasets
        </button>
        <strong>{dataset.name}</strong>
        <div className={classes.views3D}>
          {VIEW_TYPES_3D.filter((viewType) => viewTypes.includes(viewType)).map(
            (viewType) => (
              <button
                aria-pressed={viewType === pane3D.viewType}
                key={viewType}
                onClick={() => switch3DView(viewType)}
                type="button"
              >
                {VIEW_TYPE_LABELS[viewType]}
              </button>
            ),
          )}
        </div>
      </nav>
      <main className={cn(classes.panes, { [classes.single]: !dataset.is3D })}>
        {panes.map((pane) => (
          <Pane
            key={pane === pane3D ? '3D' : pane.viewType}
            onEnlarge={
              pane === mainPane ? undefined : () => onViewportChange(pane)
            }
            onError={onError}
            planes={planes}
            viewport={pane}
          />
        ))}
      </main>
    </div>
  );
};

/** The 3D view then the planes, or the only view of a 2D dataset. */
function createPanes(mainViewport: Viewport): Viewport[] {
  const { dataset, viewType, windowCenter, windowWidth } = mainViewport;

  if (!dataset.is3D) {
    return [mainViewport];
  }

  return [
    mainViewport.is3D() ? mainViewport : Viewport.create(dataset, 'bones'),
    ...(['axial', 'coronal', 'sagittal'] satisfies ViewType[]).map((plane) =>
      plane === viewType
        ? mainViewport
        : Viewport.create(dataset, plane).clone({
            windowCenter,
            windowWidth,
          }),
    ),
  ];
}
