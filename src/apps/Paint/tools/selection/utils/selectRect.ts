import { useSelectionStore } from '../useSelectionStore';

export function selectRect(rect: {
  height: number;
  width: number;
  x: number;
  y: number;
}): void {
  const { height, width, x, y } = rect;

  useSelectionStore.setState({
    selection: {
      ...rect,
      outline: `M${x} ${y}h${width}v${height}h${-width}Z`,
    },
  });
}
