import { readPrintSettings } from '../../file/helpers/readPrintSettings';
import { parseXml } from '../../file/helpers/xml';

/** Of the sheets that no file has. */
export const DEFAULT_SETTINGS = readPrintSettings(
  parseXml('<worksheet></worksheet>'),
);
