import { Fragment, type FunctionComponent } from 'preact';
import { useMemo } from 'preact/hooks';

import { type CataloguePart } from '../../types/CataloguePart';
import classes from '../Field.module.css';
import { SelectField } from '../SelectField';
import { getShapeNote } from './helpers/getShapeNote';
import {
  changeSize,
  getPartFacts,
  getSizeDetails,
  getSizeLists,
  getSizeOptions,
} from './helpers/partSizes';

export type PartSizeFieldsProps = {
  /** Name and value of the first ones of a table, which also has the ones of the catalogue. */
  facts?: string[][];
  onChange: (part: CataloguePart) => void;
  part: CataloguePart;
  /** All the sizes of the product. */
  parts: CataloguePart[];
};

/** Only the sizes that exist can be chosen. */
export const PartSizeFields: FunctionComponent<PartSizeFieldsProps> = ({
  facts,
  onChange,
  part,
  parts,
}) => {
  const lists = useMemo(() => getSizeLists(parts), [parts]);
  const details = getSizeDetails(parts, lists, part);
  const note = getShapeNote(part);

  return (
    <>
      {lists.map((list) => (
        <SelectField
          key={list.key}
          label={list.label}
          onChange={(text) =>
            onChange(changeSize(parts, lists, part, list.key, text))
          }
          options={getSizeOptions(parts, lists, part, list)}
          value={String(list.getValue(part))}
        />
      ))}
      {facts ? (
        <dl className={classes.facts}>
          {[...facts, ...getPartFacts(part, lists)].map(([name, value]) => (
            <Fragment key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </Fragment>
          ))}
        </dl>
      ) : (
        details && <p className={classes.note}>{details}</p>
      )}
      {note && <p className={classes.note}>{note}</p>}
    </>
  );
};
