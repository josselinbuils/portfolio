import { strToU8, zipSync } from 'three/addons/libs/fflate.module.js';
import { describe, expect, it } from 'vitest';

import { read3MF } from './read3MF';
import { write3MF } from './write3MF';

describe('read3MF', () => {
  /** Corners at the origin, then at 1, 2 and 3 along each axis. */
  const MESH = `
    <mesh>
      <vertices>
        <vertex x="0" y="0" z="0"/><vertex x="1" y="0" z="0"/>
        <vertex x="0" y="2" z="0"/><vertex x="0" y="0" z="3"/>
      </vertices>
      <triangles>
        <triangle v1="0" v2="2" v3="1"/><triangle v1="0" v2="1" v3="3"/>
        <triangle v1="0" v2="3" v3="2"/><triangle v1="1" v2="2" v3="3"/>
      </triangles>
    </mesh>`;

  const createFile = (files: Record<string, string>) =>
    zipSync(
      Object.fromEntries(
        Object.entries(files).map(([name, text]) => [name, strToU8(text)]),
      ),
    ).slice().buffer;

  const read = async (
    resources: string,
    build: string,
    attributes = '',
    files: Record<string, string> = {},
  ) =>
    read3MF(
      createFile({
        '3D/3dmodel.model': `<?xml version="1.0"?><model ${attributes}><resources>${resources}</resources><build>${build}</build></model>`,
        ...files,
      }),
    );

  /** Size of what the triangles surround, negative when they are inside out. */
  const getVolume = (coordinates: Float32Array) => {
    let volume = 0;

    for (let start = 0; start < coordinates.length; start += 9) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = coordinates.subarray(
        start,
        start + 9,
      );
      volume +=
        (ax * (by * cz - bz * cy) -
          ay * (bx * cz - bz * cx) +
          az * (bx * cy - by * cx)) /
        6;
    }
    return volume;
  };

  const getBounds = (coordinates: Float32Array) =>
    [Math.min, Math.max].map((select) =>
      [0, 1, 2].map((axis) =>
        select(...coordinates.filter((_, index) => index % 3 === axis)),
      ),
    );

  it('converts the units', async () => {
    const item = '<item objectid="1"/>';
    const object = `<object id="1">${MESH}</object>`;
    const [[millimetres], [inches]] = await Promise.all([
      read(object, item),
      read(object, item, 'unit="inch"'),
    ]);

    expect(getBounds(millimetres.coordinates)[1]).toEqual([1, 2, 3]);
    expect(getBounds(inches.coordinates)[1]).toEqual([
      expect.closeTo(25.4, 4),
      expect.closeTo(50.8, 4),
      expect.closeTo(76.2, 4),
    ]);
  });

  it('places the components of the objects', async () => {
    const meshes = await read(
      `<object id="1" name="Part">${MESH}</object>
       <object id="2" name="Group"><components>
         <component objectid="1"/>
         <component objectid="1" transform="0 1 0 -1 0 0 0 0 1 10 0 0"/>
         <component objectid="3"/>
       </components></object>
       <object id="3">${MESH}</object>
       <object id="4" type="support">${MESH}</object>`,
      `<item objectid="2" transform="2 0 0 0 2 0 0 0 2 0 0 100"/>
       <item objectid="1"/>
       <item objectid="4"/>`,
    );

    expect(meshes.map(({ name }) => name)).toEqual([
      'Part',
      'Part',
      'Group',
      'Part',
    ]);
    expect(meshes.map(({ coordinates }) => getBounds(coordinates))).toEqual([
      [
        [0, 0, 100],
        [2, 4, 106],
      ],
      // Turned around Z, moved, then twice as large
      [
        [16, 0, 100],
        [20, 2, 106],
      ],
      [
        [0, 0, 100],
        [2, 4, 106],
      ],
      [
        [0, 0, 0],
        [1, 2, 3],
      ],
    ]);
  });

  it('keeps the outside of what a mirror turns', async () => {
    const meshes = await read(
      `<object id="1">${MESH}</object>`,
      '<item objectid="1"/><item objectid="1" transform="-1 0 0 0 1 0 0 0 1 0 0 0"/>',
    );

    expect(meshes.map(({ coordinates }) => getVolume(coordinates))).toEqual([
      expect.closeTo(1, 5),
      expect.closeTo(1, 5),
    ]);
  });

  it('reads the colors of the objects', async () => {
    const paintedTriangle = '<triangle pid="2" p1="0" v1';
    const partlyPaintedMesh = MESH.replace('<triangle v1', paintedTriangle);
    const meshes = await read(
      `<basematerials id="1">
         <base name="PLA" displaycolor="#FF8000"/>
         <base name="Steel" displaycolor="#112233FF"/>
         <base name="Clear" displaycolor="#AABBCC40"/>
       </basematerials>
       <m:colorgroup id="2"><m:color color="#00ff00"/></m:colorgroup>
       <object id="10" pid="1" pindex="0">${MESH}</object>
       <object id="11" pid="1" pindex="1">${MESH}</object>
       <object id="12" pid="1" pindex="2">${MESH}</object>
       <object id="13">${MESH.replaceAll('<triangle v1', paintedTriangle)}</object>
       <object id="14" pid="1" pindex="0">${partlyPaintedMesh}</object>
       <object id="15">${partlyPaintedMesh}</object>`,
      [10, 11, 12, 13, 14, 15].map((id) => `<item objectid="${id}"/>`).join(''),
      'xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02"',
    );

    expect(meshes.map(({ look }) => look)).toEqual([
      { color: '#ff8000' },
      { color: '#112233', material: 'steel' },
      { color: '#aabbcc', material: 'glass' },
      { color: '#00ff00' },
      // The triangles do not all have the same color
      { color: '#ff8000' },
      undefined,
    ]);
  });

  it('follows the objects that are in other files of the archive', async () => {
    const [mesh] = await read('', '', '', {
      '3D/main.model': `<model unit="millimeter"><!-- <item objectid="9"/> --><resources><object id="8"><components><component p:path="/3D/Objects/part.model" objectid="1"/></components></object></resources><build><item objectid="8"/></build></model>`,
      '3D/Objects/part.model': `<model><resources><object id="1" name="A &amp; &#xE9;">${MESH}</object></resources></model>`,
      '_rels/.rels':
        '<Relationships><Relationship Target="/3D/main.model" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
    });

    expect(mesh.name).toBe('A & é');
    expect(getBounds(mesh.coordinates)[1]).toEqual([1, 2, 3]);
  });

  it.each([
    ['is not an archive', new TextEncoder().encode('solid').buffer],
    ['has no object', createFile({ '3D/3dmodel.model': '<model/>' })],
    [
      'has an object made of itself',
      createFile({
        '3D/3dmodel.model':
          '<model><object id="1"><components><component objectid="1"/></components></object><item objectid="1"/></model>',
      }),
    ],
    [
      'misses a point',
      createFile({
        '3D/3dmodel.model': `<model><object id="1">${MESH.replace('v2="2"', 'v2="7"')}</object><item objectid="1"/></model>`,
      }),
    ],
  ])('refuses a file that %s', async (_, file) => {
    await expect(read3MF(file)).rejects.toThrow(
      'This 3MF file could not be read.',
    );
  });

  it('reads the file that is written', async () => {
    const file = await write3MF([
      {
        color: '#112233',
        material: 'plastic',
        mesh: {
          points: [
            [0, 0, 0],
            [1, 0, 0],
            [0, 1, 0],
            [0, 0, 1],
          ],
          triangles: [
            [0, 1, 2],
            [0, 2, 3],
          ],
        },
        name: 'Body',
      },
    ]);
    const [{ coordinates }] = await read3MF(await file.arrayBuffer());

    expect([...coordinates]).toEqual([
      0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1,
    ]);
  });
});
