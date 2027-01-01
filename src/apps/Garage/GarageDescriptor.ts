import { faWarehouse } from '@fortawesome/free-solid-svg-icons/faWarehouse';

import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

export const GarageDescriptor: AppDescriptor = {
  acceptsTarget: true,
  description: 'My cars and motorbikes, in 3D.',
  factory: () => import('./Garage'),
  icon: faWarehouse,
  iconScale: 0.9,
  isPrivate: true,
  name: 'Garage',
};
