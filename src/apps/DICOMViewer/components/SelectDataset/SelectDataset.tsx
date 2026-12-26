import { type FunctionComponent } from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';

import { Spinner } from '@/platform/components/Spinner/Spinner';
import { useDynamicRef } from '@/platform/hooks/useDynamicRef';
import { cancelable } from '@/platform/utils/cancelable';

import { type DatasetDescriptor } from '../../interfaces/DatasetDescriptor';
import { Dataset } from '../../models/Dataset';
import { Button } from '../Button';
import { DatasetList } from '../DatasetList/DatasetList';
import { ProgressRing } from '../ProgressRing';
import classes from './SelectDataset.module.css';

const BYTES_PER_MB = 1e6;
const WAIT_FOR_FULL_PROGRESS_RING_DELAY_MS = 500;

export type SelectDatasetProps = {
  descriptor: DatasetDescriptor | undefined;
  descriptors: DatasetDescriptor[] | undefined;
  onDatasetLoaded: (dataset: Dataset) => void;
  onDatasetSelect: (descriptor: DatasetDescriptor | undefined) => void;
  onError: (message: string) => void;
  onReload: () => void;
};

export const SelectDataset: FunctionComponent<SelectDatasetProps> = ({
  descriptor,
  descriptors,
  onDatasetLoaded,
  onDatasetSelect,
  onError,
  onReload,
}) => {
  const [loadingProgress, setLoadingProgress] = useState(0);
  const listenersRef = useDynamicRef({ onDatasetLoaded, onDatasetSelect });

  useLayoutEffect(() => {
    if (descriptor === undefined) {
      return;
    }
    setLoadingProgress(0);

    const abortController = new AbortController();
    let timeoutID: number | undefined;
    const [framesPromise, cancelFramesPromise] = cancelable(
      import('./utils/loadFrames').then(async ({ loadFrames }) =>
        loadFrames(descriptor, setLoadingProgress, abortController.signal),
      ),
    );
    framesPromise
      .then((dicomFrames) => {
        // Be sure that 100% will be display on the progress ring
        timeoutID = window.setTimeout(
          () =>
            listenersRef.current.onDatasetLoaded(
              Dataset.create(descriptor.name, dicomFrames),
            ),
          WAIT_FOR_FULL_PROGRESS_RING_DELAY_MS,
        );
      })
      .catch((error: unknown) => {
        listenersRef.current.onDatasetSelect(undefined);
        onError('Unable to retrieve frames');
        console.error(error);
      });

    return () => {
      window.clearTimeout(timeoutID);
      cancelFramesPromise();
      abortController.abort();
    };
  }, [descriptor, listenersRef, onError]);

  if (descriptor !== undefined) {
    return (
      <div className={classes.loading}>
        <h1>{descriptor.name}</h1>
        <p>{(descriptor.size / BYTES_PER_MB).toFixed(1)} MB</p>
        <ProgressRing progress={loadingProgress} />
        <Button onClick={() => onDatasetSelect(undefined)}>Cancel</Button>
      </div>
    );
  }

  if (descriptors === undefined) {
    return <Spinner color="currentColor" />;
  }

  if (descriptors.length === 0) {
    return (
      <Button className={classes.retry} onClick={onReload}>
        Retry
      </Button>
    );
  }

  return (
    <div className={classes.selectDataset}>
      <h1>Select the dataset</h1>
      <DatasetList descriptors={descriptors} onSelect={onDatasetSelect} />
    </div>
  );
};
