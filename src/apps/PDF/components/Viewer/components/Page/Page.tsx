import { type FunctionComponent } from 'preact';
import { memo } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';

import { forgetContent, readContent } from '../../../../store/contentActions';
import { usePDFApp, usePDFState } from '../../../../store/PDFApp';
import { type Box } from '../../../../types/Geometry';
import { type PageInfo } from '../../../../types/Page';
import { PAGE_ATTRIBUTE } from '../../../../utils/nativeSelection';
import { isSelected } from '../../../../utils/selection';
import { DraftLayer } from './components/DraftLayer';
import { FieldLayer } from './components/FieldLayer/FieldLayer';
import { LinkLayer } from './components/LinkLayer';
import { MarkLayer } from './components/MarkLayer';
import { PageCanvas } from './components/PageCanvas';
import { SelectionLayer } from './components/SelectionLayer';
import { TextLayer } from './components/TextLayer';
import { TypingLayer } from './components/TypingLayer';
import { getFrameStyle } from './helpers/getFrameStyle';
import { usePagePointer } from './hooks/usePagePointer';
import classes from './Page.module.css';

export type PageProps = {
  /** In pixels. */
  box: Box;
  /** The part to draw apart, in points. */
  detail: Box | undefined;
  index: number;
  page: PageInfo;
  scale: number;
};

/** Not to read the pages that are only passing by. */
const READ_DELAY_MS = 100;

export const Page: FunctionComponent<PageProps> = memo(
  ({ box, detail, index, page, scale }) => {
    const app = usePDFApp();
    const elementRef = useRef<HTMLElement>(null);
    const [drawnVersion, setDrawnVersion] = useState<number>();
    const content = usePDFState(({ contents }) => contents[page.id]);
    const tool = usePDFState((state) => state.tool);
    const { clearDrafts, drafts, hovered, pointerProps, toPoint } =
      usePagePointer(page, elementRef);
    const isHoveredSelected = usePDFState(
      ({ selection }) =>
        hovered !== undefined && isSelected(selection, page.id, hovered),
    );

    useEffect(() => {
      const controller = new AbortController();
      const isNew = app.getState().contents[page.id] === undefined;
      const timeout = setTimeout(
        () => void readContent(app, page, controller.signal),
        isNew ? READ_DELAY_MS : 0,
      );

      return () => {
        clearTimeout(timeout);
        controller.abort();
      };
    }, [app, page]);

    useEffect(() => () => forgetContent(app, page.id), [app, page.id]);

    useEffect(() => {
      if (drawnVersion === page.version) {
        clearDrafts();
      }
    }, [clearDrafts, drafts, drawnVersion, page.version]);

    return (
      <article
        {...{ [PAGE_ATTRIBUTE]: page.id }}
        aria-label={`Page ${index + 1}`}
        className={classes.page}
        data-hovered={
          hovered?.type === 'objects' ? hovered.object.type : hovered?.type
        }
        data-tool={tool}
        ref={elementRef}
        style={{
          height: box.height,
          left: box.x,
          top: box.y,
          width: box.width,
        }}
        {...pointerProps}
      >
        <PageCanvas
          detail={detail}
          onDraw={setDrawnVersion}
          page={page}
          scale={scale}
        />
        <div
          className={classes.layer}
          style={{ height: page.height, width: page.width }}
        >
          {content && <TextLayer lines={content.lines} />}
          <MarkLayer pageId={page.id} />
          {content && <LinkLayer links={content.links} pageId={page.id} />}
          {content && <FieldLayer fields={content.fields} />}
          {hovered && !isHoveredSelected && tool !== 'read' && (
            <div
              className={classes.outline}
              style={getFrameStyle(hovered.frame)}
            />
          )}
          <SelectionLayer pageId={page.id} toPoint={toPoint} />
          <TypingLayer pageId={page.id} />
          {drafts.length > 0 && <DraftLayer drafts={drafts} />}
        </div>
      </article>
    );
  },
);
Page.displayName = 'Page';
