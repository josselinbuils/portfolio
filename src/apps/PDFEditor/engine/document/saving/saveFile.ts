import { type SaveResult } from '../../../types/Document';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { buildFile } from './buildFile';
import { getDifferentPages } from './getDifferentPages';
import { writeDates } from './writeDates';

const TYPE = 'application/pdf';

/** The document as it is on screen, without what it does by itself, which its reader would run. */
export async function getPrintFile(engine: Engine): Promise<Blob> {
  const { bytes } = await buildFile(engine, engine.document.pageIds, {
    isInert: true,
    isPart: false,
  });

  return new Blob([bytes], { type: TYPE });
}

/** Only these pages when they are given, in the order of the document. */
export async function saveFile(
  engine: Engine,
  part?: PageId[],
): Promise<SaveResult> {
  const { journal, pageIds, source } = engine.document;

  // The document is the same as when it was opened: so is its file, with its signature
  if (!part && !journal.canUndo && !journal.isChanged) {
    const bytes = source.read(0, source.size);

    return {
      differentPages: [],
      file: new Blob(bytes ? [bytes.slice()] : [], { type: TYPE }),
      leftTexts: [],
    };
  }
  const savedPageIds = part
    ? pageIds.filter((id) => part.includes(id))
    : pageIds;

  if (savedPageIds.length === 0) {
    throw new Error('Select at least one page.');
  }
  writeDates(engine);
  const { bytes, leftTexts } = await buildFile(engine, savedPageIds, {
    isInert: false,
    isPart: part !== undefined,
  });

  return {
    differentPages: getDifferentPages(engine, bytes, savedPageIds),
    file: new Blob([bytes], { type: TYPE }),
    leftTexts,
  };
}
