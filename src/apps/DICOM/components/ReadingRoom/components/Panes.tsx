import { type FunctionComponent } from 'preact';

import { type ReadingRoomProps } from '../interfaces/ReadingRoomProps';
import { Pane, type PaneProps } from './Pane';

export type PanesProps = Pick<PaneProps, 'panes' | 'tools'> &
  Pick<
    ReadingRoomProps,
    'active' | 'onError' | 'onViewportChange' | 'viewport'
  > & {
    onStatsUpdate: NonNullable<PaneProps['onStatsUpdate']>;
  };

export const Panes: FunctionComponent<PanesProps> = ({
  onStatsUpdate,
  onViewportChange,
  panes,
  viewport,
  ...paneProps
}) =>
  panes.map((pane, index) => (
    <Pane
      key={index === 0 ? 'first' : pane.viewType}
      onEnlarge={pane === viewport ? undefined : () => onViewportChange(pane)}
      onStatsUpdate={index === 0 ? onStatsUpdate : undefined}
      panes={panes}
      viewport={pane}
      {...paneProps}
    />
  ));
