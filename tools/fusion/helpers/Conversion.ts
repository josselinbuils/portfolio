import { measureVolume, type Shape3D } from 'replicad';

import { FEATURE_LABELS } from '@/apps/CADEditor/constants';
import {
  applyFeature,
  INITIAL_STATE,
  type KernelState,
} from '@/apps/CADEditor/kernel/helpers/applyFeature';
import { type Feature, type SolidResult } from '@/apps/CADEditor/types/Feature';

import { type FusionStep } from '../types/FusionTimeline';
import { type ConvertedSketch } from './convertSketch';
import { describeError } from './describeError';

type NewFeature = WithoutName<Feature>;

type WithoutName<Type> = Type extends unknown
  ? Omit<Type, 'id' | 'name'>
  : never;

/** Relative, as the volumes of the kernel are not always precise. */
const VOLUME_LOSS_MAX = 0.05;

/** What has been converted so far, the kernel having already applied the features. */
export class Conversion {
  /** By the name of the body in Fusion. */
  bodyIds = new Map<string, string>();
  /** Converted with a previous one. */
  readonly doneSteps = new Set<FusionStep>();
  features: Feature[] = [];
  readonly notes: string[] = [];
  /** By the index of their step. */
  readonly sketches = new Map<number, ConvertedSketch>();
  state: KernelState = INITIAL_STATE;
  readonly timeline: FusionStep[];

  constructor(timeline: FusionStep[]) {
    this.timeline = timeline;
  }

  /** Throws when the kernel refuses the feature, which is then left out. */
  async add(newFeature: NewFeature): Promise<string> {
    const { type } = newFeature;
    const number =
      this.features.filter((feature) => feature.type === type).length + 1;
    const id = `${type}-${number}`;
    const feature: Feature = {
      ...newFeature,
      id,
      name: `${FEATURE_LABELS[type]} ${number}`,
    };
    const state = await applyFeature(this.state, feature);

    if (feature.type === 'extrude' || feature.type === 'revolve') {
      checkResult(feature, this.state, state);
    }
    this.state = state;
    this.features.push(feature);

    return id;
  }

  addNote({ index, name }: FusionStep, note: string): void {
    this.notes.push(`${index} ${name}: ${note}`);
  }

  getBody(name: string): { id: string; shape: Shape3D } {
    const id = this.bodyIds.get(name);
    const shape = id === undefined ? undefined : this.state.bodies.get(id);

    if (id === undefined || !shape) {
      throw new Error(`there is no body "${name}"`);
    }
    return { id, shape };
  }

  /** Goes back to where it was when something fails in the middle. */
  async tryAll(convert: () => Promise<void>): Promise<void> {
    const { bodyIds, features, state } = this;
    this.bodyIds = new Map(bodyIds);
    this.features = [...features];

    try {
      await convert();
    } catch (error) {
      this.bodyIds = bodyIds;
      this.features = features;
      this.state = state;
      throw error;
    }
  }

  /** The parts of a step that fail are left out, unless all of them do. */
  async tryEach(
    step: FusionStep,
    parts: (() => Promise<void>)[],
  ): Promise<void> {
    const errors: unknown[] = [];

    for (const part of parts) {
      try {
        await this.tryAll(part);
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length === parts.length) {
      throw errors[0];
    }
    errors.forEach((error) =>
      this.addNote(step, `made in part, ${describeError(error)}`),
    );
  }
}

/** The kernel can lose most of a body without any error. */
function checkResult(
  { operation, targetId }: SolidResult,
  before: KernelState,
  after: KernelState,
): void {
  const [volume, newVolume] = [before, after].map(({ bodies }) => {
    const body = bodies.get(targetId);
    return body ? Math.abs(measureVolume(body)) : 0;
  });

  if (operation === 'join' && newVolume < volume * (1 - VOLUME_LOSS_MAX)) {
    throw new Error('the kernel loses a part of the body');
  }
}
