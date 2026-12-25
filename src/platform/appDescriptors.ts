import { BlogDescriptor } from '@/apps/Blog/BlogDescriptor';
import { CADEditorDescriptor } from '@/apps/CADEditor/CADEditorDescriptor';
import { CodeEditorDescriptor } from '@/apps/CodeEditor/CodeEditorDescriptor';
import { DICOMViewerDescriptor } from '@/apps/DICOMViewer/DICOMViewerDescriptor';
import { MinitelDescriptor } from '@/apps/Minitel/MinitelDescriptor';
import { MP3PlayerDescriptor } from '@/apps/MP3Player/MP3PlayerDescriptor';
import { PaintDescriptor } from '@/apps/Paint/PaintDescriptor';
import { TeraviaDescriptor } from '@/apps/Teravia/TeraviaDescriptor';
import { TerminalDescriptor } from '@/apps/Terminal/TerminalDescriptor';

export const APP_DESCRIPTORS = [
  TerminalDescriptor,
  BlogDescriptor,
  CodeEditorDescriptor,
  DICOMViewerDescriptor,
  MP3PlayerDescriptor,
  CADEditorDescriptor,
  PaintDescriptor,
  TeraviaDescriptor,
  MinitelDescriptor,
];
