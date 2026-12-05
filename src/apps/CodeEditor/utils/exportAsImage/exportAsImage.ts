import { download } from '@/platform/utils/download';

import { convertSvg } from './utils/convertSvg';
import { renderSvg } from './utils/renderSvg';

const SCALE = 2;

export async function downloadAsPng(
  code: string,
  highlightedCode: string,
): Promise<void> {
  const svg = await renderSvg(code, highlightedCode, SCALE);
  const dataUrl = await convertSvg(svg, 'image/png');

  download('snippet.png', dataUrl);
}

export async function downloadAsSvg(
  code: string,
  highlightedCode: string,
): Promise<void> {
  const { dataUrl } = await renderSvg(code, highlightedCode, SCALE);

  download('snippet.svg', dataUrl);
}

export async function openAsPng(
  code: string,
  highlightedCode: string,
): Promise<void> {
  const svg = await renderSvg(code, highlightedCode, SCALE);
  const dataUrl = await convertSvg(svg, 'image/png');

  const newDocument = window.open()?.document;

  if (newDocument !== undefined) {
    const iframe = newDocument.createElement('iframe');
    iframe.allowFullscreen = true;
    iframe.src = dataUrl;
    iframe.style.cssText = 'border:0; height:100%; width:100%;';
    newDocument.body.appendChild(iframe);
  }
}
