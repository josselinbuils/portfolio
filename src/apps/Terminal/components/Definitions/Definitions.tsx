import { type FunctionComponent } from 'preact';

import { ButtonLink } from '@/platform/components/ButtonLink/ButtonLink';

import classes from './Definitions.module.css';

type DefinitionsProps = {
  /** Their names can be picked to run them. */
  areCommands?: boolean;
  definitions: [name: number | string, description: string][];
  title: string;
};

export const Definitions: FunctionComponent<DefinitionsProps> = ({
  areCommands = false,
  definitions,
  title,
}) => (
  <div className={classes.definitions}>
    <p>{title}:</p>
    {definitions.map(([name, description]) => (
      <p key={name}>
        <span className={classes.name}>
          - {areCommands ? <ButtonLink value={name}>{name}</ButtonLink> : name}
        </span>
        <span className={classes.description}>{description}</span>
      </p>
    ))}
  </div>
);
