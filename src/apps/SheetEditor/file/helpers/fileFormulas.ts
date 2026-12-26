import { replaceTokens } from '../../formulas/helpers/replaceTokens';
import { type Token, tokenizeFormula } from '../../formulas/tokenizeFormula';

/** Functions that the files write with a prefix, as they are more recent than the format. */
const RECENT_FUNCTIONS = new Set(
  `ACOT ACOTH AGGREGATE ANCHORARRAY ARABIC ARRAYTOTEXT BASE BETA.DIST BETA.INV
  BINOM.DIST BINOM.DIST.RANGE BINOM.INV BITAND BITLSHIFT BITOR BITRSHIFT BITXOR
  BYCOL BYROW CEILING.MATH CEILING.PRECISE CHISQ.DIST CHISQ.DIST.RT CHISQ.INV
  CHISQ.INV.RT CHISQ.TEST CHOOSECOLS CHOOSEROWS COMBINA CONCAT CONFIDENCE.NORM
  CONFIDENCE.T COT COTH COVARIANCE.P COVARIANCE.S CSC CSCH DAYS DECIMAL
  DETECTLANGUAGE DROP ERF.PRECISE ERFC.PRECISE EXPAND EXPON.DIST F.DIST
  F.DIST.RT F.INV F.INV.RT F.TEST FILTER FILTERXML FLOOR.MATH FLOOR.PRECISE
  FORECAST.ETS FORECAST.ETS.CONFINT FORECAST.ETS.SEASONALITY FORECAST.ETS.STAT
  FORECAST.LINEAR FORMULATEXT GAMMA GAMMA.DIST GAMMA.INV GAMMALN.PRECISE GAUSS
  GROUPBY HSTACK HYPGEOM.DIST IFNA IFS IMAGE IMCOSH IMCOT IMCSC IMCSCH IMSEC
  IMSECH IMSINH IMTAN ISFORMULA ISOMITTED ISOWEEKNUM LAMBDA LET LOGNORM.DIST
  LOGNORM.INV MAKEARRAY MAP MAXIFS MINIFS MODE.MULT MODE.SNGL MUNIT
  NEGBINOM.DIST NORM.DIST NORM.INV NORM.S.DIST NORM.S.INV NUMBERVALUE PDURATION
  PERCENTILE.EXC PERCENTILE.INC PERCENTOF PERCENTRANK.EXC PERCENTRANK.INC
  PERMUTATIONA PHI PIVOTBY POISSON.DIST QUARTILE.EXC QUARTILE.INC QUERYSTRING
  RANDARRAY RANK.AVG RANK.EQ REDUCE REGEXEXTRACT REGEXREPLACE REGEXTEST RRI SCAN
  SEC SECH SEQUENCE SHEET SHEETS SINGLE SKEW.P SORT SORTBY STDEV.P STDEV.S
  SWITCH T.DIST T.DIST.2T T.DIST.RT T.INV T.INV.2T T.TEST TAKE TEXTAFTER
  TEXTBEFORE TEXTJOIN TEXTSPLIT TOCOL TOROW TRANSLATE TRIMRANGE UNICHAR UNICODE
  UNIQUE VALUETOTEXT VAR.P VAR.S VSTACK WEBSERVICE WEIBULL.DIST WRAPCOLS
  WRAPROWS XLOOKUP XMATCH XOR Z.TEST`.split(/\s+/),
);
/** Functions whose result can fill any number of cells. */
const DYNAMIC_FUNCTIONS = new Set(
  `BYCOL BYROW CHOOSECOLS CHOOSEROWS DROP EXPAND FILTER GROUPBY HSTACK MAKEARRAY
  MAP PIVOTBY RANDARRAY SCAN SEQUENCE SORT SORTBY TAKE TEXTSPLIT TOCOL TOROW
  TRIMRANGE UNIQUE VSTACK WRAPCOLS WRAPROWS`.split(/\s+/),
);
const SHEET_FUNCTIONS = new Set(['FILTER', 'SORT']);

export function isDynamicFormula(formula: string): boolean {
  return tokenizeFormula(formula).some(
    ({ text, type }) =>
      type === 'function' && DYNAMIC_FUNCTIONS.has(text.toUpperCase()),
  );
}

/** Without the prefixes of the file, which only Excel needs. */
export function readFormula(formula: string): string {
  return formula.includes('_xl')
    ? formula
        .replace(
          /("[^"]*")|_xlfn\.ANCHORARRAY\(([^()]*)\)/g,
          (match, text?: string, reference?: string) =>
            text === undefined ? `${reference}#` : match,
        )
        .replace(
          /("[^"]*")|_xl(?:fn|pm|ws)\./g,
          (_, text: string | undefined) => text ?? '',
        )
    : formula;
}

/** In the syntax of the file. */
export function writeFormula(
  formula: string,
  {
    isArray,
    tableName = '',
  }: {
    isArray?: boolean;
    /** Of the table around the cell. */
    tableName?: string;
  } = {},
): string {
  if (!/[#.@A-Z[]/i.test(formula)) {
    return formula;
  }
  const parameters = getParameters(formula);

  const writeToken = (
    { text, type }: Token,
    index: number,
    tokens: Token[],
  ): string | undefined => {
    const isParameter = parameters.has(text.toUpperCase());

    if (type === 'function') {
      const name = text.toUpperCase();

      if (isParameter) {
        return `_xlpm.${text}`;
      }
      return RECENT_FUNCTIONS.has(name)
        ? `_xlfn.${SHEET_FUNCTIONS.has(name) ? '_xlws.' : ''}${name}`
        : undefined;
    }
    if (type === 'name') {
      return isParameter ? `_xlpm.${text}` : undefined;
    }
    if (type === 'table') {
      return writeTableReference(text, tableName);
    }
    if (type === 'reference' && isSpill(tokens.at(index + 1))) {
      return `_xlfn.ANCHORARRAY(${text})`;
    }
    return isSpill(tokens[index]) || (type === 'operator' && text === '@')
      ? ''
      : undefined;
  };

  return replaceTokens(formula, (token, index, tokens) => {
    const result = writeToken(token, index, tokens);

    // Excel only takes the cell of the same row by itself outside of the arrays.
    return isArray &&
      index > 0 &&
      tokens[index - 1].text === '@' &&
      ['name', 'reference', 'table'].includes(token.type)
      ? `_xlfn.SINGLE(${result ?? token.text})`
      : result;
  });
}

/** Names that the functions LET and LAMBDA define. */
function getParameters(formula: string): Set<string> {
  const parameters = new Set<string>();

  if (!/\b(?:LAMBDA|LET)\s*\(/i.test(formula)) {
    return parameters;
  }
  const calls: { argument: number; name: string }[] = [];

  replaceTokens(formula, ({ text, type }, index, tokens) => {
    const call = calls.at(-1);

    if (text === '(' || text === '{') {
      const previous = tokens.at(index - 1);

      calls.push({
        argument: 0,
        name:
          index > 0 && previous?.type === 'function'
            ? previous.text.toUpperCase()
            : '',
      });
    } else if (text === ')' || text === '}') {
      calls.pop();
    } else if (call && type === 'separator') {
      call.argument++;
    } else if (
      call &&
      type === 'name' &&
      tokens.at(index + 1)?.type === 'separator' &&
      ['(', ',', ';'].includes(tokens[index - 1].text) &&
      (call.name === 'LAMBDA' ||
        (call.name === 'LET' && call.argument % 2 === 0))
    ) {
      parameters.add(text.toUpperCase());
    }
    return undefined;
  });
  return parameters;
}

function isSpill(token: Token | undefined): boolean {
  return token?.type === 'operator' && token.text === '#';
}

/** Turns Table[@Price] into Table[[#This Row],[Price]]. */
function writeTableReference(text: string, tableName: string): string {
  const start = text.indexOf('[');
  const name = text.slice(0, start) || tableName;
  const content = text.slice(start + 1, -1).trim();

  if (!content.startsWith('@')) {
    return name + text.slice(start);
  }
  const column = content.slice(1).trim();

  if (column === '') {
    return `${name}[#This Row]`;
  }
  return `${name}[[#This Row],${column.startsWith('[') ? column : `[${column}]`}]`;
}
