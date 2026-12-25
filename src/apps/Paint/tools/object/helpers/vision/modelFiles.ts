import runtimeUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';

import upscalerUrl from './realesr-general-x2.onnx?url';

const DEPTH_URL =
  'https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx';
const MIGAN_URL =
  'https://huggingface.co/andraniksargsyan/migan/resolve/406830d0fa60666da0071c342ad2fbc8f30c5c64';
const SLIMSAM_URL =
  'https://huggingface.co/Xenova/slimsam-77-uniform/resolve/5850ab45f587c112167512ffef949107115e26a0/onnx';

export const MODEL_CACHE = 'paint-models';

export type Backend = 'wasm' | 'webgpu';

export type ModelFile = {
  bytes: number;
  downloadBytes?: number; // when the server compresses it
  sha256: string;
  url: string;
};

export type ModelFiles = Record<'runtime' | ModelName, ModelFile>;

export type ModelName =
  'decoder' | 'depth' | 'encoder' | 'inpainter' | 'upscaler';

const commonFiles = {
  depth: {
    bytes: 19_126_267,
    sha256: 'eca72971aea64216d767c70c534160de53b5435b588d362bac6dbd5a73f9bf1e',
    url: `${DEPTH_URL}/model_q4f16.onnx`,
  },
  inpainter: {
    bytes: 28_079_181,
    sha256: '6f1f3530a1a2324b19752018ce756088b07973cda8d7d890034ace5c8a48c40b',
    url: `${MIGAN_URL}/migan_pipeline_v2.onnx`,
  },
  runtime: {
    bytes: 28_747_738,
    downloadBytes: 6_000_000,
    sha256: 'ca319e9539cd0f1e291cf56074760121eaf39650f5dbf84b6e52c07f4b2944ec',
    url: runtimeUrl,
  },
  upscaler: {
    bytes: 2_392_280,
    sha256: '5100a05629b5d9853d47268fc2fcdd549d70617176fe764aa525f157fd10054e',
    url: upscalerUrl,
  },
};

export const modelFiles: Record<Backend, ModelFiles> = {
  wasm: {
    ...commonFiles,
    decoder: {
      bytes: 4_903_810,
      sha256:
        'cb90b279f549d2cab7fd6e20c38522438c65d84bdcca3d2a764cff7d857fdce2',
      url: `${SLIMSAM_URL}/prompt_encoder_mask_decoder_quantized.onnx`,
    },
    encoder: {
      bytes: 8_882_165,
      sha256:
        'cce23c7b2e5d4f330932738fb67ba518e04b0d99ccdd1cccd22a7da4e01f2971',
      url: `${SLIMSAM_URL}/vision_encoder_quantized.onnx`,
    },
  },
  // Half precision, which needs the shader-f16 feature
  webgpu: {
    ...commonFiles,
    decoder: {
      bytes: 8_550_118,
      sha256:
        'df24d49a6f1a5dc0dbbecd84ca0fff9f14c76e63b81fd35c2b92c1321b007f71',
      url: `${SLIMSAM_URL}/prompt_encoder_mask_decoder_fp16.onnx`,
    },
    encoder: {
      bytes: 12_170_657,
      sha256:
        '11aaeb49c75e7b3f4cbf8a32c2c819406520c6b3affb4068ff474b2240c8aa38',
      url: `${SLIMSAM_URL}/vision_encoder_fp16.onnx`,
    },
  },
};

export function getDownloadBytes({ bytes, downloadBytes }: ModelFile): number {
  return downloadBytes ?? bytes;
}

export function getDownloadFailure(): string {
  return navigator.onLine
    ? 'The download failed.'
    : 'You are offline: connect to the Internet to download the models.';
}
