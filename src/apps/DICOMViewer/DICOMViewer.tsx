import cn from 'classnames';
import { useState } from 'preact/hooks';

import { Select } from '@/platform/components/Select/Select';
import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { useStoredState } from '@/platform/hooks/useStoredState';

import { SelectDataset } from './components/SelectDataset/SelectDataset';
import { designs } from './designs';
import classes from './DICOMViewer.module.css';
import { useDatasetList } from './hooks/useDatasetList';
import { type DatasetDescriptor } from './interfaces/DatasetDescriptor';
import { type RendererType } from './interfaces/RendererType';
import { type Dataset } from './models/Dataset';
import { Viewport } from './models/Viewport';

const DICOMViewer: WindowComponent = ({
  active,
  windowRef,
  ...injectedWindowProps
}) => {
  const [descriptor, setDescriptor] = useState<DatasetDescriptor>();
  const [designId, setDesignId] = useStoredState('dicom-viewer-design');
  const [errorMessage, setErrorMessage] = useState<string>();
  const [rendererType, setRendererType] = useState<RendererType>(
    'gpu' in navigator ? 'WebGPU' : 'JavaScript',
  );
  const [viewport, setViewport] = useState<Viewport>();
  const descriptors = useDatasetList(setErrorMessage);
  const design = designs.find(({ id }) => id === designId) ?? designs[0];

  function openDataset(dataset: Dataset): void {
    try {
      changeViewport(
        Viewport.create(
          dataset,
          dataset.is3D ? 'bones' : 'native',
          rendererType,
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

  function selectDataset(newDescriptor: DatasetDescriptor | undefined): void {
    viewport?.dataset.destroy();
    setDescriptor(newDescriptor);
    setErrorMessage(undefined);
    setViewport(undefined);
  }

  function switchRendererType(newRendererType: RendererType): void {
    if (viewport !== undefined) {
      // The JavaScript renderer does not support the tissues
      const viewType =
        newRendererType === 'JavaScript' && viewport.viewType === 'tissues'
          ? 'bones'
          : viewport.viewType;

      changeViewport(
        viewport.clone({ rendererType: newRendererType, viewType }),
      );
    }
    setRendererType(newRendererType);
  }

  return (
    <Window
      active={active}
      className={cn(classes.window, design.windowClassName)}
      minHeight={640}
      minWidth={1000}
      ref={windowRef}
      title="DICOMViewer"
      titleBarContent={
        <Select
          className={classes.designSelect}
          label="Design"
          onChange={setDesignId}
          value={design.id}
        >
          {designs.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
      }
      titleClassName={classes.titleBar}
      {...injectedWindowProps}
    >
      <div className={classes.viewer}>
        {viewport === undefined ? (
          <SelectDataset
            descriptor={descriptor}
            descriptors={descriptors}
            onDatasetLoaded={openDataset}
            onDatasetSelect={selectDataset}
            onError={setErrorMessage}
          />
        ) : (
          <design.Component
            active={active}
            descriptors={descriptors ?? []}
            onDatasetSelect={selectDataset}
            onError={setErrorMessage}
            onRendererTypeSwitch={switchRendererType}
            onViewportChange={changeViewport}
            viewport={viewport}
          />
        )}
        {errorMessage && <div className={classes.error}>{errorMessage}</div>}
      </div>
    </Window>
  );
};

export default DICOMViewer;
