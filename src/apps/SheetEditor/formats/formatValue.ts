import { type CellValue } from '../types/Workbook';
import { formatDate } from './helpers/formatDate';
import { formatNumber } from './helpers/formatNumber';
import { getLocale, type Locale } from './helpers/getLocale';
import { type FormatSection, parseFormat } from './helpers/parseFormat';

export type FormatOptions = {
  /** The one of the visitor if missing. */
  locale?: string;
  usesDates1904: boolean;
};

export type FormattedValue = { color?: string; text: string };

/** Shown as the visitor writes the dates, whatever their code says. */
export const DATE_FORMAT = 'mm-dd-yy';
/** Same as the one of the dates, with the time. */
export const DATE_TIME_FORMAT = 'm/d/yy h:mm';
/** What is typed in a cell stays as it is. */
export const TEXT_FORMAT = '@';

export function formatValue(
  value: CellValue | undefined,
  format: string,
  {
    isExact,
    locale: tag,
    maxLength = Infinity,
    usesDates1904,
  }: FormatOptions & {
    /** Whether the dates follow their code rather than the habits of the visitor. */
    isExact?: boolean;
    /** Number of characters that fit in the cell: General rounds the numbers to it. */
    maxLength?: number;
  },
): FormattedValue {
  if (value === undefined) {
    return { text: '' };
  }
  if (typeof value === 'object') {
    return { text: value.error };
  }
  const locale = getLocale(tag);
  const sections = parseFormat(
    isExact ? format : getLocalFormat(format, locale),
  );

  if (typeof value !== 'number') {
    return formatText(
      typeof value === 'string' ? value : String(value).toUpperCase(),
      sections,
    );
  }
  const { hasSign, section } = findSection(value, sections);
  const { color, isDate, systemFormat, tokens } = section;

  if (isDate) {
    const [dateSection] = systemFormat
      ? parseFormat(
          systemFormat === 'date' ? locale.longDateFormat : locale.timeFormat,
        )
      : [section];

    return {
      color,
      text: formatDate(value, dateSection, locale, usesDates1904),
    };
  }
  const sign = value < 0 && hasSign ? '-' : '';
  const { isZero, text } = formatNumber(
    Math.abs(value),
    tokens,
    locale,
    maxLength - sign.length,
  );

  return { color, text: isZero ? text : sign + text };
}

function findSection(
  value: number,
  sections: readonly FormatSection[],
): { hasSign: boolean; section: FormatSection } {
  const [general] = parseFormat('General');
  const numberSections =
    sections.length > 3
      ? sections.slice(0, 3)
      : sections.filter((section) => !hasText(section));
  const [firstSection = general] = numberSections;

  if (!numberSections.some(({ condition }) => condition)) {
    const index = value < 0 ? 1 : 2;

    return {
      hasSign: numberSections.length < 2,
      section: (value <= 0 && numberSections.at(index)) || firstSection,
    };
  }
  const { operand, operator } = firstSection.condition ?? {
    operand: 0,
    operator: '>',
  };
  const section =
    numberSections.find(({ condition }, index) =>
      index || condition
        ? !condition || isMet(value, condition)
        : isMet(value, { operand, operator }),
    ) ?? general;

  return {
    hasSign: section.condition
      ? !hasOnlyNegatives(section.condition)
      : section === general ||
        section === firstSection ||
        numberSections.length > 2 ||
        operator === '=' ||
        (operand >= 0 && operator.startsWith('>')),
    section,
  };
}

function formatText(
  value: string,
  sections: readonly FormatSection[],
): FormattedValue {
  const section = sections.at(3) ?? sections.findLast(hasText);

  return section
    ? {
        color: section.color,
        text: section.tokens
          .map(({ text, type }) =>
            type === 'general' || type === 'text' ? value : text,
          )
          .join(''),
      }
    : { text: value };
}

function getLocalFormat(
  format: string,
  { dateFormat, dateTimeFormat }: Locale,
): string {
  switch (format) {
    case DATE_FORMAT:
      return dateFormat;
    case DATE_TIME_FORMAT:
      return dateTimeFormat;
    default:
      return format;
  }
}

function hasOnlyNegatives({
  operand,
  operator,
}: NonNullable<FormatSection['condition']>): boolean {
  return operand < 0
    ? ['<', '<=', '='].includes(operator)
    : operand === 0 && operator === '<';
}

function hasText({ tokens }: FormatSection): boolean {
  return tokens.some(({ type }) => type === 'text');
}

function isMet(
  value: number,
  { operand, operator }: NonNullable<FormatSection['condition']>,
): boolean {
  switch (operator) {
    case '<':
      return value < operand;
    case '<=':
      return value <= operand;
    case '<>':
      return value !== operand;
    case '=':
      return value === operand;
    case '>':
      return value > operand;
    default:
      return value >= operand;
  }
}
