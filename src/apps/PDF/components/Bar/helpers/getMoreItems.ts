import {
  exportPage,
  openCompression,
  openPickedFile,
  openSample,
  print,
  save,
  saveAs,
} from '../../../store/fileActions';
import { insertPickedFile } from '../../../store/pageActions';
import { type PDFApp } from '../../../store/PDFApp';
import { recognizeText } from '../../../store/recognitionActions';
import { fitWidth, zoom } from '../../../store/viewActions';
import { type AppMenuItem } from '../../AppMenu/useAppMenu';

/** The commands that have no button. */
export function getMoreItems(
  app: PDFApp,
  { hasZooms, openAbout }: { hasZooms: boolean; openAbout: () => void },
): AppMenuItem[] {
  const about = {
    isApart: true,
    label: 'About and licenses',
    onClick: openAbout,
  };
  const openItems = [
    {
      keys: 'CtrlCmd+O',
      label: 'Open…',
      onClick: () => void openPickedFile(app),
    },
    { label: 'Open the sample', onClick: () => void openSample(app) },
  ];
  const { pages, recognition, status } = app.getState();

  if (status !== 'open') {
    return [...openItems, about];
  }
  return [
    ...openItems,
    {
      isApart: true,
      keys: 'CtrlCmd+S',
      label: 'Save',
      onClick: () => void save(app),
    },
    {
      keys: 'CtrlCmd+Shift+S',
      label: 'Save as…',
      onClick: () => void saveAs(app),
    },
    { label: 'Compress…', onClick: () => void openCompression(app) },
    {
      label: 'Export the page as PNG',
      onClick: () => void exportPage(app),
    },
    { keys: 'CtrlCmd+P', label: 'Print…', onClick: () => void print(app) },
    {
      isApart: true,
      label: 'Add pages from a file…',
      onClick: () => void insertPickedFile(app, pages.length),
    },
    ...(recognition
      ? [{ label: 'Stop recognizing the text', onClick: recognition.stop }]
      : [
          {
            label: 'Recognize the text',
            onClick: () => void recognizeText(app, 'page'),
          },
          {
            label: 'Recognize all scanned pages',
            onClick: () => void recognizeText(app, 'scans'),
          },
        ]),
    ...(hasZooms
      ? [
          { isApart: true, label: 'Zoom in', onClick: () => zoom(app, 'in') },
          { label: 'Zoom out', onClick: () => zoom(app, 'out') },
          { label: 'Fit width', onClick: () => fitWidth(app) },
          {
            label: 'Whole page',
            onClick: () => app.viewer.current?.fitPage(),
          },
        ]
      : []),
    about,
  ];
}
