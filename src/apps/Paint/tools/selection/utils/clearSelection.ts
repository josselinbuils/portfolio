import { useSelectionStore } from '../useSelectionStore';

export function clearSelection(): void {
  useSelectionStore.setState({ selection: null });
}
