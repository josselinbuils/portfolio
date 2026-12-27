import { type FunctionComponent, type HTMLAttributes } from 'preact';

import { type PanelTab, usePDFApp, usePDFState } from '../../store/PDFApp';
import { AnnotationList } from './components/AnnotationList';
import { Outline } from './components/Outline';
import { PageList } from './components/PageList/PageList';
import classes from './SidePanel.module.css';

export type SidePanelProps = {
  /** Of what covers the panel while files are dragged. */
  coverProps: HTMLAttributes<HTMLDivElement>;
  /** Where the file that is dragged would be inserted. */
  dropIndex: number | undefined;
  isDraggingFiles: boolean;
  onDropIndexChange: (index: number | undefined) => void;
};

const TABS: { label: string; tab: PanelTab }[] = [
  { label: 'Pages', tab: 'pages' },
  { label: 'Outline', tab: 'outline' },
  { label: 'Notes', tab: 'notes' },
];

export const SidePanel: FunctionComponent<SidePanelProps> = (props) => {
  const { setState } = usePDFApp();
  const panel = usePDFState((state) => state.panel);

  return (
    <>
      <button
        aria-label="Close the panel"
        className={classes.backdrop}
        onClick={() => setState({ panel: undefined })}
        type="button"
      />
      <aside aria-label="Side panel" className={classes.sidePanel}>
        <div className={classes.tabs} role="tablist">
          {TABS.map(({ label, tab }) => (
            <button
              aria-selected={panel === tab}
              key={tab}
              onClick={() => setState({ panel: tab })}
              role="tab"
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
        {panel === 'pages' && <PageList {...props} />}
        {panel === 'outline' && <Outline />}
        {panel === 'notes' && <AnnotationList />}
      </aside>
    </>
  );
};
