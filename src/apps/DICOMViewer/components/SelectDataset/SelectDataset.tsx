import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';

import { Spinner } from '@/platform/components/Spinner/Spinner';
import { cancelable } from '@/platform/utils/cancelable';
import { preloadImage } from '@/platform/utils/preloadImage';

import { type DatasetDescriptor } from '../../interfaces/DatasetDescriptor';
import { Dataset } from '../../models/Dataset';
import { ProgressRing } from './ProgressRing/ProgressRing';
import classes from './SelectDataset.module.css';
import { loadDatasetList } from './utils/loadDatasetList';

const WAIT_FOR_FULL_PROGRESS_RING_DELAY_MS = 500;

export type SelectDatasetProps = {
  onDatasetSelected: (dataset: Dataset) => void;
  onError: (message: string) => void;
};

export const SelectDataset: FunctionComponent<SelectDatasetProps> = ({
  onDatasetSelected,
  onError,
}) => {
  const [datasetDescriptor, setDatasetDescriptor] =
    useState<DatasetDescriptor>();
  const [datasetDescriptors, setDatasetDescriptors] = useState<
    DatasetDescriptor[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [loadingProgress, setLoadingProgress] = useState(0);

  useEffect(() => {
    const [datasetsPromise, cancelDatasetsPromise] =
      cancelable(loadDatasetList());
    datasetsPromise
      .then(async (descriptors) => {
        await Promise.all(
          descriptors.flatMap(({ previewURL }) =>
            previewURL ? [preloadImage(previewURL)] : [],
          ),
        );
        return descriptors;
      })
      .then(setDatasetDescriptors)
      .catch((error: unknown) => {
        onError('Unable to retrieve datasets');
        setLoading(false);
        console.error(error);
      })
      .finally(() => setLoading(false));
    return cancelDatasetsPromise;
  }, [onError]);

  useLayoutEffect(() => {
    if (datasetDescriptor === undefined) {
      return;
    }
    setLoading(true);
    setLoadingProgress(0);

    let timeoutID: number | undefined;
    const [framesPromise, cancelFramesPromise] = cancelable(
      import('./utils/loadFrames').then(async ({ loadFrames }) =>
        loadFrames(datasetDescriptor, setLoadingProgress),
      ),
    );
    framesPromise
      .then((dicomFrames) => {
        // Be sure that 100% will be display on the progress ring
        timeoutID = window.setTimeout(() => {
          setLoading(false);
          onDatasetSelected(
            Dataset.create(datasetDescriptor.name, dicomFrames),
          );
        }, WAIT_FOR_FULL_PROGRESS_RING_DELAY_MS);
      })
      .catch((error: unknown) => {
        setLoading(false);
        onError('Unable to retrieve frames');
        console.error(error);
      });

    return () => {
      window.clearTimeout(timeoutID);
      cancelFramesPromise();
    };
  }, [datasetDescriptor, onDatasetSelected, onError]);

  if (loading) {
    return datasetDescriptor ? (
      <ProgressRing
        className={classes.progressRing}
        color="white"
        progress={loadingProgress}
        radius={50}
        thickness={4}
      />
    ) : (
      <Spinner color="white" />
    );
  }

  return (
    <div className={classes.selectDataset}>
      <h1>Select the dataset</h1>
      <div className={classes.container}>
        {datasetDescriptors.map((descriptor) => (
          <button
            className={cn(classes.dataset, { [classes.thd]: descriptor.is3D })}
            key={descriptor.name}
            onClick={() => setDatasetDescriptor(descriptor)}
            type="button"
          >
            {descriptor.previewURL ? (
              <img alt={descriptor.name} src={descriptor.previewURL} />
            ) : (
              <span>{descriptor.name}</span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
};
