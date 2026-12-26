import { MATERIALS } from '../../../constants';
import { type ExportedBody } from '../exportBodies';
import { loadZip } from './loadZip';

/** The points can be there several times. */
export type ExportedMesh = { triangles: number[]; vertices: number[] };

/** The faces of a body share the points that are the same at this precision. */
const DIGITS = 5;
const NAMESPACE = 'http://schemas.openxmlformats.org/package/2006';
const XML = '<?xml version="1.0" encoding="UTF-8"?>\n';

/** One object per body, with its name, its color and its material. */
export async function write3MF(
  bodies: (ExportedBody & { mesh: ExportedMesh })[],
): Promise<Blob> {
  const { strToU8, zipSync } = await loadZip();
  const materials = bodies.map(({ color, material }) => {
    const { label, opacity } = MATERIALS[material];
    const alpha = Math.round(opacity * 255)
      .toString(16)
      .padStart(2, '0');

    return `<base name="${label}" displaycolor="${`${color}${alpha}`.toUpperCase()}"/>`;
  });
  const uniqueMaterials = [...new Set(materials)];

  // The first resource is the list of the materials
  const objects = bodies.map(
    ({ mesh, name }, index) =>
      `<object id="${index + 2}" type="model" name="${escapeText(name)}" pid="1" pindex="${uniqueMaterials.indexOf(materials[index])}">${writeMesh(mesh)}</object>\n`,
  );
  const items = bodies.map((_, index) => `<item objectid="${index + 2}"/>`);

  const file = zipSync({
    '3D/3dmodel.model': strToU8(
      `${XML}<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<metadata name="Application">CADEditor</metadata>
<resources>
<basematerials id="1">${uniqueMaterials.join('')}</basematerials>
${objects.join('')}</resources>
<build>${items.join('')}</build>
</model>
`,
    ),
    '[Content_Types].xml': strToU8(
      `${XML}<Types xmlns="${NAMESPACE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`,
    ),
    '_rels/.rels': strToU8(
      `${XML}<Relationships xmlns="${NAMESPACE}/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`,
    ),
  });

  return new Blob([file], { type: 'model/3mf' });
}

function escapeText(text: string): string {
  return (
    text
      // Not allowed in XML, even escaped
      // oxlint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001F]/g, ' ')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
  );
}

function writeMesh({ triangles, vertices }: ExportedMesh): string {
  const indices = new Map<string, number>();
  const newIndices: number[] = [];
  let result = '<mesh><vertices>';

  for (let start = 0; start < vertices.length; start += 3) {
    const [x, y, z] = vertices
      .slice(start, start + 3)
      // Without the sign of a zero
      .map((value) => Number(value.toFixed(DIGITS)) + 0);
    const vertex = `<vertex x="${x}" y="${y}" z="${z}"/>`;
    let index = indices.get(vertex);

    if (index === undefined) {
      index = indices.size;
      indices.set(vertex, index);
      result += vertex;
    }
    newIndices.push(index);
  }
  result += '</vertices><triangles>';

  for (let start = 0; start < triangles.length; start += 3) {
    const [a, b, c] = triangles
      .slice(start, start + 3)
      .map((index) => newIndices[index]);

    if (a !== b && b !== c && c !== a) {
      result += `<triangle v1="${a}" v2="${b}" v3="${c}"/>`;
    }
  }
  return `${result}</triangles></mesh>`;
}
