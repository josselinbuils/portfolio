import { toBlob } from '@/apps/shared/utils/toBlob';

import { type ToolListenerData } from '../../../types/ToolDescriptor';
import { useObjectStore } from '../../object/useObjectStore';
import { useSelectionStore } from '../useSelectionStore';
import { getPiece } from './getPiece';

/** Copies the selection, or the whole image when there is none. */
export async function copyImage(data: ToolListenerData): Promise<void> {
  const { selection } = useSelectionStore.getState();
  const canvas = selection ? getPiece(data, selection) : data.mainCanvas;

  useObjectStore.setState({ failure: null });

  try {
    await navigator.clipboard.write([
      new ClipboardItem({ 'image/png': toBlob(canvas) }),
    ]);
  } catch {
    useObjectStore.setState({
      failure: { message: 'The image could not be copied.' },
    });
  }
}
