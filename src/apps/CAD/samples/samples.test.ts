import { measureVolume, setOC } from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import { applyFeature, INITIAL_STATE } from '../kernel/helpers/applyFeature';
import { exportBodies } from '../kernel/helpers/exportBodies';
import { rebuildTimeline } from '../kernel/helpers/rebuildTimeline';
import { type Point3 } from '../types/Feature';
import { cross, dot } from '../utils/plane';
import { parseDocument } from '../utils/savedDocument';
import { SAMPLES } from './samples';

describe('samples', { timeout: 20_000 }, () => {
  /** Of a binary STL file, with the edges that are not between two triangles. */
  const readSTL = async (file: Blob) => {
    const view = new DataView(await file.arrayBuffer());
    const openEdges = new Set<string>();
    let volume = 0;

    for (let start = 84; start < view.byteLength; start += 50) {
      const [a, b, c] = [12, 24, 36].map((corner) =>
        [0, 4, 8].map((axis) => view.getFloat32(start + corner + axis, true)),
      ) as [Point3, Point3, Point3];
      volume += dot(a, cross(b, c)) / 6;

      for (const [from, to] of [
        [a, b],
        [b, c],
        [c, a],
      ]) {
        if (!openEdges.delete(`${to.join()} ${from.join()}`)) {
          openEdges.add(`${from.join()} ${to.join()}`);
        }
      }
    }
    return { openEdges: [...openEdges], volume };
  };

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  it.each(SAMPLES)('builds $name', async ({ getDocument, getPicture }) => {
    const { features } = parseDocument(await getDocument())!;
    const steps = await rebuildTimeline(
      features,
      [],
      INITIAL_STATE,
      applyFeature,
      String,
    );

    expect((await getPicture()).length).toBeGreaterThan(0);
    expect(steps.flatMap(({ error }) => error ?? [])).toEqual([]);

    const bodies = [...steps.at(-1)!.state.bodies];
    expect(bodies.length).toBeGreaterThan(0);

    for (const [name, shape] of bodies) {
      const { file, warning } = await exportBodies('stl', [
        { color: '#a7b6c8', material: 'plastic', name, shape },
      ]);
      const { openEdges, volume } = await readSTL(file);

      expect(warning).toBeUndefined();
      expect(openEdges).toEqual([]);
      expect(volume / measureVolume(shape)).toBeCloseTo(1, 2);
    }
  });
});
