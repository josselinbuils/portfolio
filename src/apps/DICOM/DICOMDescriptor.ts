import { faHeartbeat } from '@fortawesome/free-solid-svg-icons/faHeartbeat';

import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

export const DICOMDescriptor: AppDescriptor = {
  description: 'Medical image viewer.',
  factory: () => import('./DICOM'),
  icon: faHeartbeat,
  name: 'DICOM',
};
