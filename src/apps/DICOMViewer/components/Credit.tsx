import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { DATASET_CREDITS } from '../constants';
import { type Dataset } from '../models/Dataset';
import classes from './Credit.module.css';

export type CreditProps = {
  className?: string;
  dataset: Dataset;
};

/** Asked by the terms of use of the dataset, so every layout has to show it. */
export const Credit: FunctionComponent<CreditProps> = ({
  className,
  dataset,
}) => {
  const credit = DATASET_CREDITS[dataset.name];

  return credit ? (
    <small className={cn(classes.credit, className)}>{credit}</small>
  ) : null;
};
