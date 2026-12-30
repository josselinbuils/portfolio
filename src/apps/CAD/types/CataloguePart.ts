import { type PartCredit } from './Feature';

/** Part of the catalogue, once what it tells is checked. */
export type CataloguePart = Pick<
  PartCredit,
  'id' | 'licence' | 'source' | 'sourceUrl'
> & {
  attributes: Record<string, PartValue>;
  family: string;
  /** Of its file, in bytes. */
  fileSize: number;
  fileUrl: string;
  name: string;
  pictureUrl?: string;
  sha256: string;
  standard?: string;
  tags: string[];
};

export type PartValue = boolean | number | string;
