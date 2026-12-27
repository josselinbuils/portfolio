import { Matrix4, Vector3 } from 'three';

import { MATERIALS } from '../../../constants';
import { type BodyLook, type MaterialId } from '../../../types/Feature';
import { FeatureError } from '../FeatureError';
import { loadZip } from './loadZip';
import { type Attributes, readXML } from './readXML';

/** Three points per triangle, as in an STL file. */
export type NamedMesh = {
  coordinates: Float32Array;
  look?: BodyLook;
  name?: string;
};

type Component = {
  objectId: string;
  /** Other file of the archive that has the object. */
  path?: string;
  transform: Matrix4;
};

/** Id of the list, then position in it. */
type LookRef = `${string} ${string}`;

type Model = {
  items: Component[];
  looks: Map<LookRef, BodyLook | undefined>;
  objects: Map<string, ModelObject>;
  scale: number;
};

type ModelObject = {
  components: Component[];
  lookRef?: LookRef;
  name?: string;
  /** Of the triangles, undefined for the ones that look like the object. */
  triangleLookRefs: Set<LookRef | undefined>;
  /** Three indices of points per triangle. */
  triangles: number[];
  vertices: Vector3[];
};

const MODEL_RELATIONSHIP = /\/3dmodel$/;
/** Only there to help the printing. */
const SKIPPED_TYPES = ['other', 'solidsupport', 'support'];
const UNITS: Record<string, number> = {
  centimeter: 10,
  foot: 304.8,
  inch: 25.4,
  meter: 1000,
  micron: 0.001,
  millimeter: 1,
};

/** Objects of a 3MF file, where they are printed and in millimetres. */
export async function read3MF(data: ArrayBuffer): Promise<NamedMesh[]> {
  const files = await unzip(data);
  const models = new Map<string, Model>();

  function getModel(path: string): Model {
    const name = path.replace(/^\//, '');
    const model = models.get(name) ?? readModel(files.get(name) ?? '');
    models.set(name, model);
    return model;
  }

  function getMeshes(
    { objectId, path, transform }: Component,
    parentPath: string,
    parent: Pick<NamedMesh, 'look' | 'name'> = {},
    ancestors: ModelObject[] = [],
  ): NamedMesh[] {
    const objectPath = path ?? parentPath;
    const { looks, objects } = getModel(objectPath);
    const object = objects.get(objectId);

    if (!object || ancestors.includes(object)) {
      return [];
    }
    const { components, triangleLookRefs, triangles, vertices } = object;
    // A body only has one color
    const [triangleLookRef] =
      triangleLookRefs.size === 1 ? triangleLookRefs : [];
    const lookRef = triangleLookRef ?? object.lookRef;
    const label = {
      look: (lookRef && looks.get(lookRef)) ?? parent.look,
      name: object.name ?? parent.name,
    };

    return [
      ...(triangles.length > 0
        ? [
            {
              ...label,
              coordinates: getCoordinates(triangles, vertices, transform),
            },
          ]
        : []),
      ...components.flatMap((component) =>
        getMeshes(
          {
            ...component,
            transform: transform.clone().multiply(component.transform),
          },
          objectPath,
          label,
          [...ancestors, object],
        ),
      ),
    ];
  }

  const mainPath = findMainPath(files.get('_rels/.rels') ?? '');
  const { items, scale } = getModel(mainPath);
  const toMillimetres = new Matrix4().makeScale(scale, scale, scale);

  const meshes = items.flatMap((item) =>
    getMeshes(
      { ...item, transform: toMillimetres.clone().multiply(item.transform) },
      mainPath,
    ),
  );
  if (
    meshes.length === 0 ||
    !meshes.every(({ coordinates }) => coordinates.every(Number.isFinite))
  ) {
    throw new FeatureError('This 3MF file could not be read.');
  }
  return meshes;
}

function findMainPath(relationships: string): string {
  let path = '3D/3dmodel.model';

  readXML(relationships, (name, { Target, Type = '' }) => {
    if (name === 'Relationship' && MODEL_RELATIONSHIP.test(Type) && Target) {
      path = Target;
    }
  });
  return path;
}

function getCoordinates(
  triangles: number[],
  vertices: Vector3[],
  transform: Matrix4,
): Float32Array {
  const points = vertices.map((vertex) =>
    vertex.clone().applyMatrix4(transform),
  );
  const isMirrored = transform.determinant() < 0;
  const coordinates = new Float32Array(triangles.length * 3);

  triangles.forEach((index, corner) => {
    // A mirror turns the triangles inside out
    const position = isMirrored ? corner + 2 - 2 * (corner % 3) : corner;
    const point = index in points ? points[index].toArray() : [NaN, NaN, NaN];
    coordinates.set(point, position * 3);
  });
  return coordinates;
}

function readComponent({
  objectid = '',
  path,
  transform = '',
}: Attributes): Component {
  const values = transform.split(/\s+/).filter(Boolean).map(Number);
  const matrix = new Matrix4();

  // One axis after the other, then the position
  if (values.length === 12) {
    const [xx, xy, xz, yx, yy, yz, zx, zy, zz, x, y, z] = values;
    matrix.set(xx, yx, zx, x, xy, yy, zy, y, xz, yz, zz, z, 0, 0, 0, 1);
  }
  return { objectId: objectid, path, transform: matrix };
}

/** The colors have the opacity after the color, like #RRGGBBAA. */
function readLook(displayColor = '', materialName = ''): BodyLook | undefined {
  const [, color, alpha = 'FF'] =
    /^(#[\dA-F]{6})([\dA-F]{2})?$/i.exec(displayColor.trim()) ?? [];

  if (color) {
    const [material] =
      Object.entries(MATERIALS).find(
        ([, { label }]) => label === materialName,
      ) ?? (Number.parseInt(alpha, 16) < 240 ? ['glass'] : []);

    return {
      color: color.toLowerCase(),
      ...(material &&
        material !== 'plastic' && { material: material as MaterialId }),
    };
  }
}

function readModel(xml: string): Model {
  const model: Model = {
    items: [],
    looks: new Map(),
    objects: new Map(),
    scale: 1,
  };
  let lookCount = 0;
  let object: ModelObject | undefined;
  let objectPid: string | undefined;
  let resourceId = '';

  function addLook(look: BodyLook | undefined): void {
    model.looks.set(`${resourceId} ${lookCount}`, look);
    lookCount++;
  }

  readXML(xml, (name, attributes) => {
    const { id = '', pid, pindex, type = 'model' } = attributes;

    switch (name) {
      case 'base':
        addLook(readLook(attributes.displaycolor, attributes.name));
        break;
      case 'basematerials':
      case 'colorgroup':
        lookCount = 0;
        resourceId = id;
        break;
      case 'color':
        addLook(readLook(attributes.color));
        break;
      case 'component':
        object?.components.push(readComponent(attributes));
        break;
      case 'item':
        model.items.push(readComponent(attributes));
        break;
      case 'model':
        model.scale = UNITS[attributes.unit ?? 'millimeter'] ?? 1;
        break;
      case 'object':
        objectPid = pid;
        object = {
          components: [],
          lookRef: pid === undefined ? undefined : `${pid} ${pindex ?? 0}`,
          name: attributes.name?.trim() || undefined,
          triangleLookRefs: new Set(),
          triangles: [],
          vertices: [],
        };
        if (!SKIPPED_TYPES.includes(type)) {
          model.objects.set(id, object);
        }
        break;
      case 'triangle':
        if (object) {
          const { p1, v1, v2, v3 } = attributes;
          const listId = pid ?? objectPid;

          object.triangles.push(Number(v1), Number(v2), Number(v3));
          object.triangleLookRefs.add(
            p1 === undefined || listId === undefined
              ? undefined
              : `${listId} ${p1}`,
          );
        }
        break;
      case 'vertex':
        object?.vertices.push(
          new Vector3(
            Number(attributes.x),
            Number(attributes.y),
            Number(attributes.z),
          ),
        );
        break;
    }
  });
  return model;
}

/** Text of the files of the archive that describe the objects. */
async function unzip(data: ArrayBuffer): Promise<Map<string, string>> {
  const { strFromU8, unzipSync } = await loadZip();

  try {
    return new Map(
      Object.entries(
        unzipSync(new Uint8Array(data), {
          filter: ({ name }) => /\.(model|rels)$/i.test(name),
        }),
      ).map(([name, content]) => [name, strFromU8(content)]),
    );
  } catch {
    throw new FeatureError('This 3MF file could not be read.');
  }
}
