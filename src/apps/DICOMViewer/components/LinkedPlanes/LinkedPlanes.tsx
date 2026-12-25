import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { VIEW_TYPES_3D } from '../../constants';
import { useAvailableViewTypes } from '../../hooks/useAvailableViewTypes';
import { type LayoutProps } from '../../interfaces/LayoutProps';
import { type ViewType } from '../../interfaces/ViewType';
import { Viewport } from '../../models/Viewport';
import { switchViewType } from '../../utils/switchViewType';
import { DatasetMenu } from '../DatasetMenu';
import { ViewSelector } from '../ViewSelector';
import { Pane } from './components/Pane';
import classes from './LinkedPlanes.module.css';

export const LinkedPlanes: FunctionComponent<LayoutProps> = ({
  descriptors,
  onDatasetSelect,
  onError,
  onViewportChange,
  viewport,
}) => {
  const { dataset } = viewport;
  const [panes, setPanes] = useState(() => createPanes(viewport));
  // The enlarged pane shows the viewport kept from one layout to another
  const mainPane = panes.includes(viewport) ? viewport : panes[0];
  const [pane3D, ...planes] = panes;
  const viewTypes = useAvailableViewTypes(dataset).filter((viewType) =>
    VIEW_TYPES_3D.includes(viewType),
  );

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
        <DatasetMenu
          descriptors={descriptors}
          name={dataset.name}
          onSelect={onDatasetSelect}
        />
        {viewTypes.length > 0 && (
          <ViewSelector
            onSelect={switch3DView}
            viewType={pane3D.viewType}
            viewTypes={viewTypes}
          />
        )}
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
