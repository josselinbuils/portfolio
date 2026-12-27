import { type BodyLook } from '../../../types/Feature';

/** Entity of a file that a solid comes from. */
export type StepLabel = {
  /** Number the entity has in the file. */
  id: number;
  look?: BodyLook;
  name?: string;
  /** Place of the entity among all of them, starting from 1. */
  position: number;
};

type Entity = {
  /** Text between the parentheses. */
  content: string;
  id: number;
  position: number;
  type: string;
};

const ENTITY = /#(\d+)\s*=\s*([^';]*(?:'[^']*'[^';]*)*);/g;
const NAMED_COLORS: Record<string, string> = {
  black: '#000000',
  blue: '#0000ff',
  cyan: '#00ffff',
  green: '#00ff00',
  magenta: '#ff00ff',
  red: '#ff0000',
  white: '#ffffff',
  yellow: '#ffff00',
};
const SOLID = /^(BREP_WITH_VOIDS|FACETED_BREP|MANIFOLD_SOLID_BREP)$/;
const STRING = /'((?:[^']|'')*)'/g;
const STYLE =
  /^(COLOUR_RGB|DRAUGHTING_PRE_DEFINED_COLOUR|FILL_AREA_STYLE|PRESENTATION_STYLE|SURFACE_SIDE_STYLE|SURFACE_STYLE)/;
const USED = new RegExp(
  `${SOLID.source}|${STYLE.source}|^PRODUCT|SHAPE_REPRESENTATION|^SHAPE_DEFINITION|^STYLED_ITEM$`,
);

/** What a STEP file tells about its solids, as the kernel only reads their shapes. */
export function readStepLabels(text: string): StepLabel[] {
  const entities = readEntities(text);
  const all = [...entities.values()];
  const solids = all.filter(({ type }) => SOLID.test(type));
  const products = findProducts(entities);
  const styles = new Map(
    all
      .filter(({ type }) => type === 'STYLED_ITEM')
      .map((entity) => {
        const refs = getRefs(entity);
        // The last one is what is styled
        return [refs.at(-1), refs.slice(0, -1)];
      }),
  );
  const labels = solids.map((solid) => ({
    name: getStrings(solid).at(0),
    product: products.get(solid.id),
    solid,
  }));
  const names = Map.groupBy(labels, ({ name }) => name);
  const siblings = Map.groupBy(labels, ({ product }) => product?.id);

  return labels.map(({ name, product, solid: { id, position, ...solid } }) => {
    const productName =
      product && (getStrings(product).at(1) || getStrings(product).at(0));
    const isAlone = siblings.get(product?.id)?.length === 1;
    const isUnique = names.get(name)?.length === 1;
    let label = name;

    // The bodies of the components of an assembly are often all called the same
    if (productName && (!name || !isUnique)) {
      label = !name || isAlone ? productName : `${productName} ${name}`;
    }
    const [shell] = getRefs(solid);

    return {
      id,
      look: findLook(entities, styles.get(id) ?? styles.get(shell) ?? []),
      name: label || undefined,
      position,
    };
  });
}

/** Undoes what lets a file hold other characters than the ones of ASCII. */
function decodeString(text: string): string {
  return text
    .replaceAll("''", "'")
    .replace(/\\X2\\((?:[\dA-F]{4})+)\\X0\\/gi, (_, codes: string) =>
      codes.replace(/.{4}/g, (code) =>
        String.fromCharCode(Number.parseInt(code, 16)),
      ),
    )
    .replace(/\\X\\([\dA-F]{2})/gi, (_, code: string) =>
      String.fromCharCode(Number.parseInt(code, 16)),
    )
    .trim();
}

function findLook(
  entities: Map<number, Entity>,
  refs: number[],
): BodyLook | undefined {
  const look: BodyLook = {};
  const queue = [...refs];

  for (const ref of queue) {
    const entity = entities.get(ref);

    if (!entity || !STYLE.test(entity.type)) {
      continue;
    }
    const { content, type } = entity;

    if (type === 'COLOUR_RGB') {
      look.color ??= toHex(content.replace(STRING, '').match(/[\d.E+-]+/gi)!);
    } else if (type.endsWith('PRE_DEFINED_COLOUR')) {
      look.color ??= NAMED_COLORS[getStrings(entity).at(0) ?? ''];
    } else if (type === 'SURFACE_STYLE_TRANSPARENT' && Number(content) > 0.05) {
      look.material = 'glass';
    }
    queue.push(...getRefs(entity).filter((other) => !queue.includes(other)));
  }
  return look.color || look.material ? look : undefined;
}

/** Product by id of solid. */
function findProducts(entities: Map<number, Entity>): Map<number, Entity> {
  const all = [...entities.values()];
  /** By id of representation. */
  const products = new Map<number, Entity>();

  for (const entity of all) {
    if (entity.type === 'SHAPE_DEFINITION_REPRESENTATION') {
      const [definition, representation] = getRefs(entity);
      let product = entities.get(definition);

      while (product && product.type !== 'PRODUCT') {
        product = product.type.startsWith('PRODUCT')
          ? entities.get(getRefs(product)[0])
          : undefined;
      }
      if (product) {
        products.set(representation, product);
      }
    }
  }
  // A product can have its solids in a second representation
  for (const entity of all) {
    if (entity.type === 'SHAPE_REPRESENTATION_RELATIONSHIP') {
      const [from, to] = getRefs(entity);
      const product = products.get(from) ?? products.get(to);

      if (product) {
        products.set(from, product).set(to, product);
      }
    }
  }
  return new Map(
    all
      .filter(({ type }) => type.endsWith('SHAPE_REPRESENTATION'))
      .flatMap((entity) => {
        const product = products.get(entity.id);

        return product
          ? getRefs(entity).map((ref) => [ref, product] as const)
          : [];
      }),
  );
}

function getRefs({ content }: Pick<Entity, 'content'>): number[] {
  return [...content.replace(STRING, '').matchAll(/#(\d+)/g)].map(([, id]) =>
    Number(id),
  );
}

function getStrings({ content }: Pick<Entity, 'content'>): string[] {
  return [...content.matchAll(STRING)].map(([, string]) =>
    decodeString(string),
  );
}

/** Only the ones that are used, as a file has many others. */
function readEntities(text: string): Map<number, Entity> {
  const entities = new Map<number, Entity>();
  const data = text.slice(Math.max(text.search(/\bDATA\b/), 0));
  let position = 0;

  for (const [, id, definition] of data.matchAll(ENTITY)) {
    const [, type = '', content = ''] =
      /^(\w+)\s*\(([^]*)\)\s*$/.exec(definition) ?? [];
    position++;

    if (USED.test(type)) {
      entities.set(Number(id), { content, id: Number(id), position, type });
    }
  }
  return entities;
}

function toHex(components: string[]): string {
  return `#${components
    .slice(0, 3)
    .map((component) =>
      Math.round(Math.min(Math.max(Number(component), 0), 1) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}
