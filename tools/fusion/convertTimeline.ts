/**
 * Converts what ExportTimeline.py exported from Fusion into a document of
 * CADEditor, and compares the volume of the bodies with the ones of Fusion.
 *
 * tsx tools/fusion/convertTimeline.ts <timeline.json> <part.cad> [-v]
 */
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { setOC } from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';

import { serialiseDocument } from '@/apps/CADEditor/utils/savedDocument';

import { compareBodies, describeComparison } from './helpers/compareBodies';
import { Conversion } from './helpers/Conversion';
import { convertStep } from './helpers/convertStep';
import { createDocument } from './helpers/createDocument';
import { describeError } from './helpers/describeError';
import { type FusionStep, type FusionTimeline } from './types/FusionTimeline';

const {
  positionals: [inputPath, outputPath],
  values: { verbose },
} = parseArgs({
  allowPositionals: true,
  options: { verbose: { short: 'v', type: 'boolean' } },
});

if (!inputPath || !outputPath) {
  throw new Error('Usage: convertTimeline.ts <timeline.json> <part.cad>');
}
const fusionTimeline = JSON.parse(
  await readFile(inputPath, 'utf8'),
) as FusionTimeline;
const conversion = new Conversion(fusionTimeline.timeline);
let convertedCount = 0;

setOC(await initOpenCascade({ print: () => undefined }));

for (const step of fusionTimeline.timeline) {
  const start = performance.now();
  const featureCount = conversion.features.length;

  if (await tryStep(step)) {
    convertedCount += 1;
  }
  if (verbose) {
    console.log(
      step.index,
      step.name,
      `+${conversion.features.length - featureCount}`,
      compareBodies(conversion, step.bodies ?? [])
        .map(describeComparison)
        .join(' | '),
      `${Math.round(performance.now() - start)} ms`,
    );
  }
}
await writeFile(
  outputPath,
  serialiseDocument(createDocument(conversion, fusionTimeline)),
);

console.log('\nVolume of the bodies, compared with Fusion, in cm³');
fusionTimeline.components
  .flatMap(({ bodies }) => compareBodies(conversion, bodies))
  .forEach((comparison) => console.log('-', describeComparison(comparison)));
console.log(
  `\n${convertedCount} of the ${fusionTimeline.timeline.length} steps converted into ${conversion.features.length} features`,
);
conversion.notes.forEach((note) => console.log('-', note));

/** What cannot be converted is left out, the next steps may not need it. */
async function tryStep(step: FusionStep): Promise<boolean> {
  try {
    await conversion.tryAll(() => convertStep(conversion, step));
    return true;
  } catch (error) {
    conversion.addNote(step, `left out, ${describeError(error)}`);
    return false;
  }
}
