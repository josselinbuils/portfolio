import { type ComputerMoveRequest, getComputerMove } from './getComputerMove';

onmessage = ({ data }: MessageEvent<ComputerMoveRequest>) => {
  postMessage(getComputerMove(data, Math.random));
};
