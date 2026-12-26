import { type FunctionComponent } from 'preact';

import classes from './Definitions.module.css';

type DefinitionsProps = {
  definitions: [name: number | string, description: string][];
  title: string;
};

export const Definitions: FunctionComponent<DefinitionsProps> = ({
  definitions,
  title,
}) => (
  <div className={classes.definitions}>
    <p>{title}:</p>
    {definitions.map(([name, description]) => (
      <p key={name}>
        <span className={classes.name}>- {name}</span>
        <span className={classes.description}>{description}</span>
      </p>
    ))}
  </div>
);
