/** Nothing if the visitor chooses none. */
export async function pickFile(accept: string): Promise<File | undefined> {
  const { promise, resolve } = Promise.withResolvers<File | undefined>();
  const input = document.createElement('input');

  input.accept = accept;
  input.hidden = true;
  input.type = 'file';
  input.addEventListener('cancel', () => resolve(undefined));
  input.addEventListener('change', () => resolve(input.files?.[0]));
  document.body.append(input);
  input.click();

  try {
    return await promise;
  } finally {
    input.remove();
  }
}
