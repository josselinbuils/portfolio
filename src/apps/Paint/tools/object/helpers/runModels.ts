import { useObjectStore } from '../useObjectStore';
import { type ModelName } from './vision/modelFiles';
import { startVision, VisionStoppedError } from './vision/vision';

/** Runs a task once the models are there. `retry` is offered if it fails. */
export async function runModels<T>(
  status: 'blurring' | 'enlarging' | 'filling' | 'segmenting',
  models: ModelName[],
  retry: (() => void) | undefined,
  task: () => Promise<T>,
): Promise<T | undefined> {
  useObjectStore.setState({ failure: null });

  try {
    await startVision(models);
    useObjectStore.setState({ status });
    return await task();
  } catch (error) {
    if (error instanceof VisionStoppedError) {
      useObjectStore.setState({ points: [] });
    } else {
      useObjectStore.setState({
        failure: { message: (error as Error).message, retry },
      });
    }
    return undefined;
  } finally {
    useObjectStore.setState({ status: 'idle' });
  }
}
