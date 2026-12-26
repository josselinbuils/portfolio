import { describe, expect, it } from 'vitest';

import { readStepLabels } from './readStepLabels';

describe('readStepLabels', () => {
  const read = (...lines: string[]) =>
    readStepLabels(
      [
        "ISO-10303-21;\nHEADER;\nFILE_NAME('#1=PRODUCT();');\nENDSEC;\nDATA;",
        ...lines,
        'ENDSEC;\nEND-ISO-10303-21;',
      ].join('\n'),
    ).map(({ look, name }) => ({ look, name }));

  /** Product with its solids, as CAD programs write them. */
  const writeProduct = (id: number, name: string, solids: string[]) => {
    const solidIds = solids.map((_, index) => `#${id + 10 + index}`);

    return [
      `#${id}=PRODUCT('${id}','${name}','',(#1));`,
      `#${id + 1}=PRODUCT_DEFINITION_FORMATION_WITH_SPECIFIED_SOURCE('','',#${id},.NOT_KNOWN.);`,
      `#${id + 2}=PRODUCT_DEFINITION('','',#${id + 1},#2);`,
      `#${id + 3}=PRODUCT_DEFINITION_SHAPE('','',#${id + 2});`,
      `#${id + 4}=SHAPE_DEFINITION_REPRESENTATION(#${id + 3},#${id + 5});`,
      `#${id + 5}=SHAPE_REPRESENTATION('',(#3),#4);`,
      `#${id + 6}=SHAPE_REPRESENTATION_RELATIONSHIP('','',#${id + 5},#${id + 7});`,
      `#${id + 7}=ADVANCED_BREP_SHAPE_REPRESENTATION('',(${solidIds.join()}),#4);`,
      ...solids.map(
        (solid, index) =>
          `${solidIds[index]}=MANIFOLD_SOLID_BREP('${solid}',#5);`,
      ),
    ];
  };

  const writeStyle = (id: number, color: string, ...others: string[]) => [
    `#${id}=PRESENTATION_STYLE_ASSIGNMENT((#${id + 1}));`,
    `#${id + 1}=SURFACE_STYLE_USAGE(.BOTH.,#${id + 2});`,
    `#${id + 2}=SURFACE_SIDE_STYLE('',(#${id + 3}${others.map((_, index) => `,#${id + 7 + index}`).join('')}));`,
    `#${id + 3}=SURFACE_STYLE_FILL_AREA(#${id + 4});`,
    `#${id + 4}=FILL_AREA_STYLE('',(#${id + 5}));`,
    `#${id + 5}=FILL_AREA_STYLE_COLOUR('',#${id + 6});`,
    `#${id + 6}=${color};`,
    ...others.map((other, index) => `#${id + 7 + index}=${other};`),
  ];

  it('gives the number and the place of the solids', () => {
    expect(
      readStepLabels(
        "DATA;\n#7=CARTESIAN_POINT('a;b',(1.,2.,3.));\n#3 = BREP_WITH_VOIDS ('A',\n #1,(#2));",
      ),
    ).toEqual([{ id: 3, look: undefined, name: 'A', position: 2 }]);
  });

  it('reads the names of the solids', () => {
    expect(
      read(
        "#1=MANIFOLD_SOLID_BREP('L''\\X2\\00E90074\\X0\\ \\X\\E9',#2);",
        "#3=MANIFOLD_SOLID_BREP('',#4);",
      ).map(({ name }) => name),
    ).toEqual(["L'ét é", undefined]);
  });

  it('completes the names with the ones of the products', () => {
    const names = read(
      ...writeProduct(100, 'Casing', ['Body1']),
      ...writeProduct(200, 'Screws', ['Body1', 'Body2']),
      ...writeProduct(300, 'Shaft', ['']),
    ).map(({ name }) => name);

    expect(names).toEqual(['Casing', 'Screws Body1', 'Body2', 'Shaft']);
  });

  it('reads the colors, whatever the order', () => {
    expect(
      read(
        '#1=STYLED_ITEM($,(#100),#12);',
        "#2=STYLED_ITEM('',(#200),#11);",
        "#3=STYLED_ITEM('',(#300),#23);",
        "#11=MANIFOLD_SOLID_BREP('A',#21);",
        "#12=MANIFOLD_SOLID_BREP('B',#22);",
        "#13=MANIFOLD_SOLID_BREP('C',#23);",
        "#14=MANIFOLD_SOLID_BREP('D',#24);",
        ...writeStyle(100, "COLOUR_RGB('Steel 5',0.627450980392157,0.,1.E+00)"),
        ...writeStyle(200, "DRAUGHTING_PRE_DEFINED_COLOUR('red')"),
        ...writeStyle(300, "COLOUR_RGB('',0.2,0.4,0.6)"),
      ),
    ).toEqual([
      { look: { color: '#ff0000' }, name: 'A' },
      { look: { color: '#a000ff' }, name: 'B' },
      // Given to the shell of the solid
      { look: { color: '#336699' }, name: 'C' },
      { look: undefined, name: 'D' },
    ]);
  });

  it('makes the transparent solids of glass', () => {
    const color = "COLOUR_RGB('',1.,1.,1.)";
    const looks = ['0.', '0.6'].map((transparency) =>
      read(
        "#1=STYLED_ITEM('',(#100),#2);",
        "#2=MANIFOLD_SOLID_BREP('A',#3);",
        ...writeStyle(
          100,
          color,
          'SURFACE_STYLE_RENDERING_WITH_PROPERTIES(.NORMAL_SHADING.,#106,(#108))',
          `SURFACE_STYLE_TRANSPARENT(${transparency})`,
        ),
      ).at(0),
    );

    expect(looks).toEqual([
      { look: { color: '#ffffff' }, name: 'A' },
      { look: { color: '#ffffff', material: 'glass' }, name: 'A' },
    ]);
  });
});
