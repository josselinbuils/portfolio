export function download(filename: string, content: Blob | string): void {
  const url =
    typeof content === 'string' ? content : URL.createObjectURL(content);
  const element = document.createElement('a');
  element.setAttribute('href', url);
  element.setAttribute('download', filename);
  element.style.display = 'none';
  document.body.appendChild(element);
  element.click();
  document.body.removeChild(element);

  if (url !== content) {
    URL.revokeObjectURL(url);
  }
}
