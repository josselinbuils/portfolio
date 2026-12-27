import { type FunctionComponent, type HTMLAttributes } from 'preact';

import { followPointer } from '@/apps/shared/utils/followPointer';
import { useStoredState } from '@/platform/hooks/useStoredState';

import {
  type PanelTab,
  type PDFApp,
  usePDFApp,
  usePDFState,
} from '../../store/PDFApp';
import { AnnotationList } from './components/AnnotationList';
import { Outline } from './components/Outline';
import { PageList } from './components/PageList/PageList';
import { useDocumentData } from './hooks/useDocumentData';
import classes from './SidePanel.module.css';

export type SidePanelProps = {
  /** For the panel and the pages, in pixels. */
  availableWidth: number;
  /** Of what covers the panel while files are dragged. */
  coverProps: HTMLAttributes<HTMLDivElement>;
  /** Where the file that is dragged would be inserted. */
  dropIndex: number | undefined;
  isDraggingFiles: boolean;
  onDropIndexChange: (index: number | undefined) => void;
};

/** Leaves room for the pages. */
const MAX_WIDTH_RATIO = 0.6;
/** Of the outline and the notes, until the user chooses a width. */
const TEXT_WIDTH = 240;
const WIDTH_STEP = 20;

const readAnnotations = async (engine: PDFApp['engine']) =>
  engine.getAnnotations();
const readOutline = async (engine: PDFApp['engine']) => engine.getOutline();

export const SidePanel: FunctionComponent<SidePanelProps> = (props) => {
  const { availableWidth } = props;
  const { setState } = usePDFApp();
  const annotations = useDocumentData(readAnnotations) ?? [];
  const outline = useDocumentData(readOutline) ?? [];
  const panel = usePDFState((state) => state.panel);
  const [storedWidth, setStoredWidth] = useStoredState('pdf-panel-width');
  const tabs: { label: string; tab: PanelTab }[] = [
    { label: 'Pages', tab: 'pages' },
    ...(outline.length > 0
      ? [{ label: 'Outline', tab: 'outline' as const }]
      : []),
    ...(annotations.length > 0
      ? [{ label: 'Notes', tab: 'notes' as const }]
      : []),
  ];
  const shownTab = tabs.find(({ tab }) => tab === panel)?.tab ?? 'pages';
  /** With room for the buttons under the pages. */
  const minWidth = matchMedia('(pointer: coarse)').matches ? 190 : 150;
  const maxWidth = Math.max(
    Math.round(availableWidth * MAX_WIDTH_RATIO),
    minWidth,
  );
  const width = limitWidth(
    Number(storedWidth) || (shownTab === 'pages' ? minWidth : TEXT_WIDTH),
  );

  function limitWidth(newWidth: number): number {
    return Math.round(Math.min(Math.max(newWidth, minWidth), maxWidth));
  }

  function setWidth(newWidth: number): void {
    setStoredWidth(String(limitWidth(newWidth)));
  }

  return (
    <>
      <button
        aria-label="Close the panel"
        className={classes.backdrop}
        onClick={() => setState({ panel: undefined })}
        type="button"
      />
      <aside
        aria-label="Side panel"
        className={classes.sidePanel}
        style={{ width }}
      >
        {tabs.length > 1 && (
          <div className={classes.tabs} role="tablist">
            {tabs.map(({ label, tab }) => (
              <button
                aria-selected={shownTab === tab}
                key={tab}
                onClick={() => setState({ panel: tab })}
                role="tab"
                type="button"
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {shownTab === 'pages' && <PageList {...props} width={width} />}
        {shownTab === 'outline' && (
          <Outline className={classes.list} items={outline} />
        )}
        {shownTab === 'notes' && <AnnotationList annotations={annotations} />}
        <div
          aria-label="Width of the panel"
          aria-orientation="vertical"
          aria-valuemax={maxWidth}
          aria-valuemin={minWidth}
          aria-valuenow={width}
          className={classes.handle}
          onDblClick={() => setStoredWidth('')}
          onKeyDown={(event) => {
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
              event.preventDefault();
              event.stopPropagation();
              setWidth(
                width + (event.key === 'ArrowLeft' ? -WIDTH_STEP : WIDTH_STEP),
              );
            }
          }}
          onPointerDown={(downEvent) => {
            if (downEvent.button === 0) {
              followPointer(downEvent, ({ clientX }) =>
                setWidth(width + clientX - downEvent.clientX),
              );
            }
          }}
          role="separator"
          tabIndex={0}
        />
      </aside>
    </>
  );
};
