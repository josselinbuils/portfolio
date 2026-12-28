import {
  type Sheet,
  type SheetObject,
  type StructureChange,
} from '../../types/Workbook';
import { getObjectSpan } from './changes';
import { setChild, WORKSHEET_ELEMENTS } from './elements';
import { type PartsEditor } from './PartsEditor';
import { getAnchors, getChartId } from './readObjects';
import { RELATION_TYPES } from './relations';
import { toDrawingOffset } from './units';
import {
  editXml,
  findAll,
  getXml,
  parseOpenRoot,
  parseXml,
  serialize,
  XML_DECLARATION,
  type XmlEdit,
  type XmlNode,
} from './xml';

type ObjectsWriting = {
  /** Receives the new contents of the charts, by path. */
  charts: Map<string, string>;
  editor: PartsEditor;
  origin: Sheet | undefined;
  path: string;
  sheet: Sheet;
};

const CHART_XMLNS = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
const DRAWING_XMLNS = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const SHEET_DRAWING_XMLNS =
  'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing';

const CHART_TYPE =
  'application/vnd.openxmlformats-officedocument.drawingml.chart+xml';
const DRAWING_TYPE =
  'application/vnd.openxmlformats-officedocument.drawing+xml';
/** Elements of the anchors that say where they are. */
const PLACE_ELEMENTS = ['ext', 'from', 'pos', 'to'];

/** Moves, removes and adds the charts and the pictures of a sheet. Gives the source of the sheet. */
export async function writeObjects(
  source: string,
  { charts, editor, origin, path, sheet }: ObjectsWriting,
): Promise<string> {
  const oldObjects = origin?.objects ?? [];
  const newObjects = sheet.objects.filter(
    ({ chart, id }) => chart && oldObjects.every((object) => object.id !== id),
  );

  if (
    sheet.objects === oldObjects ||
    sheet.objects.length + oldObjects.length === 0
  ) {
    return source;
  }
  const isStrict = source.includes('http://purl.oclc.org/ooxml/');
  const toVariant = (xml: string): string =>
    isStrict
      ? xml.replaceAll(
          /http:\/\/schemas\.openxmlformats\.org\/(drawingml|officeDocument)\/2006\//g,
          'http://purl.oclc.org/ooxml/$1/',
        )
      : xml;
  let newSource = source;
  let drawingPath = (await editor.getRelations(path)).find(
    ({ type }) => type === 'drawing',
  )?.target;

  if (!drawingPath) {
    drawingPath = editor.getFreePath('xl/drawings/drawing1.xml');
    await editor.addPart(
      drawingPath,
      DRAWING_TYPE,
      `${XML_DECLARATION}<xdr:wsDr xmlns:xdr="${toVariant(SHEET_DRAWING_XMLNS)}"/>`,
    );
    const id = await editor.addRelation(path, 'drawing', drawingPath);
    const root = parseXml(source, 'sheetData');

    newSource = editXml(source, [
      setChild(
        root,
        WORKSHEET_ELEMENTS,
        'drawing',
        toVariant(
          `<${root.prefix}drawing xmlns:r="${RELATION_TYPES}" r:id="${id}"/>`,
        ),
      ),
    ]);
  }
  const drawing = await editor.read(drawingPath);
  const root = parseOpenRoot(drawing);
  const relations = await editor.getRelations(drawingPath);
  const edits: XmlEdit[] = [];

  for (const [index, anchor] of getAnchors(root).entries()) {
    const oldObject = oldObjects.at(index);
    const object = sheet.objects.find(({ id }) => id === oldObject?.id);

    if (!oldObject) {
      continue;
    }
    if (!object) {
      edits.push({ end: anchor.end, start: anchor.start, text: '' });
      continue;
    }
    const chartId = getChartId(anchor);
    const chartPath = relations.find(({ id }) => id === chartId)?.target;

    if (
      object.columns !== oldObject.columns ||
      object.rows !== oldObject.rows
    ) {
      edits.push({
        end: anchor.end,
        start: anchor.start,
        text: createAnchor(
          sheet,
          object,
          root.prefix,
          anchor.children
            .filter(({ name }) => !PLACE_ELEMENTS.includes(name))
            .map(getXml)
            .join(''),
          [...anchor.attributes].filter(([name]) => name.startsWith('xmlns')),
        ),
      });
    }
    if (object.chart && object.chart !== oldObject.chart && chartPath) {
      charts.set(chartPath, object.chart.source);
    }
  }
  let shapeId = Math.max(
    1,
    ...findAll(root, 'cNvPr').map(({ attributes }) =>
      Number(attributes.get('id') ?? 0),
    ),
  );
  const anchors: string[] = [];

  for (const object of newObjects) {
    const chartPath = editor.getFreePath('xl/charts/chart1.xml');
    const chartSource = toVariant(object.chart?.source ?? '');

    await editor.addPart(chartPath, CHART_TYPE, chartSource);
    charts.set(chartPath, chartSource);
    const id = await editor.addRelation(drawingPath, 'chart', chartPath);

    shapeId++;
    anchors.push(
      toVariant(
        createAnchor(
          sheet,
          object,
          root.prefix,
          createFrame(root, id, shapeId),
        ),
      ),
    );
  }
  edits.push({
    end: root.contentEnd,
    start: root.contentEnd,
    text: anchors.join(''),
  });
  const newDrawing = editXml(root.source, edits);

  if (newDrawing !== root.source) {
    editor.write(drawingPath, newDrawing);

    for (const { id } of relations) {
      const isUsed = (xml: string): boolean => xml.includes(`"${id}"`);

      if (isUsed(drawing) && !isUsed(newDrawing)) {
        await editor.removeRelation(drawingPath, id);
      }
    }
  }
  return newSource;
}

function createAnchor(
  sheet: Sheet,
  object: SheetObject,
  prefix: string,
  content: string,
  namespaces: readonly [string, string][] = [],
): string {
  const [columns, rows] = (['column', 'row'] as const).map((axis) =>
    getObjectSpan(sheet, object, axis),
  );
  const createEdge = (name: string, edge: 'end' | 'start'): string => {
    const createPlace = (
      axis: 'col' | StructureChange['axis'],
      { index, offset }: typeof columns.start,
    ): string =>
      `<${prefix}${axis}>${index}</${prefix}${axis}><${prefix}${axis}Off>${toDrawingOffset(offset)}</${prefix}${axis}Off>`;

    return `<${prefix}${name}>${createPlace('col', columns[edge])}${createPlace('row', rows[edge])}</${prefix}${name}>`;
  };

  return serialize(
    `${prefix}twoCellAnchor`,
    [...namespaces, ['editAs', object.behavior]],
    createEdge('from', 'start') + createEdge('to', 'end') + content,
  );
}

/** What holds a chart in an anchor. */
function createFrame(
  { prefix }: XmlNode,
  relationId: string,
  shapeId: number,
): string {
  return `<${prefix}graphicFrame macro=""><${prefix}nvGraphicFramePr><${prefix}cNvPr id="${shapeId}" name="Chart ${shapeId - 1}"/><${prefix}cNvGraphicFramePr/></${prefix}nvGraphicFramePr><${prefix}xfrm><a:off xmlns:a="${DRAWING_XMLNS}" x="0" y="0"/><a:ext xmlns:a="${DRAWING_XMLNS}" cx="0" cy="0"/></${prefix}xfrm><a:graphic xmlns:a="${DRAWING_XMLNS}"><a:graphicData uri="${CHART_XMLNS}"><c:chart xmlns:c="${CHART_XMLNS}" xmlns:r="${RELATION_TYPES}" r:id="${relationId}"/></a:graphicData></a:graphic></${prefix}graphicFrame><${prefix}clientData/>`;
}
