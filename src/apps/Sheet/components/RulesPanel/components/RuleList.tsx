import { faArrowDown } from '@fortawesome/free-solid-svg-icons/faArrowDown';
import { faArrowUp } from '@fortawesome/free-solid-svg-icons/faArrowUp';
import { faTrash } from '@fortawesome/free-solid-svg-icons/faTrash';
import { type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { useAutoFocus } from '../../../hooks/useAutoFocus';
import { getActiveSheet } from '../../../store/documentActions';
import { changeFormats } from '../../../store/ruleActions';
import { useSheetStore } from '../../../store/useSheetStore';
import { getRangesText } from '../../../store/utils/rangesText';
import { type ConditionalFormat } from '../../../types/ConditionalFormat';
import panelClasses from '../../SidePanel/SidePanel.module.css';
import { createOperandReader } from '../helpers/createOperandReader';
import { describeRule, readDraft } from '../helpers/drafts';
import classes from '../RulesPanel.module.css';
import { StyleSample } from './StyleSample';

export type RuleListProps = {
  formats: readonly ConditionalFormat[];
  onAdd: () => void;
  onEdit: (format: ConditionalFormat) => void;
};

/** The first ones win. */
export const RuleList: FunctionComponent<RuleListProps> = ({
  formats,
  onAdd,
  onEdit,
}) => {
  const listRef = useAutoFocus<HTMLDivElement>();
  const sheet = useSheetStore(getActiveSheet);
  const workbook = useSheetStore((state) => state.history.present.workbook);

  /** Among the ones shown, whatever is between them. */
  function swap(format: ConditionalFormat, other: ConditionalFormat) {
    changeFormats((allFormats) =>
      allFormats.map((item) =>
        item === format ? other : item === other ? format : item,
      ),
    );
  }

  return (
    <div className={classes.list} ref={listRef}>
      {formats.length > 0 ? (
        <ul>
          {formats.map((format, index) => {
            const { ranges, rule } = format;
            const getOperandText = createOperandReader(workbook, sheet, ranges);
            const description = describeRule(rule, getOperandText);
            const canEdit = readDraft(rule, getOperandText) !== undefined;

            return (
              <li key={`${sheet.conditionalFormats.indexOf(format)}`}>
                <button
                  className={classes.rule}
                  disabled={!canEdit}
                  onClick={() => onEdit(format)}
                  title={
                    canEdit
                      ? 'Change this rule'
                      : 'This rule of the file can only be deleted.'
                  }
                  type="button"
                >
                  <StyleSample rule={rule} />
                  <span>{description}</span>
                  <small>{getRangesText(ranges)}</small>
                </button>
                <div className={classes.ruleTools}>
                  {[
                    { icon: faArrowUp, label: 'Move up', other: index - 1 },
                    { icon: faArrowDown, label: 'Move down', other: index + 1 },
                  ].map(({ icon, label, other }) => (
                    <button
                      aria-label={label}
                      disabled={other < 0 || other >= formats.length}
                      key={label}
                      onClick={() => swap(format, formats[other])}
                      title={label}
                      type="button"
                    >
                      <FontAwesomeIcon icon={icon} />
                    </button>
                  ))}
                  <button
                    aria-label="Delete"
                    onClick={() =>
                      changeFormats((allFormats) =>
                        allFormats.filter((item) => item !== format),
                      )
                    }
                    title="Delete"
                    type="button"
                  >
                    <FontAwesomeIcon icon={faTrash} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={panelClasses.hint}>No rule on the selected cells.</p>
      )}
      <button onClick={onAdd} type="button">
        Add a rule
      </button>
    </div>
  );
};
