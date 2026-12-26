import { useState } from 'preact/hooks';

/** Accepts the files dropped on an element, which something can cover meanwhile. */
export function useFileDrop(
  handleFiles: (files: File[], event: DragEvent) => void,
) {
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

  function acceptFiles(event: DragEvent) {
    if (event.dataTransfer?.types.includes('Files')) {
      event.preventDefault();
      setIsDraggingFiles(true);
    }
  }

  return {
    coverProps: { onDragLeave: () => setIsDraggingFiles(false) },
    dropProps: {
      onDragEnter: acceptFiles,
      onDragOver: acceptFiles,
      onDrop: (event: DragEvent) => {
        const files = [...(event.dataTransfer?.files ?? [])];

        if (files.length > 0) {
          event.preventDefault();
          handleFiles(files, event);
        }
        setIsDraggingFiles(false);
      },
    },
    isDraggingFiles,
  };
}
