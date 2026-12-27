import { describe, expect, it } from 'vitest';

import { parseXml } from '../../../file/helpers/xml';
import { findPivotLimit } from './findPivotLimit';
import { readFields } from './readFields';

describe('readFields', () => {
  /** Written by Excel for dates in months then years, in another language. */
  function read(range = 'groupBy="months"') {
    const table = parseXml(
      `<pivotTableDefinition><pivotFields count="2"><pivotField axis="axisRow" showAll="0"><items count="4"><item x="0"/><item h="1" x="1"/><item x="2"/><item t="default"/></items></pivotField><pivotField showAll="0"/></pivotFields><rowFields count="1"><field x="0"/></rowFields><dataFields count="1"><dataField name="Nombre" fld="0" subtotal="count"/></dataFields></pivotTableDefinition>`,
    );
    const cache = parseXml(
      `<pivotCacheDefinition><cacheSource type="worksheet"><worksheetSource ref="A1:A4" sheet="data"/></cacheSource><cacheFields count="2"><cacheField name="Date" numFmtId="14"><sharedItems containsBlank="1" count="2"><d v="2000-01-10T00:00:00"/><m/></sharedItems><fieldGroup par="1" base="0"><rangePr ${range} startDate="2000-01-10T00:00:00" endDate="2002-10-07T00:00:00"/><groupItems count="4"><s v="(vide)"/><s v="janv"/><s v="févr"/><s v="&gt;07/10/2002"/></groupItems></fieldGroup></cacheField><cacheField name="Années" numFmtId="0" databaseField="0"><fieldGroup base="0"><rangePr groupBy="years" startDate="2000-01-10T00:00:00" endDate="2002-10-07T00:00:00"/><groupItems count="5"><s v="&lt;10/01/2000"/><s v="2000"/><s v="2001"/><s v="2002"/><s v="&gt;07/10/2002"/></groupItems></fieldGroup></cacheField></cacheFields></pivotCacheDefinition>`,
    );
    const fields = readFields(table, cache, false);

    return { fields, limit: findPivotLimit(table, cache, fields) };
  }

  it('reads the groups of dates, with their texts', () => {
    const { fields, limit } = read();

    expect(limit).toBeUndefined();
    expect(fields.map(({ group }) => group)).toEqual([
      {
        column: 'Date',
        labels: ['janv', 'févr'],
        name: 'Date',
        unit: 'months',
      },
      { column: 'Date', name: 'Années', unit: 'years' },
    ]);
    expect(fields[0].items.map((item) => item?.key)).toEqual([
      'n0',
      'n1',
      'n2',
      undefined,
    ]);
    expect(fields[1].items).toEqual([]);
  });

  it.each([
    'groupBy="hours"',
    'groupBy="days" groupInterval="7"',
    'groupBy="months" autoStart="0"',
    'startNum="1" endNum="9"',
  ])('leaves the other groups as they are: %s', (range) => {
    expect(read(range).limit).toContain('other groups');
  });
});
