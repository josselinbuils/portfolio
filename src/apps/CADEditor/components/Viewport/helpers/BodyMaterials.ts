import {
  DoubleSide,
  type Plane as MathPlane,
  type MeshBasicMaterial,
  MeshStandardMaterial,
} from 'three';

import { MATERIALS } from '../../../constants';
import { type BodyLook } from '../../../types/Feature';
import { createCapMaterial } from './createSection';

type LookMaterials = {
  body: MeshStandardMaterial;
  /** Where the body is cut, for each direction of the hatching. */
  caps: Map<boolean, MeshBasicMaterial>;
  isUsed: boolean;
};

/** Shares the materials between the bodies that look the same. */
export class BodyMaterials {
  private clippingPlanes: MathPlane[] | null = null;
  private readonly materials = new Map<string, LookMaterials>();

  /**
   * Frees the materials that no body has used since the last call. The ones that
   * are being replaced stay until the next one, to keep their shader.
   */
  freeUnused(): void {
    for (const [key, materials] of this.materials) {
      if (!materials.isUsed) {
        materials.body.dispose();
        materials.caps.forEach((cap) => {
          cap.map?.dispose();
          cap.dispose();
        });
        this.materials.delete(key);
      }
      materials.isUsed = false;
    }
  }

  get(look: Required<BodyLook>): MeshStandardMaterial {
    return this.getMaterials(look).body;
  }

  getCap(look: Required<BodyLook>, isReversed: boolean): MeshBasicMaterial {
    const { caps } = this.getMaterials(look);
    const cap =
      caps.get(isReversed) ?? createCapMaterial(look.color, isReversed);
    caps.set(isReversed, cap);

    return cap;
  }

  setClippingPlanes(clippingPlanes: MathPlane[] | null): void {
    this.clippingPlanes = clippingPlanes;
    this.materials.forEach(({ body }) => {
      body.clippingPlanes = clippingPlanes;
    });
  }

  private getMaterials(look: Required<BodyLook>): LookMaterials {
    const key = `${look.color} ${look.material}`;
    const materials = this.materials.get(key) ?? {
      body: createBodyMaterial(look),
      caps: new Map(),
      isUsed: true,
    };
    materials.body.clippingPlanes = this.clippingPlanes;
    materials.isUsed = true;
    this.materials.set(key, materials);

    return materials;
  }
}

function createBodyMaterial({
  color,
  material,
}: Required<BodyLook>): MeshStandardMaterial {
  const { metalness, opacity, roughness } = MATERIALS[material];
  const isTransparent = opacity < 1;

  return new MeshStandardMaterial({
    color,
    // What is behind stays visible, even another transparent body
    depthWrite: !isTransparent,
    metalness,
    opacity,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    roughness,
    side: DoubleSide,
    transparent: isTransparent,
  });
}
