import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import { PRINT_COLORS } from '../../../constants';
import {
  cancelDraft,
  layOnFace,
  selectItem,
  setPrintFace,
} from '../../../store/actions';
import { getPrintedBody } from '../../../store/getPrintedBody';
import { getVisibleBodies } from '../../../store/getVisibleBodies';
import { type PrintCheck, useCADStore } from '../../../store/useCADStore';
import { type Point3 } from '../../../types/Feature';
import { type PrintProblem, type PrintSide } from '../../../types/PrintReport';
import { getBodyName } from '../../../utils/features';
import { dot } from '../../../utils/plane';
import { getPrintDirection } from '../../../utils/printFaces';
import { CheckboxField } from '../../CheckboxField';
import fieldClasses from '../../Field.module.css';
import { NumberField } from '../../NumberField';
import { SelectField } from '../../SelectField';
import classes from '../FeaturePanel.module.css';
import { PanelTitle } from './PanelTitle';

const SIDES: { label: string; normal: Point3 }[] = [
  { label: 'Bottom', normal: [0, 0, -1] },
  { label: 'Top', normal: [0, 0, 1] },
  { label: 'Front', normal: [0, -1, 0] },
  { label: 'Back', normal: [0, 1, 0] },
  { label: 'Left', normal: [-1, 0, 0] },
  { label: 'Right', normal: [1, 0, 0] },
];

/** Of PLA, in grams per cubic centimetre. */
const DENSITY = 1.24;

/** What to know before printing a body. */
export const PrintPanel: FunctionComponent = () => {
  const state = useCADStore();
  const formRef = useRef<HTMLFormElement>(null);
  const { history, nozzle, printCheck } = state;
  const bodies = getVisibleBodies(state);
  const body = getPrintedBody(state);

  // The keyboard goes on from the button that opened it
  useEffect(() => formRef.current?.focus(), []);

  return (
    <form
      aria-label="Print check"
      className={cn(classes.panel, classes.withLists)}
      onSubmit={(event) => {
        event.preventDefault();
        cancelDraft();
      }}
      ref={formRef}
      tabIndex={-1}
    >
      <PanelTitle icon="printCheck">Print check</PanelTitle>
      {body && bodies.length > 1 && (
        <SelectField
          label="Body"
          onChange={(bodyId) => selectItem({ bodyId, kind: 'body' }, false)}
          options={bodies.map(({ id }) => [
            id,
            getBodyName(history.present, id),
          ])}
          value={body.id}
        />
      )}
      {printCheck ? (
        <Report
          check={printCheck}
          isSideChosen={
            getPrintDirection(history.present, printCheck.body) !== undefined
          }
          nozzle={nozzle}
        />
      ) : (
        <p className={classes.note}>
          {body ? 'Checking…' : 'Nothing to check.'}
        </p>
      )}
      <div className={classes.actions}>
        <button className={classes.confirm} type="submit">
          OK
        </button>
      </div>
    </form>
  );
};

type ReportProps = {
  check: PrintCheck;
  isSideChosen: boolean;
  nozzle: number;
};

const Report: FunctionComponent<ReportProps> = ({
  check: {
    bed,
    bestSides,
    body,
    overhang,
    size,
    supportArea,
    thinnestWall,
    thinWalls,
    volume,
  },
  isSideChosen,
  nozzle,
}) => {
  const down = bed.normal.map((value) => -value) as Point3;
  const isCurrent = ({ normal }: PrintSide) => dot(normal, down) > 0.9999;
  // The user can choose another one
  const sides = bestSides.some(isCurrent)
    ? bestSides
    : [{ faceIndex: -1, normal: down, supportArea }, ...bestSides];

  return (
    <>
      {bestSides.length > 0 ? (
        <>
          <SelectField
            label="Lies on"
            onChange={(index) => layOnFace(body.id, Number(index))}
            options={sides.map(
              ({ faceIndex, normal, supportArea: sideArea }) => [
                String(faceIndex),
                `${getSideName(normal)}: ${formatArea(sideArea)}`,
              ],
            )}
            value={String(sides.find(isCurrent)!.faceIndex)}
          />
          <CheckboxField
            label="Export this way"
            onChange={(value) =>
              value
                ? layOnFace(body.id, bestSides[0].faceIndex)
                : setPrintFace(body.id)
            }
            value={isSideChosen}
          />
        </>
      ) : (
        <p className={classes.note}>It has no flat side to lie on.</p>
      )}
      <p className={fieldClasses.field}>
        Size
        <span>{size.map((value) => round(value)).join(' × ')} mm</span>
      </p>
      <p className={fieldClasses.field}>
        Plastic
        <span>
          {`${round(volume / 1000)} cm³, ${round((volume / 1000) * DENSITY)} g`}
        </span>
      </p>
      <ProblemField
        color={overhang && PRINT_COLORS.overhang}
        label="To support"
        problem={overhang}
      >
        {overhang ? formatArea(supportArea) : 'Nothing'}
      </ProblemField>
      <ProblemField
        color={thinWalls.length > 0 ? PRINT_COLORS.thinWall : undefined}
        label="Thinnest wall"
        problem={thinnestWall}
      >
        {thinnestWall ? `${thinnestWall.thickness.toFixed(1)} mm` : 'None'}
      </ProblemField>
      <NumberField
        label="Nozzle"
        max={2}
        min={0.1}
        onChange={(value) => useCADStore.setState({ nozzle: value })}
        value={nozzle}
      />
      <p className={classes.note}>
        {`Weight of PLA for a part printed full. Walls need ${round(2 * nozzle)} mm, two lines of the nozzle.`}
      </p>
    </>
  );
};

type ProblemFieldProps = {
  children: string;
  /** The one it has in the view, if it is there. */
  color?: string;
  label: string;
  /** Where the view turns to. */
  problem?: PrintProblem;
};

const ProblemField: FunctionComponent<ProblemFieldProps> = ({
  children,
  color,
  label,
  problem,
}) => (
  <div className={fieldClasses.field}>
    {label}
    {problem ? (
      <button
        aria-label={`${label}: ${children}`}
        className={classes.pick}
        onClick={() => useCADStore.getState().showPrintProblem?.(problem)}
        title="Show it"
        type="button"
      >
        {color && <i className={classes.mark} style={{ background: color }} />}
        {children}
      </button>
    ) : (
      <span>{children}</span>
    )}
  </div>
);

function formatArea(area: number): string {
  return `${round(area / 100)} cm²`;
}

/** Of the six sides of a box, the one that looks the most the same way. */
function getSideName(direction: Point3): string {
  return SIDES.reduce((best, side) =>
    dot(side.normal, direction) > dot(best.normal, direction) ? side : best,
  ).label;
}

function round(value: number): number {
  return Number(value.toFixed(value < 1 ? 2 : value < 100 ? 1 : 0));
}
