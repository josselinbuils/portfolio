import { type StepId } from '../../../types/Document';
import { type Point } from '../../../types/Geometry';
import { type PageId } from '../../../types/Page';
import { type TextEdit, type TextStyle } from '../../../types/Text';
import { type Engine } from '../../core/Engine';
import { editContent } from '../content/PageContent';
import { readPageText } from '../content/readPageText';
import { getDocumentFonts } from '../fonts/DocumentFonts';
import { BlockSession } from './BlockSession';
import { openLine } from './helpers/openLine';
import { type TextChanges, type TextSession } from './TextSession';

export type TextEditor = ReturnType<typeof createTextEditor>;

export type TextStart = {
  /** Whether what is under a text goes down when it gets longer, true by default. */
  canPush?: boolean;
  /** Only changes this line, even if it belongs to a paragraph. */
  isAlone?: boolean;
  /** As in `TextEdit`, true by default. */
  isWrapped?: boolean;
};

/** Changes one text at a time, whose changes make a single step. */
export function createTextEditor(engine: Engine) {
  let session: TextSession | undefined;
  // Those of the page are positive
  let stepId: StepId = 0;

  return {
    finish: (): void => {
      session = undefined;
    },

    start: async (
      pageId: PageId,
      lineId: number,
      options?: TextStart,
    ): Promise<TextEdit> => {
      session = undefined;
      const content = editContent(engine, pageId);
      const text = readPageText(content);
      const line = text.lines.find(({ id }) => id === lineId);

      if (!line) {
        throw new Error(
          'This text changed in the meantime. Click on it again.',
        );
      }
      const fonts = getDocumentFonts(engine);
      stepId--;
      session =
        (await BlockSession.open(
          content,
          text,
          fonts,
          line,
          stepId,
          options?.canPush,
        )) ?? openLine(content, text, fonts, line, stepId, options);
      return session.getEdit();
    },

    startNew: async (
      pageId: PageId,
      point: Point,
      style: TextStyle,
      { canPush }: Pick<TextStart, 'canPush'> = {},
    ): Promise<TextEdit> => {
      session = undefined;
      stepId--;
      session = await BlockSession.create(
        editContent(engine, pageId),
        getDocumentFonts(engine),
        point,
        style,
        stepId,
        canPush,
      );
      return session.getEdit();
    },

    update: async (changes: TextChanges): Promise<TextEdit> => {
      if (!session) {
        throw new Error('No text is being changed.');
      }
      return session.update(changes);
    },
  };
}
