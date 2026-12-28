import { type StepId } from '../../types/Document';
import { type Box, type Frame, type Point } from '../../types/Geometry';
import { type PageId } from '../../types/Page';
import {
  type ObjectId,
  type ObjectPlace,
  type PageObject,
} from '../../types/PageObject';
import {
  type RecognizedText,
  type TextEdit,
  type TextStyle,
} from '../../types/Text';
import { checkPermission } from '../core/checkPermission';
import { type Engine } from '../core/Engine';
import { editContent, readContent } from './content/PageContent';
import { getDocumentFonts } from './fonts/DocumentFonts';
import { findObjects } from './objects/findObjects';
import { getObjects } from './objects/getObjects';
import { orderObjects } from './objects/orderObjects';
import { transformObjects } from './objects/transformObjects';
import { createPicture } from './pictures/createPicture';
import { getPicture } from './pictures/getPicture';
import { replacePicture } from './pictures/replacePicture';
import { addRecognizedText } from './recognition/addRecognizedText';
import { applyRedactions } from './redaction/applyRedactions';
import { checkRedactions } from './redaction/checkRedactions';
import { createTextEditor, type TextStart } from './text/createTextEditor';
import { getBodyStyle } from './text/getBodyStyle';
import { type TextChanges } from './text/TextSession';

/** What changes the content of the pages. What cannot be done well throws a sentence and changes nothing. */
export type EditMethods = {
  /**
   * Adds the words out of sight, over the picture where they were read, except
   * where the page already has a text. Gives the number of added words, or
   * nothing if the page has changed since it was drawn.
   */
  addRecognizedText: (
    text: RecognizedText,
    stepId: StepId,
  ) => Promise<number | undefined>;

  /** Areas of any pages, applied as one step. What is under them cannot be found in the saved file any more. */
  applyRedactions: (areas: { box: Box; pageId: PageId }[]) => void;

  /** Sentences on what the redaction would leave or remove whole, to show before it is applied. */
  checkRedactions: (areas: { box: Box; pageId: PageId }[]) => string[];

  deleteObjects: (pageId: PageId, objectIds: ObjectId[]) => void;

  /** Ends the typing. A text left empty is deleted. Does nothing if no text is being edited. */
  finishTextEdit: () => void;

  /** The one of most letters, none on a page without text. */
  getBodyStyle: (pageId: PageId) => TextStyle | undefined;

  /** In the order of what is drawn, the last one being in front. */
  getObjects: (pageId: PageId) => PageObject[];

  /** PNG or JPEG, the original bytes when the browser can read them. */
  getPicture: (pageId: PageId, objectId: ObjectId) => Blob;

  /** PNG or JPEG. */
  insertPicture: (
    pageId: PageId,
    picture: Blob,
    frame: Frame,
  ) => Promise<ObjectId>;

  orderObjects: (
    pageId: PageId,
    objectIds: ObjectId[],
    place: ObjectPlace,
  ) => void;

  /** Keeps the frame of the previous one. PNG or JPEG. */
  replacePicture: (
    pageId: PageId,
    objectId: ObjectId,
    picture: Blob,
  ) => Promise<void>;

  /** Starts a text whose first line has its top left corner at the point. */
  startNewText: (
    pageId: PageId,
    point: Point,
    style: TextStyle,
    options?: Pick<TextStart, 'canPush'>,
  ) => Promise<TextEdit>;

  /**
   * Throws when the line cannot be typed again as it is. The text is the whole
   * paragraph of the line if it has one. One text is edited at a time: the
   * previous one is finished.
   */
  startTextEdit: (
    pageId: PageId,
    lineId: number,
    options?: TextStart,
  ) => Promise<TextEdit>;

  /**
   * Moves, resizes and turns the objects as what takes the first frame to the
   * second one, usually the one around them before and after.
   */
  transformObjects: (
    pageId: PageId,
    objectIds: ObjectId[],
    from: Frame,
    to: Frame,
    stepId?: StepId,
  ) => void;

  /**
   * Changes the text being edited, whose whole new content is given. The calls
   * up to `finishTextEdit` are undone together.
   */
  updateTextEdit: (changes: TextChanges) => Promise<TextEdit>;
};

export function createEditMethods(engine: Engine): EditMethods {
  const textEditor = createTextEditor(engine);
  /** Any other change ends the typing. */
  const edit = (pageId: PageId) => {
    textEditor.finish();
    return editContent(engine, pageId);
  };

  return {
    addRecognizedText(text, stepId) {
      checkPermission(engine, 'canEdit');
      return addRecognizedText(engine, text, stepId);
    },

    applyRedactions(areas) {
      checkPermission(engine, 'canEdit');
      textEditor.finish();
      applyRedactions(engine, areas);
    },

    checkRedactions: (areas) => checkRedactions(engine, areas),

    deleteObjects(pageId, objectIds) {
      const content = edit(pageId);
      const { objects, selected } = findObjects(content, objectIds);
      const deletedObjects = new Set(selected);

      content.change(objects.filter((object) => !deletedObjects.has(object)));
    },

    finishTextEdit: textEditor.finish,

    getBodyStyle: (pageId) =>
      getBodyStyle(readContent(engine, pageId), getDocumentFonts(engine)),

    getObjects: (pageId) => getObjects(readContent(engine, pageId)),

    getPicture(pageId, objectId) {
      checkPermission(engine, 'canCopy');
      return getPicture(readContent(engine, pageId), objectId);
    },

    async insertPicture(pageId, picture, frame) {
      const content = edit(pageId);
      const object = await createPicture(content, picture, frame);

      content.change([...content.readObjects(), object]);
      return content.getId(object);
    },

    orderObjects(pageId, objectIds, place) {
      const content = edit(pageId);
      const { objects, selected } = findObjects(content, objectIds);

      content.change(orderObjects(content, objects, selected, place));
    },

    replacePicture: (pageId, objectId, picture) =>
      replacePicture(edit(pageId), objectId, picture),

    startNewText: textEditor.startNew,
    startTextEdit: textEditor.start,

    transformObjects: (pageId, objectIds, from, to, stepId) =>
      transformObjects(edit(pageId), objectIds, from, to, stepId),

    updateTextEdit: textEditor.update,
  };
}
