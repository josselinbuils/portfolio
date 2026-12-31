import { setOC } from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import { type Feature, type FeatureOf } from '../../types/Feature';
import { createEdgeRefs } from '../../utils/topologyRefs';
import { applyFeature, INITIAL_STATE } from './applyFeature';
import { findRounding } from './findRounding';
import { meshShape } from './meshShape';
import { rebuildTimeline } from './rebuildTimeline';

describe('findRounding', () => {
  const box: FeatureOf<'box'> = {
    depth: 30,
    height: 10,
    id: 'box',
    name: 'Box',
    operation: 'new',
    targetId: '',
    type: 'box',
    width: 40,
    x: 0,
    y: 0,
    z: 0,
  };

  const rebuild = async (features: Feature[]) =>
    rebuildTimeline(features, [], INITIAL_STATE, applyFeature, String);

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  it('finds the fillet of a face after other operations', async () => {
    const [{ state }] = await rebuild([box]);
    const mesh = { ...meshShape(state.bodies.get('box')!), id: 'box' };
    const index = mesh.edges.findIndex(
      ({ center: [x, y] }) => x === 20 && y === 15,
    );
    const fillet: Feature = {
      edges: createEdgeRefs([{ bodyId: 'box', index, kind: 'edge' }], [mesh]),
      id: 'fillet',
      name: 'Fillet',
      size: 3,
      type: 'fillet',
    };
    const move: Feature = {
      bodyId: 'box',
      id: 'move',
      name: 'Move',
      rotationX: 0,
      rotationY: 0,
      rotationZ: 30,
      type: 'move',
      x: 5,
      y: 0,
      z: 0,
    };
    const hole: Feature = {
      diameter: 4,
      height: 50,
      id: 'hole',
      name: 'Hole',
      operation: 'cut',
      targetId: 'box',
      type: 'cylinder',
      x: 5,
      y: 0,
      z: -10,
    };
    const scale: Feature = {
      bodyId: 'box',
      factor: 1.5,
      id: 'scale',
      name: 'Scale',
      type: 'scale',
    };
    const moveAll: Feature = {
      ...move,
      bodyId: 'other',
      id: 'moveAll',
      isAll: true,
    };
    const steps = await rebuild([box, fillet, move, moveAll, scale, hole]);
    const { faces } = meshShape(steps[5].state.bodies.get('box')!);
    const roundings = faces.map(({ hashCode, normal }) => ({
      id: findRounding(steps, 'box', hashCode),
      isFlat: normal !== undefined,
    }));

    expect(steps.map(({ error }) => error)).toEqual(Array(6).fill(undefined));
    // The box, its hole and its fillet
    expect(roundings).toHaveLength(8);
    expect(roundings.filter(({ id }) => id !== undefined)).toEqual([
      { id: 'fillet', isFlat: false },
    ]);
  });
});
