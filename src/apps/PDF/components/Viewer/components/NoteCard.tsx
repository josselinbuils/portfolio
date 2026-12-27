import { type FunctionComponent } from 'preact';

import { usePDFState } from '../../../store/PDFApp';
import { type Layout } from '../helpers/getLayout';
import classes from './NoteCard.module.css';

export type NoteCardProps = { layout: Layout };

/** In pixels. */
const GAP = 8;
const WIDTH = 260;

/** The text of an annotation, under it, while reading. */
export const NoteCard: FunctionComponent<NoteCardProps> = ({ layout }) => {
  const note = usePDFState(({ contents, openNote }) =>
    openNote
      ? contents[openNote.pageId]?.annotations.find(
          ({ id }) => id === openNote.id,
        )
      : undefined,
  );
  const index = layout.pages.findIndex(({ id }) => id === note?.pageId);

  if (!note || index === -1) {
    return null;
  }
  const { author, box, text } = note;
  const { boxes, scale, width } = layout;
  const left = boxes[index].x + box.x * scale;

  return (
    <div
      className={classes.noteCard}
      ref={(element) => element?.scrollIntoView({ block: 'nearest' })}
      role="note"
      style={{
        left: Math.max(Math.min(left, width - WIDTH - GAP), GAP),
        maxWidth: WIDTH,
        top: boxes[index].y + (box.y + box.height) * scale + GAP,
      }}
    >
      {author && <span>{author}</span>}
      {text}
    </div>
  );
};
