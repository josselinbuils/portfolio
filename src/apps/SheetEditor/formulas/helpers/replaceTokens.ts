import { type Token, tokenizeFormula } from '../tokenizeFormula';

/** Everything between the tokens and the ones without a replacement stay as they are. */
export function replaceTokens(
  formula: string,
  getReplacement: (
    token: Token,
    index: number,
    tokens: Token[],
  ) => string | undefined,
): string {
  let end = 0;
  let result = '';

  tokenizeFormula(formula).forEach((token, index, tokens) => {
    const replacement = getReplacement(token, index, tokens);

    if (replacement !== undefined && replacement !== token.text) {
      result += formula.slice(end, token.start) + replacement;
      end = token.end;
    }
  });
  return end === 0 ? formula : result + formula.slice(end);
}
