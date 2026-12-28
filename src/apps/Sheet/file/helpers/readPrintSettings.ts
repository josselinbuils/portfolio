import { type PrintSettings } from '../../types/PrintSettings';
import { readHeaderFooter } from './headerFooter';
import { findAll, findChild, isTrue, type XmlNode } from './xml';

const DEFAULT_MARGINS = {
  bottom: 0.75,
  footer: 0.3,
  header: 0.3,
  left: 0.7,
  right: 0.7,
  top: 0.75,
};

export function readPrintSettings(root: XmlNode): PrintSettings {
  const margins = findChild(root, 'pageMargins')?.attributes;
  const options = findChild(root, 'printOptions')?.attributes;
  const setup = findChild(root, 'pageSetup')?.attributes;
  const isFit = isTrue(
    findAll(root, 'pageSetUpPr').at(0)?.attributes.get('fitToPage'),
  );
  const orientation = setup?.get('orientation');
  const paper = setup?.get('paperSize');
  const scale = setup?.get('scale');

  const getMargin = (side: keyof PrintSettings['margins']): number =>
    Number(margins?.get(side) ?? DEFAULT_MARGINS[side]);

  const readBreaks = (name: string): number[] =>
    (findChild(root, name)?.children ?? []).map(({ attributes }) =>
      Number(attributes.get('id')),
    );

  return {
    breaks: { columns: readBreaks('colBreaks'), rows: readBreaks('rowBreaks') },
    firstPageNumber: isTrue(setup?.get('useFirstPageNumber'))
      ? // The negative ones are written as large numbers
        Number(setup?.get('firstPageNumber') ?? 1) | 0
      : 1,
    ...(isFit && {
      fit: {
        height: Number(setup?.get('fitToHeight') ?? 1),
        width: Number(setup?.get('fitToWidth') ?? 1),
      },
    }),
    hasGridLines: isTrue(options?.get('gridLines')),
    headerFooter: readHeaderFooter(findChild(root, 'headerFooter')),
    isCentered: {
      horizontally: isTrue(options?.get('horizontalCentered')),
      vertically: isTrue(options?.get('verticalCentered')),
    },
    isOverFirst: setup?.get('pageOrder') === 'overThenDown',
    margins: {
      bottom: getMargin('bottom'),
      footer: getMargin('footer'),
      header: getMargin('header'),
      left: getMargin('left'),
      right: getMargin('right'),
      top: getMargin('top'),
    },
    ...((orientation === 'landscape' || orientation === 'portrait') && {
      orientation,
    }),
    ...(paper !== undefined && { paper: Number(paper) }),
    ...(scale !== undefined && { scale: Number(scale) / 100 }),
  };
}
