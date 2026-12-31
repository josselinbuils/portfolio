import { exportSTEP, makeBaseBox, measureVolume, setOC } from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  type EdgeRef,
  type Feature,
  type FeatureOf,
  type SketchShape,
} from '../../../types/Feature';
import { type MeshEdge } from '../../../types/Model';
import { createEdgeRefs } from '../../../utils/topologyRefs';
import { applyFeature, INITIAL_STATE } from '../applyFeature';
import { meshShape } from '../meshShape';
import { rebuildTimeline } from '../rebuildTimeline';
import { cleanUpTimeline } from './cleanUpTimeline';

const PLATE: SketchShape = {
  height: 40,
  type: 'rectangle',
  width: 60,
  x: 0,
  y: 0,
};

describe('cleanUpTimeline', () => {
  const rebuild = async (features: Feature[]) =>
    rebuildTimeline(features, [], INITIAL_STATE, applyFeature, (error) =>
      error instanceof Error ? error.message : 'Kernel error',
    );

  /** Checks that the result can be built again, from its features only. */
  async function cleanUp(features: Feature[]): Promise<Feature[]> {
    const steps = await rebuild(features);
    const volumes = getVolumes(steps);
    const cleanedFeatures = (await cleanUpTimeline(steps)).map(
      ({ feature }) => feature,
    );
    const newSteps = await rebuild(cleanedFeatures);

    expect(newSteps.filter(({ error }) => error)).toHaveLength(
      steps.filter(({ error }) => error).length,
    );
    expect(getVolumes(newSteps)).toEqual(volumes);

    return cleanedFeatures;
  }

  const extrude = (
    id: string,
    sketchId: string,
    changes: Partial<FeatureOf<'extrude'>> = {},
  ): Feature => ({
    distance: 10,
    id,
    name: id,
    operation: 'new',
    sketchId,
    targetId: '',
    throughAll: false,
    type: 'extrude',
    ...changes,
  });

  const fillet = (id: string, edges: EdgeRef[], size = 2): Feature => ({
    edges,
    id,
    name: id,
    size,
    type: 'fillet',
  });

  async function findEdges(
    features: Feature[],
    isPicked: (edge: MeshEdge) => boolean,
  ): Promise<EdgeRef[]> {
    const steps = await rebuild(features);
    const body = steps.at(-1)!.state.bodies.get('plate')!;
    const mesh = meshShape(body);

    return createEdgeRefs(
      mesh.edges.flatMap((edge, index) =>
        isPicked(edge)
          ? [{ bodyId: 'plate', index, kind: 'edge' as const }]
          : [],
      ),
      [{ ...mesh, id: 'plate' }],
    );
  }

  const getIds = (features: Feature[]) => features.map(({ id }) => id);

  const getVolumes = (steps: Awaited<ReturnType<typeof rebuild>>) =>
    [...steps.at(-1)!.state.bodies].map(
      ([id, body]) => `${id}: ${measureVolume(body).toFixed(3)}`,
    );

  const sketch = (id: string, shapes: SketchShape[], offset = 0): Feature => ({
    id,
    name: id,
    offset,
    plane: 'XY',
    shapes,
    type: 'sketch',
  });

  const hole = (x: number): SketchShape => ({
    diameter: 6,
    type: 'circle',
    x,
    y: 0,
  });

  const plate = [sketch('outline', [PLATE]), extrude('plate', 'outline')];

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  it('keeps a timeline where everything is needed', async () => {
    const features = [
      ...plate,
      sketch('holes', [hole(0)]),
      extrude('cut', 'holes', { operation: 'cut', targetId: 'plate' }),
    ];
    expect(await cleanUp(features)).toEqual(features);
  });

  it('merges the extrusions that only have different sketches', async () => {
    const cut = { operation: 'cut', targetId: 'plate' } as const;
    const [, , first, second, merged] = await cleanUp([
      ...plate,
      sketch('left', [hole(-20)]),
      extrude('cut 1', 'left', cut),
      sketch('right', [hole(20), hole(10)]),
      extrude('cut 2', 'right', { ...cut, profiles: [1] }),
    ]);

    expect([first.id, second.id]).toEqual(['left', 'right']);
    expect(merged).toMatchObject({
      id: 'cut 1',
      otherProfiles: [{ profiles: [1], sketchId: 'right' }],
      sketchId: 'left',
    });
  });

  it('merges the areas of the same sketch', async () => {
    const features = await cleanUp([
      ...plate,
      sketch('pins', [hole(-20), hole(0), hole(20)], 10),
      ...[2, 0].map((index) =>
        extrude(`pin ${index}`, 'pins', {
          operation: 'join',
          profiles: [index],
          targetId: 'plate',
        }),
      ),
    ]);
    expect(getIds(features)).toEqual(['outline', 'plate', 'pins', 'pin 2']);
    expect(features[3]).toMatchObject({ profiles: [0, 2] });
  });

  it('merges the fillets of the same size, even when they meet', async () => {
    const isUpright = ({ center }: MeshEdge) => Math.abs(center[2] - 5) < 1e-6;
    const isTop = ({ center }: MeshEdge) => Math.abs(center[2] - 10) < 1e-6;
    const upright = fillet('upright', await findEdges(plate, isUpright));
    const top = fillet('top', await findEdges([...plate, upright], isTop));
    const features = await cleanUp([...plate, upright, top]);

    expect(getIds(features)).toEqual(['outline', 'plate', 'upright']);
    expect(features[2]).toMatchObject({
      edges: expect.objectContaining({ length: 8 }) as EdgeRef[],
    });
  });

  it('keeps the fillets of different sizes', async () => {
    const isUpright = ({ center }: MeshEdge) => Math.abs(center[2] - 5) < 1e-6;
    const [first, second] = await findEdges(plate, isUpright);
    const features = [...plate, fillet('small', [first], 2)];
    const [ref] = await findEdges(
      features,
      ({ center }) =>
        Math.hypot(...center.map((v, i) => v - second.center[i])) < 1e-6,
    );
    expect(
      getIds(await cleanUp([...features, fillet('large', [ref], 5)])),
    ).toEqual(['outline', 'plate', 'small', 'large']);
  });

  it('removes what changes nothing, and the sketches it used', async () => {
    const features = await cleanUp([
      ...plate,
      sketch('inside', [hole(0)]),
      extrude('already there', 'inside', {
        operation: 'join',
        targetId: 'plate',
      }),
      {
        ...extrude('suppressed', 'outline', { distance: 3 }),
        suppressed: true,
      },
      sketch('for later', [hole(5)]),
    ]);
    expect(getIds(features)).toEqual([
      'outline',
      'plate',
      'suppressed',
      'for later',
    ]);
  });

  it('removes what a later feature undoes', async () => {
    const move = (id: string, x: number): Feature => ({
      bodyId: 'plate',
      id,
      name: id,
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      type: 'move',
      x,
      y: 0,
      z: 0,
    });
    expect(
      getIds(await cleanUp([...plate, move('go', 10), move('back', -10)])),
    ).toEqual(['outline', 'plate']);
    expect(
      await cleanUp([...plate, move('go', 10), move('further', 5)]),
    ).toMatchObject([{}, {}, { id: 'go', x: 15 }]);
  });

  it('merges the moves of an imported file, whatever body they were picked on', async () => {
    const box = makeBaseBox(10, 10, 10);
    const file = exportSTEP([
      { shape: box },
      { shape: box.clone().translateX(20) },
    ]);
    const data = Buffer.from(await file.arrayBuffer()).toString('base64');
    const move = (id: string, bodyId: string, isWhole: boolean): Feature => ({
      bodyId,
      id,
      isWhole,
      name: id,
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      type: 'move',
      x: 10,
      y: 0,
      z: 0,
    });
    const base: Feature = {
      data: `data:;base64,${data}`,
      format: 'step',
      id: 'file',
      name: 'Boxes.step',
      type: 'import',
    };

    expect(
      await cleanUp([
        base,
        move('go', 'file', true),
        move('further', 'file/2', true),
      ]),
    ).toMatchObject([{}, { id: 'go', x: 20 }]);
    expect(
      await cleanUp([
        base,
        { ...move('go', 'file', false), isAll: true } as Feature,
        { ...move('further', 'file/2', false), isAll: true } as Feature,
      ]),
    ).toMatchObject([{}, { id: 'go', x: 20 }]);
    expect(
      await cleanUp([
        base,
        { ...move('go', 'file', false), isAll: true } as Feature,
        move('part', 'file', false),
      ]),
    ).toHaveLength(3);
    expect(
      await cleanUp([
        base,
        move('go', 'file', true),
        move('part', 'file', false),
      ]),
    ).toHaveLength(3);
  });

  it('keeps the features that fail', async () => {
    const features = [
      ...plate,
      extrude('failing', 'missing', { operation: 'join', targetId: 'plate' }),
    ];
    expect(getIds(await cleanUp(features))).toEqual(getIds(features));
  });
});
