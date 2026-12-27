/** None if the visitor cancels. */
export async function pickFiles(
  accept: string,
  isMultiple = true,
): Promise<File[]> {
  const { promise, resolve } = Promise.withResolvers<File[]>();
  const input = document.createElement('input');

  input.accept = accept;
  input.hidden = true;
  input.multiple = isMultiple;
  input.type = 'file';
  input.addEventListener('cancel', () => resolve([]));
  input.addEventListener('change', () => resolve([...(input.files ?? [])]));
  document.body.append(input);
  input.click();

  try {
    return await promise;
  } finally {
    input.remove();
  }
}
