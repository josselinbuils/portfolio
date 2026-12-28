import { findChild, getText, type XmlNode } from '../../file/helpers/xml';
import { type Theme } from '../../types/Theme';
import { type ChartFont, type TrendLine } from '../types';
import {
  getNumber,
  getValue,
  isOn,
  readFormat,
  readOffset,
  readTextFont,
} from './readNode';
import { readShape } from './readShape';

const KINDS: Record<string, TrendLine['kind']> = {
  exp: 'exponential',
  linear: 'linear',
  log: 'logarithmic',
  movingAvg: 'movingAverage',
  poly: 'polynomial',
  power: 'power',
};
const ORDER_MAX = 6;

export function readTrendLine(
  node: XmlNode,
  theme: Theme,
  font: ChartFont,
): TrendLine {
  const label = findChild(node, 'trendlineLbl');

  return {
    backward: getNumber(node, 'backward') ?? 0,
    font: readTextFont(findChild(label, 'txPr'), theme, font),
    format: readFormat(label),
    forward: getNumber(node, 'forward') ?? 0,
    hasDetermination: isOn(node, 'dispRSqr'),
    hasEquation: isOn(node, 'dispEq'),
    intercept: getNumber(node, 'intercept'),
    kind: KINDS[getValue(node, 'trendlineType') ?? ''] ?? 'linear',
    name: getText(findChild(node, 'name')) || undefined,
    offset: readOffset(label),
    order: Math.min(getNumber(node, 'order') ?? 2, ORDER_MAX),
    period: Math.max(getNumber(node, 'period') ?? 2, 1),
    stroke: readShape(findChild(node, 'spPr'), theme).stroke,
  };
}
