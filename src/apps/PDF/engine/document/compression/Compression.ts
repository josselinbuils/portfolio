import {
  type CompressedFile,
  type CompressionExtras,
  type CompressionSettings,
  type CompressionStep,
} from '../../../types/Document';
import { type PageId, type PagePicture } from '../../../types/Page';
import { toImageBitmap } from '../../core/coreMethods';
import { drawPage } from '../../core/drawPage';
import { type Engine } from '../../core/Engine';
import { FileSource } from '../../core/FileSource';
import { LoadedPage } from '../../core/LoadedPage';
import { type LoadedFile, loadFile } from '../../core/loadFile';
import {
  COMPACT_VERSION,
  FLAG_READABLE,
  getVersion,
  writeWhole,
} from '../saving/buildFile';
import { removeUsageRights } from '../saving/changeFile';
import { getDifferentPages } from '../saving/getDifferentPages';
import { getUsedNumbers } from '../saving/getUsedNumbers';
import { ObjectFile } from '../saving/ObjectFile';
import { PDFReference } from '../saving/parsePDFValue';
import { writeObjectFile } from '../saving/writeObjectFile';
import { addPlaces, type Places } from './addPlaces';
import { deflateStream } from './deflateStream';
import { encryptStreams } from './encryptStreams';
import { findPictures, type Picture } from './findPictures';
import { isPageDamaged } from './isPageDamaged';
import { findExtras, removeExtras } from './removeExtras';
import { type NewStream, replaceStream } from './replaceStream';
import { replaceReferences, shareStreams } from './shareStreams';
import { type EncodeJpeg, shrinkPicture } from './shrinkPicture';

/** The other requests wait during this time at most, but to write the file. */
const MAX_DURATION_MS = 100;
/** Browsers refuse larger pictures. */
const MAX_PIXELS = 2 ** 24;
/** A picture with just more pixels than wanted would only become less sharp. */
const MAX_SCALE = 0.8;
const POINTS_PER_INCH = 72;

/** Makes lighter copies of the open document, which stays as it is. */
export class Compression {
  readonly extras: CompressionExtras;

  /** As PDFium writes it. */
  private readonly bytes: Uint8Array;

  /** Those that were already written in another way, if it is lighter. */
  private readonly deflatedStreams = new Map<number, NewStream | undefined>();

  private readonly isProtected: boolean;

  private readonly pictures: Map<number, Picture>;

  private readonly places: Places = {
    hiddenNumbers: new Set(),
    largest: new Map(),
  };

  /** The same objects, without the password. */
  private readonly readableFile: ObjectFile;

  private readPageCount = 0;

  private result?: LoadedFile;

  /** With what each one was made for. */
  private readonly shrunkPictures = new Map<
    number,
    { key: string; stream?: NewStream }
  >();

  private readonly streams: number[];

  constructor(
    private readonly engine: Engine,
    private readonly encodeJpeg: EncodeJpeg,
  ) {
    this.bytes = writeWhole(engine);
    this.isProtected = new ObjectFile(this.bytes).trailer.has('Encrypt');
    this.readableFile = new ObjectFile(
      this.isProtected ? writeWhole(engine, FLAG_READABLE) : this.bytes,
    );
    const { readableFile } = this;
    const pictures = findPictures(readableFile);

    this.pictures = new Map(
      pictures.map((picture) => [picture.number, picture]),
    );
    this.streams = this.isProtected
      ? []
      : [...getUsedNumbers(readableFile, [readableFile.trailer])].filter(
          (number) => readableFile.getStream(number),
        );
    this.extras = {
      ...findExtras(readableFile),
      hasPictures: pictures.length > 0,
    };
    engine.document.keepOpen({ close: () => this.result?.close() });
  }

  async drawPage(id: PageId, scale: number): Promise<PagePicture> {
    const { document, pdfium } = this.engine;

    if (!this.result) {
      throw new TypeError('The file is not compressed yet.');
    }
    const page = new LoadedPage(
      pdfium,
      this.result.handle,
      document.pageIds.indexOf(id),
    );

    try {
      return await toImageBitmap(drawPage(pdfium, page, scale));
    } finally {
      page.close();
    }
  }

  /** To call again with the same settings as long as it does not give the file. */
  async run(settings: CompressionSettings): Promise<CompressionStep> {
    const { document } = this.engine;
    const endTime = performance.now() + MAX_DURATION_MS;
    const isOver = () => performance.now() > endTime;

    while (
      this.pictures.size > 0 &&
      this.readPageCount < document.pageIds.length
    ) {
      addPlaces(
        this.engine,
        this.readableFile,
        this.pictures,
        document.pageIds[this.readPageCount++],
        this.places,
      );
      if (isOver()) {
        return {};
      }
    }
    for (const number of this.streams) {
      if (!this.deflatedStreams.has(number)) {
        this.deflatedStreams.set(
          number,
          await deflateStream(this.readableFile, number),
        );
        if (isOver()) {
          return {};
        }
      }
    }
    const pictures = [...this.pictures.values()];

    for (const [index, picture] of pictures.entries()) {
      if ((await this.shrink(picture, settings)) && isOver()) {
        return { progress: (index + 1) / pictures.length };
      }
    }
    return { result: await this.write(settings) };
  }

  /** What replaces the pictures that are lighter, with the ones that lost the most first. */
  private getNewPictures(): [number: number, stream: NewStream][] {
    const getGain = ([number, { data }]: [number, NewStream]) =>
      (this.readableFile.getStream(number)?.length ?? 0) - data.length;

    return [...this.shrunkPictures]
      .flatMap(([number, { stream }]): [number, NewStream][] =>
        stream ? [[number, stream]] : [],
      )
      .sort((a, b) => getGain(b) - getGain(a));
  }

  private async replacePictures(file: ObjectFile): Promise<void> {
    const { engine, isProtected } = this;
    const pictures = this.getNewPictures();

    if (!isProtected) {
      pictures.forEach(([number, stream]) =>
        replaceStream(file, number, stream),
      );
      return;
    }
    const encryptedStreams = await encryptStreams(
      engine.pdfium,
      file,
      engine.document.password,
      pictures.map(([, { data }]) => data),
    );
    pictures.forEach(([number, { properties }], index) => {
      const { data, filter, number: newNumber } = encryptedStreams[index];

      replaceStream(
        file,
        number,
        {
          data,
          properties: new Map(properties).set(
            'Filter',
            [filter, properties.get('Filter') ?? []].flat(),
          ),
        },
        newNumber,
      );
    });
    replaceReferences(
      file,
      new Map(
        pictures.map(([number], index) => [
          number,
          new PDFReference(encryptedStreams[index].number),
        ]),
      ),
    );
  }

  /** Gives whether there was something to do. */
  private async shrink(
    picture: Picture,
    { dpi, quality }: CompressionSettings,
  ): Promise<boolean> {
    const { hiddenNumbers, largest } = this.places;
    const { isMask, number } = picture;
    const place = hiddenNumbers.has(number) ? undefined : largest.get(number);
    const wantedScale = place ? (place.pixelSize * dpi) / POINTS_PER_INCH : 1;
    const scale = wantedScale < MAX_SCALE ? wantedScale : 1;
    const height = Math.max(1, Math.round(picture.height * scale));
    const width = Math.max(1, Math.round(picture.width * scale));
    const key = [height, width, ...(isMask ? [] : [quality])].join();

    if (this.shrunkPictures.get(number)?.key === key) {
      return false;
    }
    this.shrunkPictures.set(number, {
      key,
      stream:
        (isMask && scale === 1) || height * width > MAX_PIXELS
          ? undefined
          : await shrinkPicture(
              this.engine.pdfium,
              this.readableFile,
              picture,
              { height, width },
              quality,
              this.encodeJpeg,
            ),
    });
    return true;
  }

  private async write(settings: CompressionSettings): Promise<CompressedFile> {
    const { engine, isProtected } = this;
    const { document, pdfium } = engine;
    const file = new ObjectFile(this.bytes);

    removeExtras(file, settings);
    removeUsageRights(file);
    this.deflatedStreams.forEach(
      (stream, number) => stream && replaceStream(file, number, stream),
    );
    await this.replacePictures(file);

    if (!isProtected) {
      shareStreams(file);

      if (getVersion(engine) < COMPACT_VERSION) {
        file.getDictionary(file.trailer.get('Root'))?.set('Version', '/1.5');
      }
    }
    const bytes = await writeObjectFile(file, !isProtected);
    const places = this.getNewPictures().flatMap(
      ([number]) => this.places.largest.get(number) ?? [],
    );
    const differentPages = getDifferentPages(
      engine,
      bytes,
      document.pageIds,
      new Set(places.map(({ pageId }) => pageId)),
      isPageDamaged,
    );

    this.result?.close();
    this.result = loadFile(pdfium, new FileSource(bytes), document.password);

    return {
      differentPages,
      file: new Blob([bytes], { type: 'application/pdf' }),
      place: places.at(0),
    };
  }
}
