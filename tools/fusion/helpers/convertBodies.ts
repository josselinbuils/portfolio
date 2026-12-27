import { type FeatureOf, type Point3 } from '@/apps/CADEditor/types/Feature';
import { add, dot, subtract } from '@/apps/CADEditor/utils/plane';

import { type FusionStepOf } from '../types/FusionTimeline';
import { type Conversion } from './Conversion';
import { getPosition } from './convertExtent';
import { tidy, toDegrees, toPoint } from './geometry';
import { locatePlane } from './locatePlane';

/** A row of two bodies without any space between them. */
export async function convertCopy(
  conversion: Conversion,
  { bodies, inputs: { sourceBody } }: FusionStepOf<'CopyPasteBody'>,
): Promise<void> {
  for (const [index, { name }] of sourceBody.entries()) {
    conversion.bodyIds.set(
      bodies?.at(index)?.name ?? name,
      await copyBody(conversion, conversion.getBody(name).id),
    );
  }
}

export async function convertMirror(
  conversion: Conversion,
  step: FusionStepOf<'MirrorFeature'>,
): Promise<void> {
  const { inputEntities, isCombine, mirrorPlane } = step.inputs;
  const isFace = mirrorPlane.type === 'BRepFace';
  const normal = isFace ? mirrorPlane.normal : mirrorPlane.geometry.normal;

  if (inputEntities.some(({ type }) => type !== 'BRepBody') || !normal) {
    throw new Error('only the bodies are mirrored, by a plane');
  }
  const { offset, plane } = locatePlane(
    conversion,
    normal,
    getPosition(mirrorPlane),
    isFace ? mirrorPlane : undefined,
  );
  if (offset !== 0) {
    throw new Error('the plane of the mirror was not found on a body');
  }
  for (const [index, { name }] of inputEntities.entries()) {
    const id = await conversion.add({
      bodyId: conversion.getBody(name).id,
      operation: isCombine ? 'join' : 'new',
      plane,
      type: 'mirror',
    });

    if (!isCombine) {
      conversion.bodyIds.set(step.bodies?.at(index)?.name ?? id, id);
    }
  }
}

export async function convertMove(
  conversion: Conversion,
  { inputs: { inputEntities, transform } }: FusionStepOf<'MoveFeature'>,
): Promise<void> {
  for (const { name, type } of inputEntities) {
    if (type !== 'BRepBody') {
      throw new Error('only the bodies are moved');
    }
    const { id, shape } = conversion.getBody(name);

    await conversion.add({
      ...convertTransform(transform, shape.boundingBox.center),
      bodyId: id,
      type: 'move',
    });
  }
}

export function copyBody(conversion: Conversion, id: string): Promise<string> {
  return conversion.add({
    angle: 360,
    axis: 'X',
    count: 2,
    layout: 'row',
    operation: 'new',
    source: { id, kind: 'body' },
    spacing: 0,
    type: 'pattern',
  });
}

/** Fusion turns around the origin, CADEditor around the center of the body: X first, then Y and Z. */
function convertTransform(
  transform: number[],
  center: Point3,
): Omit<FeatureOf<'move'>, 'bodyId' | 'id' | 'name' | 'type'> {
  const rows = [0, 4, 8].map(
    (start) => transform.slice(start, start + 3) as Point3,
  );
  const translation = toPoint([transform[3], transform[7], transform[11]]);
  const [x, y, z] = add(
    subtract(rows.map((row) => dot(row, center)) as Point3, center),
    translation,
  ).map(tidy);
  const [[cosine, ,], [sine, m11, m12], [m20, m21, m22]] = rows;
  // X and Z then turn around the same axis
  const isQuarterTurn = Math.abs(m20) > 1 - 1e-9;

  return {
    rotationX: toDegrees(
      isQuarterTurn ? Math.atan2(-m12, m11) : Math.atan2(m21, m22),
    ),
    rotationY: toDegrees(-Math.asin(Math.min(1, Math.max(-1, m20)))),
    rotationZ: isQuarterTurn ? 0 : toDegrees(Math.atan2(sine, cosine)),
    x,
    y,
    z,
  };
}
