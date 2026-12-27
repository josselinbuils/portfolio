import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useMemo } from 'preact/hooks';

import { usePDFApp, usePDFState } from '../../../../../store/PDFApp';
import { type PageId } from '../../../../../types/Page';
import { getFrameStyle } from '../helpers/getFrameStyle';
import classes from '../Page.module.css';

export type MarkLayerProps = { pageId: PageId };

/** The results of the search, and the areas to redact. */
export const MarkLayer: FunctionComponent<MarkLayerProps> = ({ pageId }) => {
  const app = usePDFApp();
  const activeIndex = usePDFState(({ search }) => search?.activeIndex);
  const allMatches = usePDFState(({ search }) => search?.matches);
  const isEditing = usePDFState(({ tool }) => tool !== 'read');
  const redactions = usePDFState((state) => state.redactions);
  const matches = useMemo(
    () =>
      (allMatches ?? []).flatMap((match, index) =>
        match.pageId === pageId ? [{ ...match, index }] : [],
      ),
    [allMatches, pageId],
  );

  return (
    <>
      {matches.flatMap(({ frames, index }) =>
        frames.map((frame) => (
          <div
            className={cn(classes.match, {
              [classes.activeMatch]: index === activeIndex,
            })}
            key={`${index} ${frame.x} ${frame.y}`}
            style={getFrameStyle(frame)}
          />
        )),
      )}
      {redactions
        .filter((redaction) => redaction.pageId === pageId)
        .map(({ box, id }) => (
          <button
            aria-label="Area to redact: keep it"
            className={classes.redaction}
            disabled={!isEditing}
            key={id}
            onClick={() =>
              app.setState({
                redactions: redactions.filter(
                  (redaction) => redaction.id !== id,
                ),
              })
            }
            style={getFrameStyle(box)}
            title="Click to keep this area"
            type="button"
          />
        ))}
    </>
  );
};
