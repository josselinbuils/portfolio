import { type ComputerPlayer } from '../interfaces';

/** Computer player which thinks away from the page, as it can take long. */
export function createWorkerPlayer<Move, Game>(
  worker: Worker,
  createRequest: (game: Game) => unknown,
): ComputerPlayer<Move, Game> {
  return {
    askMove: (game) =>
      new Promise((resolve, reject) => {
        worker.onerror = () =>
          reject(new Error('The computer failed to play.'));
        worker.onmessage = ({ data }: MessageEvent<Move>) => resolve(data);
        worker.postMessage(createRequest(game));
      }),
    stop: () => worker.terminate(),
  };
}
