import { commitEditing } from '../../../store/editingActions';

/** Keeps what is being typed before an action, which is not done if that is refused. */
export function afterTyping(action: () => void): () => void {
  return () => {
    if (commitEditing()) {
      action();
    }
  };
}
