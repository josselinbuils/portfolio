import { CADDescriptor } from '@/apps/CAD/CADDescriptor';
import { ChargerDescriptor } from '@/apps/Charger/ChargerDescriptor';
import { CodeDescriptor } from '@/apps/Code/CodeDescriptor';
import { DICOMDescriptor } from '@/apps/DICOM/DICOMDescriptor';
import { GarageDescriptor } from '@/apps/Garage/GarageDescriptor';
import { MinitelDescriptor } from '@/apps/Minitel/MinitelDescriptor';
import { MusicDescriptor } from '@/apps/Music/MusicDescriptor';
import { PaintDescriptor } from '@/apps/Paint/PaintDescriptor';
import { PDFDescriptor } from '@/apps/PDF/PDFDescriptor';
import { SheetDescriptor } from '@/apps/Sheet/SheetDescriptor';
import { TeraviaDescriptor } from '@/apps/Teravia/TeraviaDescriptor';
import { TerminalDescriptor } from '@/apps/Terminal/TerminalDescriptor';
import { VideoDescriptor } from '@/apps/Video/VideoDescriptor';

import { type AppDescriptor } from './interfaces/AppDescriptor';

export const APP_DESCRIPTORS: AppDescriptor[] = [
  TerminalDescriptor,
  CodeDescriptor,
  DICOMDescriptor,
  MusicDescriptor,
  CADDescriptor,
  SheetDescriptor,
  PDFDescriptor,
  PaintDescriptor,
  VideoDescriptor,
  GarageDescriptor,
  ChargerDescriptor,
  TeraviaDescriptor,
  MinitelDescriptor,
];
