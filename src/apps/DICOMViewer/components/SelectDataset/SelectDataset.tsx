import { type FunctionComponent } from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';

import { Spinner } from '@/platform/components/Spinner/Spinner';
import { useDynamicRef } from '@/platform/hooks/useDynamicRef';
import { cancelable } from '@/platform/utils/cancelable';

import { type DatasetDescriptor } from '../../interfaces/DatasetDescriptor';
import { Dataset } from '../../models/Dataset';
import { DatasetList } from '../DatasetList/DatasetList';
import { ProgressRing } from './ProgressRing/ProgressRing';
import classes from './SelectDataset.module.css';

const WAIT_FOR_FULL_PROGRESS_RING_DELAY_MS = 500;

export type SelectDatasetProps = {
  descriptor: DatasetDescriptor | undefined;
  descriptors: DatasetDescriptor[] | undefined;
  onDatasetLoaded: (dataset: Dataset) => void;
  onDatasetSelect: (descriptor: DatasetDescriptor | undefined) => void;
  onError: (message: string) => void;
};

export const SelectDataset: FunctionComponent<SelectDatasetProps> = ({
  descriptor,
  descriptors,
  onDatasetLoaded,
  onDatasetSelect,
  onError,
}) => {
  const [loadingProgress, setLoadingProgress] = useState(0);
  const listenersRef = useDynamicRef({ onDatasetLoaded, onDatasetSelect });

  useLayoutEffect(() => {
    if (descriptor === undefined) {
      return;
    }
    setLoadingProgress(0);

    let timeoutID: number | undefined;
    const [framesPromise, cancelFramesPromise] = cancelable(
      import('./utils/loadFrames').then(async ({ loadFrames }) =>
        loadFrames(descriptor, setLoadingProgress),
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
    };
  }, [descriptor, listenersRef, onError]);

  if (descriptor !== undefined) {
    return (
      <ProgressRing
        className={classes.progressRing}
        color="currentColor"
        progress={loadingProgress}
        radius={50}
        thickness={4}
      />
    );
  }

  if (descriptors === undefined) {
    return <Spinner color="currentColor" />;
  }

  return (
    <div className={classes.selectDataset}>
      <h1>Select the dataset</h1>
      <DatasetList descriptors={descriptors} onSelect={onDatasetSelect} />
    </div>
  );
};
