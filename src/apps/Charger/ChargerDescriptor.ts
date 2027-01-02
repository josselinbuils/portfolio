import { faChargingStation } from '@fortawesome/free-solid-svg-icons/faChargingStation';

import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

export const ChargerDescriptor: AppDescriptor = {
  description: 'What the charger of my cars says, and why a charge stops.',
  factory: () => import('./Charger'),
  icon: faChargingStation,
  iconScale: 0.9,
  isPrivate: true,
  name: 'Charger',
};
