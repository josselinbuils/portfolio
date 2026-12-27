import { type RemoteFile } from '@/apps/shared/utils/loadFile';

const DATA_URL =
  'https://cdn.jsdelivr.net/gh/tesseract-ocr/tessdata_fast@4.1.0';
const ENGINE_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0';

/** Tesseract, and the code that runs its wasm. */
export const ENGINE_FILES: Record<'code' | 'wasm', RemoteFile> = {
  code: {
    bytes: 89_271,
    downloadBytes: 20_578,
    sha256: 'e48e2f02ddae3716c8dd24bf41cd290d4efa96892d689cdc4013c2545d63f469',
    url: `${ENGINE_URL}/tesseract-core-simd-lstm.js`,
  },
  wasm: {
    bytes: 2_857_601,
    downloadBytes: 823_493,
    sha256: '34e8d50cac216427d86bf397d610fdd9f49492539bbcdfbfccc4eda20c810bea',
    url: `${ENGINE_URL}/tesseract-core-simd-lstm.wasm`,
  },
};

/** By code of the language in the browsers. */
export const LANGUAGE_FILES: Record<string, RemoteFile & { name: string }> = {
  de: {
    bytes: 1_525_436,
    downloadBytes: 754_235,
    name: 'deu',
    sha256: '19d219bbb6672c869d20a9636c6816a81eb9a71796cb93ebe0cb1530e2cdb22d',
    url: `${DATA_URL}/deu.traineddata`,
  },
  en: {
    bytes: 4_113_088,
    downloadBytes: 1_633_293,
    name: 'eng',
    sha256: '7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2',
    url: `${DATA_URL}/eng.traineddata`,
  },
  es: {
    bytes: 2_294_433,
    downloadBytes: 971_802,
    name: 'spa',
    sha256: '6f2e04d02774a18f01bed44b1111f2cd7f3ba7ac9dc4373cd3f898a40ea6b464',
    url: `${DATA_URL}/spa.traineddata`,
  },
  fr: {
    bytes: 1_130_365,
    downloadBytes: 531_792,
    name: 'fra',
    sha256: 'ced037562e8c80c13122dece28dd477d399af80911a28791a66a63ac1e3445ca',
    url: `${DATA_URL}/fra.traineddata`,
  },
  it: {
    bytes: 2_701_314,
    downloadBytes: 1_086_154,
    name: 'ita',
    sha256: 'b8f89e1e785118dac4d51ae042c029a64edb5c3ee42ef73027a6d412748d8827',
    url: `${DATA_URL}/ita.traineddata`,
  },
  nl: {
    bytes: 6_050_296,
    downloadBytes: 2_379_830,
    name: 'nld',
    sha256: 'ced0e5e046a84c908a6aa7accbef9a232c4a5d9a8276691b81c6ee64d02963f6',
    url: `${DATA_URL}/nld.traineddata`,
  },
  pt: {
    bytes: 1_982_756,
    downloadBytes: 870_477,
    name: 'por',
    sha256: 'c4932b937207a9514b7514d518b931a99938c02a28a5a5a553f8599ed58b7deb',
    url: `${DATA_URL}/por.traineddata`,
  },
};
