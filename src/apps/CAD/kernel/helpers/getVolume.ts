import { getOC, type Shape3D } from 'replicad';

const PRECISION = 1e-3;

/** The one of replicad is wrong by a hundredth on the faces that make many turns, like a thread. */
export function getVolume({ wrapped }: Shape3D): number {
  const { BRepGProp, GProp_GProps } = getOC();
  const properties = new GProp_GProps();
  BRepGProp.VolumeProperties(wrapped, properties, PRECISION, false, false);
  const volume = Math.abs(properties.Mass());
  properties.delete();

  return volume;
}
