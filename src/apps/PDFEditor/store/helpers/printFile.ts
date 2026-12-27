const FRAME_ID = 'pdf-editor-print';

/** Prints a file with the PDF viewer of the browser, in a frame that is not seen. */
export async function printFile(file: Blob): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<unknown>();
  const url = URL.createObjectURL(file);
  const frame = document.createElement('iframe');

  document.querySelector<HTMLIFrameElement>(`#${FRAME_ID}`)?.remove();
  frame.id = FRAME_ID;
  frame.tabIndex = -1;
  frame.title = 'File to print';
  // Some browsers do not print a frame that is hidden
  frame.style.cssText =
    'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
  frame.addEventListener('load', resolve, { once: true });
  frame.src = url;
  document.body.append(frame);

  // The frame stays there, since nothing tells when the file is printed
  await promise;
  URL.revokeObjectURL(url);
  frame.contentWindow?.focus();
  frame.contentWindow?.print();
}
