import { type Vehicle } from '../../../vehicles';
import { type RaceView } from './RaceSession';

const RANKS = ['1st', '2nd', '3rd', '4th'];

export function getRank({ ranking }: RaceView, vehicle: Vehicle): string {
  return RANKS[ranking.findIndex((racer) => racer.vehicle === vehicle)];
}
