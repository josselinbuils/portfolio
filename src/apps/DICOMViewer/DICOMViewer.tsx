import { useState } from 'preact/hooks';

import { Select } from '@/platform/components/Select/Select';
import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { useStoredState } from '@/platform/hooks/useStoredState';

import { SelectDataset } from './components/SelectDataset/SelectDataset';
import classes from './DICOMViewer.module.css';
import { useDatasetList } from './hooks/useDatasetList';
import { useHasWebGPU } from './hooks/useHasWebGPU';
import { type DatasetDescriptor } from './interfaces/DatasetDescriptor';
import { layouts } from './layouts';
import { type Dataset } from './models/Dataset';
import { Viewport } from './models/Viewport';
import { get3DViewTypes } from './utils/get3DViewTypes';
import { hasDensities } from './utils/hasDensities';

const DICOMViewer: WindowComponent = ({
  active,
  windowRef,
  ...injectedWindowProps
}) => {
  const [descriptor, setDescriptor] = useState<DatasetDescriptor>();
  const [errorMessage, setErrorMessage] = useState<string>();
  const [layoutId, setLayoutId] = useStoredState('dicom-viewer-layout');
  const [viewport, setViewport] = useState<Viewport>();
  const { descriptors, reload } = useDatasetList(setErrorMessage);
  const hasWebGPU = useHasWebGPU();
  const layout = layouts.find(({ id }) => id === layoutId) ?? layouts[0];

  function openDataset(dataset: Dataset): void {
    try {
      changeViewport(
        Viewport.create(
          dataset,
          (hasDensities(dataset) && get3DViewTypes(dataset.frames).at(0)) ||
            'native',
        ),
      );
    } catch (error) {
      setErrorMessage('Unable to create viewport');
      console.error(error);
    }
  }

  function changeViewport(newViewport: Viewport): void {
    setErrorMessage(undefined);
    setViewport(newViewport);
  }

  function reloadList(): void {
    setErrorMessage(undefined);
    reload();
  }

  function selectDataset(newDescriptor: DatasetDescriptor | undefined): void {
    viewport?.dataset.destroy();
    setDescriptor(newDescriptor);
    setErrorMessage(undefined);
    setViewport(undefined);
  }

  function renderContent() {
    if (!hasWebGPU) {
      return (
        <p className={classes.unavailable}>
          <strong>WebGPU is not available</strong>
          DICOMViewer needs it to draw the scans. Try again in a recent browser,
          with its hardware acceleration turned on.
        </p>
      );
    }

    return (
      <>
        {viewport === undefined ? (
          <SelectDataset
            descriptor={descriptor}
            descriptors={descriptors}
            onDatasetLoaded={openDataset}
            onDatasetSelect={selectDataset}
            onError={setErrorMessage}
            onReload={reloadList}
          />
        ) : (
          <layout.Component
            active={active}
            descriptors={descriptors ?? []}
            onDatasetSelect={selectDataset}
            onError={setErrorMessage}
            onViewportChange={changeViewport}
            viewport={viewport}
          />
        )}
        {errorMessage && (
          <div className={classes.error} role="alert">
            {errorMessage}
          </div>
        )}
      </>
    );
  }

  return (
    <Window
      active={active}
      className={classes.window}
      minHeight={640}
      minWidth={1000}
      ref={windowRef}
      title="DICOMViewer"
      titleBarContent={
        viewport && (
          <Select
            className={classes.layoutSelect}
            label="Layout"
            onChange={setLayoutId}
            options={layouts.map(({ id, name }) => ({
              label: name,
              value: id,
            }))}
            value={layout.id}
          />
        )
      }
      titleClassName={classes.titleBar}
      {...injectedWindowProps}
    >
      <div className={classes.viewer}>{renderContent()}</div>
    </Window>
  );
};

export default DICOMViewer;
