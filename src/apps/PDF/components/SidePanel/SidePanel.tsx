import cn from 'classnames';
import { type FunctionComponent, type HTMLAttributes } from 'preact';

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
  /** Of what covers the panel while files are dragged. */
  coverProps: HTMLAttributes<HTMLDivElement>;
  /** Where the file that is dragged would be inserted. */
  dropIndex: number | undefined;
  isDraggingFiles: boolean;
  onDropIndexChange: (index: number | undefined) => void;
};

const readAnnotations = async (engine: PDFApp['engine']) =>
  engine.getAnnotations();
const readOutline = async (engine: PDFApp['engine']) => engine.getOutline();

export const SidePanel: FunctionComponent<SidePanelProps> = (props) => {
  const { setState } = usePDFApp();
  const annotations = useDocumentData(readAnnotations) ?? [];
  const outline = useDocumentData(readOutline) ?? [];
  const panel = usePDFState((state) => state.panel);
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
        className={cn(classes.sidePanel, {
          [classes.large]: shownTab !== 'pages',
        })}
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
        {shownTab === 'pages' && <PageList {...props} />}
        {shownTab === 'outline' && (
          <Outline className={classes.list} items={outline} />
        )}
        {shownTab === 'notes' && <AnnotationList annotations={annotations} />}
      </aside>
    </>
  );
};
