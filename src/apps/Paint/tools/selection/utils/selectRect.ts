import { useSelectionStore } from '../useSelectionStore';

export function selectRect(rect: {
  height: number;
  width: number;
  x: number;
  y: number;
}): void {
  const { height, width } = rect;

  useSelectionStore.setState({
    selection: { ...rect, outline: `M0 0H${width}V${height}H0Z` },
  });
}
