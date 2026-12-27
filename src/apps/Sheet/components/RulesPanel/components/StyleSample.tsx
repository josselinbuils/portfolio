import { type FunctionComponent } from 'preact';

import { type ConditionalRule } from '../../../types/ConditionalFormat';
import classes from '../RulesPanel.module.css';

export type StyleSampleProps = {
  rule: ConditionalRule;
};

/** What a rule does to the cells. */
export const StyleSample: FunctionComponent<StyleSampleProps> = ({ rule }) => {
  if ('style' in rule) {
    const { color, fill, isBold, isItalic, isStruck, isUnderlined } =
      rule.style;

    return (
      <span
        aria-hidden="true"
        className={classes.sample}
        style={{
          background: fill,
          color,
          fontStyle: isItalic ? 'italic' : undefined,
          fontWeight: isBold ? 700 : undefined,
          textDecoration: [
            isStruck && 'line-through',
            isUnderlined && 'underline',
          ]
            .filter(Boolean)
            .join(' '),
        }}
      >
        Abc
      </span>
    );
  }
  if (rule.type === 'dataBar') {
    return (
      <span aria-hidden="true" className={classes.sample}>
        <span style={{ background: rule.color, width: '65%' }} />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={classes.sample}
      style={
        rule.type === 'colorScale'
          ? {
              background: `linear-gradient(90deg, ${rule.points.map(({ color }) => color).join(', ')})`,
            }
          : // Nothing to show, but the names stay aligned
            { visibility: 'hidden' }
      }
    />
  );
};
