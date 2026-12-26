import { createContent, MAIN_XMLNS } from './emptyParts';
import { type PartsEditor } from './PartsEditor';
import { findChild, parseXml } from './xml';

const CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheetMetadata+xml';
const DYNAMIC_TYPE = 'XLDAPR';
const METADATA = `<metadata xmlns="${MAIN_XMLNS}" xmlns:xda="http://schemas.microsoft.com/office/spreadsheetml/2017/dynamicarray"><metadataTypes count="1"><metadataType name="${DYNAMIC_TYPE}" minSupportedVersion="120000" copy="1" pasteAll="1" pasteValues="1" merge="1" splitFirst="1" rowColShift="1" clearFormats="1" clearComments="1" assign="1" coerce="1" cellMeta="1"/></metadataTypes><futureMetadata name="${DYNAMIC_TYPE}" count="1"><bk><extLst><ext uri="{bdbb8cdc-fa1e-496e-a857-3c3f30c029c3}"><xda:dynamicArrayProperties fDynamic="1" fCollapsed="0"/></ext></extLst></bk></futureMetadata><cellMetadata count="1"><bk><rc t="1" v="0"/></bk></cellMetadata></metadata>`;

/**
 * Index, starting at 1, of the metadata of the cells whose formula fills any
 * number of cells. Without it, Excel shows an array formula of a fixed size.
 */
export async function getDynamicArrayIndex(
  editor: PartsEditor,
  workbookPath: string,
): Promise<number | undefined> {
  const path = (await editor.getRelations(workbookPath)).find(
    ({ type }) => type === 'sheetMetadata',
  )?.target;

  if (path === undefined) {
    const newPath = workbookPath.replace(/[^/]*$/, 'metadata.xml');
    await editor.addPart(
      newPath,
      CONTENT_TYPE,
      createContent(METADATA, await editor.read(workbookPath)),
    );
    await editor.addRelation(workbookPath, 'sheetMetadata', newPath);

    return 1;
  }
  const root = parseXml(await editor.read(path));
  const typeIndex = findChild(root, 'metadataTypes')?.children.findIndex(
    ({ attributes }) => attributes.get('name') === DYNAMIC_TYPE,
  );
  const index = findChild(root, 'cellMetadata')?.children.findIndex(
    (node) =>
      findChild(node, 'rc')?.attributes.get('t') ===
      String((typeIndex ?? -1) + 1),
  );

  return index === undefined || index === -1 ? undefined : index + 1;
}
