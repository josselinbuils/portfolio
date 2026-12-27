import { CADDescriptor } from '@/apps/CAD/CADDescriptor';
import { CodeDescriptor } from '@/apps/Code/CodeDescriptor';
import { DICOMViewerDescriptor } from '@/apps/DICOMViewer/DICOMViewerDescriptor';
import { MinitelDescriptor } from '@/apps/Minitel/MinitelDescriptor';
import { MP3PlayerDescriptor } from '@/apps/MP3Player/MP3PlayerDescriptor';
import { PaintDescriptor } from '@/apps/Paint/PaintDescriptor';
import { PDFDescriptor } from '@/apps/PDF/PDFDescriptor';
import { SheetDescriptor } from '@/apps/Sheet/SheetDescriptor';
import { TeraviaDescriptor } from '@/apps/Teravia/TeraviaDescriptor';
import { TerminalDescriptor } from '@/apps/Terminal/TerminalDescriptor';

export const APP_DESCRIPTORS = [
  TerminalDescriptor,
  CodeDescriptor,
  DICOMViewerDescriptor,
  MP3PlayerDescriptor,
  CADDescriptor,
  SheetDescriptor,
  PDFDescriptor,
  PaintDescriptor,
  TeraviaDescriptor,
  MinitelDescriptor,
];
