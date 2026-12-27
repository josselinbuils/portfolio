import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useRef, useState } from 'preact/hooks';

import { type Confirmation } from '../../store/PDFApp';
import buttonClasses from '../button.module.css';
import { Dialog } from '../Dialog/Dialog';
import fieldClasses from '../field.module.css';
import classes from './ConfirmDialog.module.css';

export const ConfirmDialog: FunctionComponent<Confirmation> = ({
  answers,
  isPassword,
  onAnswer,
  text,
}) => {
  const [password, setPassword] = useState('');
  const answerRef = useRef<string>(undefined);

  return (
    <Dialog label={text} onClose={() => onAnswer(answerRef.current)}>
      <form
        className={classes.form}
        method="dialog"
        onSubmit={({ submitter }) => {
          const answer = submitter?.textContent;

          if (answer !== answers[0]) {
            answerRef.current = isPassword ? password : answer;
          }
        }}
      >
        <p className={classes.text}>{text}</p>
        {isPassword && (
          <input
            aria-label="Password"
            autoComplete="off"
            className={cn(fieldClasses.field, classes.password)}
            onInput={({ currentTarget }) => setPassword(currentTarget.value)}
            type="password"
            value={password}
          />
        )}
        <div className={classes.answers}>
          {/* The main one comes first for the keyboard */}
          {answers.toReversed().map((answer, index) => (
            <button
              className={cn(buttonClasses.button, {
                [buttonClasses.main]: index === 0,
              })}
              key={answer}
              type="submit"
            >
              {answer}
            </button>
          ))}
        </div>
      </form>
    </Dialog>
  );
};
