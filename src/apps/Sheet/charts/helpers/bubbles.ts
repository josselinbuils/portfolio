import { type Rect } from '../../components/Grid/helpers/view';
import { type SeriesData } from './getSpans';
import { type GroupData } from './layoutPlot';

/** In pixels, 0 for the bubbles that are not shown. */
export type GetBubbleRadius = (
  group: GroupData['group'],
  size: number,
) => number;

/** Diameter of the largest one, as a share of the smallest side of the plot. */
const SIZE_MAX = 0.25;

/** The largest value has the largest bubble, among all the series. */
export function createBubbleSizer(
  groups: readonly GroupData[],
  radiusMax: number,
): GetBubbleRadius {
  const max = groups
    .flatMap(({ group, series }) =>
      series.flatMap((data) =>
        data.spans.map((_, index) =>
          getShownSize(group, getBubbleSize(data, index)),
        ),
      ),
    )
    .reduce((result, size) => Math.max(result, size), 0);

  return (group, size) => {
    const share = max > 0 ? getShownSize(group, size) / max : 0;

    return radiusMax * (group.bubbles?.areWidths ? share : Math.sqrt(share));
  };
}

export function getBubbleRadiusMax(
  groups: readonly GroupData[],
  { height, width }: Pick<Rect, 'height' | 'width'>,
): number {
  const scale = Math.max(
    0,
    ...groups.map(({ group }) =>
      group.kind === 'bubble' ? (group.bubbles?.scale ?? 1) : 0,
    ),
  );

  return (Math.min(height, width) * SIZE_MAX * scale) / 2;
}

/** They have the same size when the chart has none. */
export function getBubbleSize({ sizes }: SeriesData, index: number): number {
  return sizes.length > 0 ? (sizes.at(index)?.value ?? 0) : 1;
}

function getShownSize({ bubbles }: GroupData['group'], size: number): number {
  return bubbles?.areNegativesShown ? Math.abs(size) : Math.max(size, 0);
}
