import { separate } from '@/platform/components/Menu/createMenu';
import { type MenuItemDescriptor } from '@/platform/components/Menu/useMenu';

import {
  exportPage,
  openPickedFile,
  openSample,
  print,
  saveAs,
} from '../../../store/fileActions';
import { type PDFApp } from '../../../store/PDFApp';
import { recognizeText } from '../../../store/recognitionActions';
import { zoom } from '../../../store/viewActions';

/** The commands that are not often used. */
export function getMenuItems(
  app: PDFApp,
  openAbout: () => void,
): MenuItemDescriptor[] {
  const about = { onClick: openAbout, title: separate('About and licenses') };
  const sample = {
    onClick: () => void openSample(app),
    title: 'Open the sample',
  };

  const open = { onClick: () => void openPickedFile(app), title: 'Open…' };

  const { recognition, status } = app.getState();

  if (status !== 'open') {
    return [open, sample, about];
  }
  const recognitionItems = recognition
    ? [
        {
          onClick: recognition.stop,
          title: separate('Stop recognizing the text'),
        },
      ]
    : [
        {
          onClick: () => void recognizeText(app, 'page'),
          title: separate('Recognize the text'),
        },
        {
          onClick: () => void recognizeText(app, 'scans'),
          title: 'Recognize all scanned pages',
        },
      ];

  return [
    open,
    { onClick: () => void saveAs(app), title: 'Save as…' },
    { onClick: () => void print(app), title: 'Print…' },
    { onClick: () => void exportPage(app), title: 'Export the page as PNG' },
    ...recognitionItems,
    { onClick: () => zoom(app, 'in'), title: separate('Zoom in') },
    { onClick: () => zoom(app, 'out'), title: 'Zoom out' },
    { onClick: () => app.setState({ isFitWidth: true }), title: 'Fit width' },
    { ...sample, title: separate(sample.title) },
    { ...about, title: 'About and licenses' },
  ];
}
