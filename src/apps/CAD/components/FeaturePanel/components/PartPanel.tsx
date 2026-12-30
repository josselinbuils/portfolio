import { type FunctionComponent, type Ref } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { usePartVariants } from '../../../hooks/usePartVariants';
import { cancelDraft, confirmDraft } from '../../../store/actions';
import { replacePart } from '../../../store/partActions';
import { useCADStore } from '../../../store/useCADStore';
import { type CataloguePart } from '../../../types/CataloguePart';
import { PartSizeFields } from '../../PartSizeFields/PartSizeFields';
import classes from '../FeaturePanel.module.css';
import { PanelTitle } from './PanelTitle';

export type PartPanelProps = {
  formRef: Ref<HTMLFormElement>;
  name: string;
  partId: string;
};

/** Changes the size of a part of the library. */
export const PartPanel: FunctionComponent<PartPanelProps> = ({
  formRef,
  name,
  partId,
}) => {
  const { draft, model } = useCADStore();
  const variants = usePartVariants(partId);
  const [error, setError] = useState<string>();
  const [newPart, setNewPart] = useState<CataloguePart>();
  const downloadRef = useRef<AbortController>(undefined);

  const part = newPart ?? variants.parts?.find(({ id }) => id === partId);
  const shownError =
    error ?? variants.error ?? (draft && model?.errors[draft.present.id]);

  useEffect(() => () => downloadRef.current?.abort(), []);

  async function changePart(chosenPart: CataloguePart): Promise<void> {
    downloadRef.current?.abort();
    const download = new AbortController();
    downloadRef.current = download;
    setError(undefined);
    setNewPart(chosenPart);

    try {
      await replacePart(chosenPart, download.signal);
    } catch (reason) {
      if (!download.signal.aborted) {
        setError((reason as Error).message);
      }
    }
    if (!download.signal.aborted) {
      setNewPart(undefined);
    }
  }

  return (
    <form
      aria-label={name}
      className={classes.panel}
      onSubmit={(event) => {
        event.preventDefault();
        confirmDraft();
      }}
      ref={formRef}
      tabIndex={-1}
    >
      <PanelTitle icon="import">{name}</PanelTitle>
      {variants.parts && part ? (
        <PartSizeFields
          onChange={(chosenPart) => void changePart(chosenPart)}
          part={part}
          parts={variants.parts}
        />
      ) : (
        !variants.error && <p className={classes.note}>Loading the sizes…</p>
      )}
      {variants.parts?.length === 1 && (
        <p className={classes.note}>It has no other size.</p>
      )}
      {shownError && (
        <p className={classes.error} role="alert">
          {shownError}
        </p>
      )}
      <div className={classes.actions}>
        <button onClick={cancelDraft} type="button">
          Cancel
        </button>
        <button
          className={classes.confirm}
          disabled={newPart !== undefined}
          type="submit"
        >
          OK
        </button>
      </div>
    </form>
  );
};
