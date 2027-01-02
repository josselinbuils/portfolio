import { BoxGeometry, type BufferGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { removeHiddenTriangles } from './removeHiddenTriangles';

describe('removeHiddenTriangles', () => {
  const countTriangles = ({ index }: BufferGeometry) => index!.count / 3;

  it('only leaves what the eyes see', () => {
    const wall = new BoxGeometry(4, 4, 0.1);
    const hiddenBox = new BoxGeometry(1, 1, 1).translate(0, 0, -2);
    const nearBox = new BoxGeometry(1, 1, 1).translate(0, 0, 2);
    const parts = [wall, hiddenBox, nearBox].map((geometry) => ({
      geometry: geometry.deleteAttribute('normal').deleteAttribute('uv'),
      material: 'body' as const,
    }));

    removeHiddenTriangles(parts, [new Vector3(0, 0, 10)]);

    expect(countTriangles(parts[0].geometry)).toBeGreaterThan(0);
    expect(countTriangles(parts[1].geometry)).toBe(0);
    expect(countTriangles(parts[2].geometry)).toBeGreaterThan(0);
  });

  it('leaves the whole ceiling', () => {
    const geometry = new BoxGeometry(1, 1, 1);

    removeHiddenTriangles(
      [{ geometry, material: 'headliner' }],
      [new Vector3(0, 0, 10)],
    );

    expect(countTriangles(geometry)).toBe(12);
  });

  it('does not count what is behind the eyes', () => {
    const seat = new BoxGeometry(1, 1, 1).translate(0, 0, 4);
    const dashboard = new BoxGeometry(1, 1, 1);
    const parts = [seat, dashboard].map((geometry) => ({
      geometry,
      material: 'body' as const,
    }));

    removeHiddenTriangles(parts, [new Vector3(0, 0, 2)]);

    expect(countTriangles(parts[1].geometry)).toBeGreaterThan(0);
  });
});
