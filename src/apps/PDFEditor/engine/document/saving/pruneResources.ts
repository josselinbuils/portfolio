import { getPage, getPageValue } from './getPage';
import { toLatin1 } from './latin1';
import { type ObjectFile } from './ObjectFile';
import {
  type PDFDictionary,
  PDFReference,
  type PDFValue,
} from './parsePDFValue';
import { readStream } from './readStream';

/** Where to search what a name stands for, by the operator that follows it. */
const CATEGORIES: Record<string, string> = {
  BDC: 'Properties',
  cs: 'ColorSpace',
  CS: 'ColorSpace',
  Do: 'XObject',
  DP: 'Properties',
  gs: 'ExtGState',
  scn: 'Pattern',
  SCN: 'Pattern',
  sh: 'Shading',
  Tf: 'Font',
};
const ALL_CATEGORIES = [...new Set(Object.values(CATEGORIES))];
/** Used without being named. */
const DEFAULT_NAMES = ['DefaultCMYK', 'DefaultGray', 'DefaultRGB'];
const NAME =
  /\/([^\0\t\n\f\r <>[\](){}/%]+)(?:[\0\t\n\f\r ]+(?:[\d.+-]+[\0\t\n\f\r ]+)?(BDC|cs|CS|Do|DP|gs|scn|SCN|sh|Tf)(?![\w*'"]))?/g;
/** Characters of a name that PDFium writes as their code. */
const SPECIAL_CHARACTER = /[^!"$&'*-.0-;=?-Z\\^-z|~]/g;

/** Those of a form, which PDFium also searches in the ones of its page. */
type Resources = {
  own?: PDFDictionary;
  page?: PDFDictionary;
};

/** What a content names, with where to search it when that is known. */
type Use = { category?: string; name: string };

/**
 * The pages often share lists of all the pictures, fonts or patterns of the
 * document, which keep those that only removed pages draw: takes out of the
 * lists of these pages what they do not use. `readableFile` is the same file
 * when it is not encrypted.
 */
export async function pruneResources(
  file: ObjectFile,
  readableFile: ObjectFile,
  pages: number[],
): Promise<void> {
  const ids = new Map<PDFDictionary | undefined, number>();
  const usedNames = new Map<PDFDictionary, Set<string>>();
  const uses = new Map<number, Use[]>();
  const visitedDrawings = new Set<string>();
  const drawings: { number: number; resources: Resources }[] = [];

  const getId = (dictionary?: PDFDictionary) => {
    const id = ids.get(dictionary) ?? ids.size;
    ids.set(dictionary, id);
    return id;
  };
  const getList = (resources: PDFDictionary | undefined, category: string) =>
    file.getDictionary(resources?.get(category));

  const addResources = ({ own, page }: Resources) => {
    for (const resources of [own, page]) {
      for (const category of ALL_CATEGORIES) {
        const list = getList(resources, category);

        if (list && !usedNames.has(list)) {
          usedNames.set(list, new Set());
        }
      }
    }
  };
  /** A stream that draws with its own resources, or else with those of what it is in. */
  const addDrawing = (
    drawing: PDFValue | undefined,
    parent: Resources,
    own = file.getDictionary(file.getDictionary(drawing)?.get('Resources')),
  ) => {
    if (drawing instanceof PDFReference) {
      const resources = { own: own ?? parent.own, page: parent.page };
      const key = [
        drawing.number,
        getId(resources.own),
        getId(resources.page),
      ].join();

      if (!visitedDrawings.has(key)) {
        visitedDrawings.add(key);
        drawings.push({ number: drawing.number, resources });
      }
    }
  };
  const follow = (
    category: string,
    value: PDFValue | undefined,
    resources: Resources,
  ) => {
    const dictionary = file.getDictionary(value);

    if (category === 'XObject') {
      const colorSpace = file.resolve(dictionary?.get('ColorSpace'));

      if (dictionary?.get('Subtype') === '/Form') {
        addDrawing(value, resources);
      } else if (typeof colorSpace === 'string') {
        keep({ category: 'ColorSpace', name: colorSpace.slice(1) }, resources);
      }
    } else if (category === 'Pattern') {
      addDrawing(value, resources);
    } else if (category === 'ExtGState') {
      const mask = file.getDictionary(dictionary?.get('SMask'));
      addDrawing(mask?.get('G'), resources);
    } else if (category === 'Font') {
      file
        .getDictionary(dictionary?.get('CharProcs'))
        ?.forEach((letter) =>
          addDrawing(
            letter,
            resources,
            file.getDictionary(dictionary?.get('Resources')),
          ),
        );
    }
  };
  const keep = ({ category, name }: Use, resources: Resources) => {
    for (const key of category ? [category] : ALL_CATEGORIES) {
      const list = [resources.own, resources.page]
        .map((dictionary) => getList(dictionary, key))
        .find((entries) => entries?.has(name));
      const names = list && usedNames.get(list);

      if (names) {
        names.add(name);
        follow(key, list.get(name), resources);
      }
    }
  };
  const readUses = async (streams: number[]) => {
    const texts: string[] = [];

    for (const stream of streams) {
      const data = await readStream(readableFile, stream);

      if (!data) {
        throw new Error(
          'A page cannot be read well enough to take out what the removed pages share with it.',
        );
      }
      texts.push(toLatin1(data));
    }
    return findUses(texts.join('\n'));
  };

  for (const number of pages) {
    const page = getPage(file, number);
    const own = file.getDictionary(getPageValue(file, page, 'Resources'));
    const resources = { own, page: own };

    addResources(resources);
    (await readUses(getContents(file, page))).forEach((item) =>
      keep(item, resources),
    );
    file.getArray(page.get('Annots'))?.forEach((annotation) => {
      const looks = file.getDictionary(
        file.getDictionary(annotation)?.get('AP'),
      );
      looks?.forEach((look) => {
        addDrawing(look, resources);
        file
          .getDictionary(look)
          ?.forEach((state) => addDrawing(state, resources));
      });
    });

    while (drawings.length > 0) {
      const { number: drawing, resources: drawingResources } =
        drawings.pop() as (typeof drawings)[number];
      const drawingUses =
        uses.get(drawing) ??
        (readableFile.getStream(drawing) ? await readUses([drawing]) : []);

      uses.set(drawing, drawingUses);
      addResources(drawingResources);
      drawingUses.forEach((item) => keep(item, drawingResources));
    }
  }

  // The texts of the fields name them too
  const catalog = file.getDictionary(file.trailer.get('Root'));
  const form = file.getDictionary(catalog?.get('AcroForm'));
  const formFonts = getList(file.getDictionary(form?.get('DR')), 'Font');

  for (const [list, names] of usedNames) {
    for (const name of list === formFonts ? [] : list.keys()) {
      if (!names.has(name) && !DEFAULT_NAMES.includes(name)) {
        list.delete(name);
      }
    }
  }
}

function findUses(text: string): Use[] {
  const uses = new Map<string, Use>();

  for (const [, name, operator] of text.matchAll(NAME)) {
    const category = operator ? CATEGORIES[operator] : undefined;
    uses.set(`${category}/${name}`, { category, name: normalizeName(name) });
  }
  return [...uses.values()];
}

function getContents(file: ObjectFile, page: PDFDictionary): number[] {
  const contents = page.get('Contents');
  const streams = file.getArray(contents) ?? [contents];

  return streams.flatMap((stream) =>
    stream instanceof PDFReference && file.getStream(stream.number)
      ? [stream.number]
      : [],
  );
}

/** The same name can be written in several ways: gives the one of PDFium. */
function normalizeName(name: string): string {
  return name
    .replaceAll(/#([\da-f]{2})/gi, (_, code: string) =>
      String.fromCharCode(Number.parseInt(code, 16)),
    )
    .replaceAll(
      SPECIAL_CHARACTER,
      (character) =>
        `#${character.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`,
    );
}
