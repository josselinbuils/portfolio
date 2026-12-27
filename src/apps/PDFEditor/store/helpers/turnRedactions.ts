import { type Box } from '../../types/Geometry';
import { type PageInfo } from '../../types/Page';
import { type Redaction } from '../PDFApp';

/** The areas stay on what they cover when their page is turned, or turned back. */
export function turnRedactions(
  redactions: Redaction[],
  pages: PageInfo[],
  newPages: PageInfo[],
): Redaction[] {
  return redactions.map((redaction) => {
    const isPage = ({ id }: PageInfo) => id === redaction.pageId;
    const page = pages.find(isPage);
    const turns = newPages.find(isPage)?.turns;

    return page && turns !== undefined && turns !== page.turns
      ? { ...redaction, box: turnBox(redaction.box, page, turns) }
      : redaction;
  });
}

function turnBox(
  { height, width, x, y }: Box,
  page: Pick<PageInfo, 'height' | 'turns' | 'width'>,
  turns: number,
): Box {
  const box = {
    height: width,
    width: height,
    x: page.height - y - height,
    y: x,
  };
  const newTurns = (page.turns + 1) % 4;

  return newTurns === turns
    ? box
    : turnBox(
        box,
        { height: page.width, turns: newTurns, width: page.height },
        turns,
      );
}
