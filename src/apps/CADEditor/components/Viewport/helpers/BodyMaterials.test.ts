import { describe, expect, it, vi } from 'vitest';

import { BodyMaterials } from './BodyMaterials';

describe('BodyMaterials', () => {
  const blue = { color: '#0000ff', material: 'plastic' } as const;
  const red = { color: '#ff0000', material: 'plastic' } as const;

  it('shares a material between the bodies that look the same', () => {
    const materials = new BodyMaterials();

    expect(materials.get({ ...blue })).toBe(materials.get(blue));
    expect(materials.get(red)).not.toBe(materials.get(blue));
    expect(materials.get({ ...blue, material: 'steel' })).not.toBe(
      materials.get(blue),
    );
  });

  it('frees a material once it is replaced', () => {
    const materials = new BodyMaterials();
    const material = materials.get(blue);
    const dispose = vi.spyOn(material, 'dispose');

    materials.freeUnused();
    materials.get(red);
    expect(dispose).not.toHaveBeenCalled();

    materials.freeUnused();
    materials.get(red);
    expect(dispose).toHaveBeenCalledOnce();
    expect(materials.get(blue)).not.toBe(material);
  });

  it('cuts the new materials like the others', () => {
    const materials = new BodyMaterials();
    const material = materials.get(blue);
    materials.setClippingPlanes([]);

    expect(material.clippingPlanes).toEqual([]);
    expect(materials.get(red).clippingPlanes).toEqual([]);
  });

  it('only sees through the transparent materials', () => {
    const materials = new BodyMaterials();

    expect(materials.get(blue)).toMatchObject({
      depthWrite: true,
      opacity: 1,
      transparent: false,
    });
    expect(materials.get({ ...blue, material: 'glass' })).toMatchObject({
      depthWrite: false,
      transparent: true,
    });
  });
});
