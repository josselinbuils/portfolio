import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { useMediaQuery } from '@/platform/hooks/useMediaQuery';

import { useCADStore } from '../../../../store/useCADStore';
import { type Product } from '../../../../utils/partsLibrary/groupParts';
import {
  PART_KINDS,
  type PartKind,
} from '../../../../utils/partsLibrary/libraryClient';
import { getCredits } from '../../../../utils/partsLibrary/partCredit';
import { Modal } from '../../../Modal/Modal';
import modalClasses from '../../../Modal/Modal.module.css';
import { ProjectPicture } from '../../../ProjectDialogs/components/ProjectPicture';
import { CreditList } from './components/CreditList';
import { PartDetails } from './components/PartDetails';
import { usePartSearch } from './hooks/usePartSearch';
import classes from './LibraryDialog.module.css';

export type LibraryDialogProps = { onClose: () => void };

/** The details then take the place of the results. */
const NARROW_QUERY = '(max-width: 799px)';

/** Found again when the dialog is opened again. */
let lastSearch: { kind: PartKind; query: string } = {
  kind: PART_KINDS[0],
  query: '',
};

/** Standard parts of the catalogue of step.parts. */
export const LibraryDialog: FunctionComponent<LibraryDialogProps> = ({
  onClose,
}) => {
  const credits = getCredits(useCADStore((state) => state.history.present));
  const [search, setSearch] = useState(lastSearch);
  const { kind, query } = search;
  const [product, setProduct] = useState<Product>();
  const { error, hasMore, isLoading, loadMore, products } = usePartSearch(
    query,
    kind,
  );
  const isNarrow = useMediaQuery(NARROW_QUERY);

  function changeSearch(change: Partial<typeof lastSearch>): void {
    lastSearch = { ...lastSearch, ...change };
    setSearch(lastSearch);
    setProduct(undefined);
  }

  return (
    <Modal onClose={onClose} title="Library" width={100}>
      <form
        className={modalClasses.field}
        onSubmit={(event) => {
          event.preventDefault();

          if (!isLoading) {
            setProduct(products?.at(0));
          }
        }}
      >
        <input
          aria-label="Search a part"
          autoComplete="off"
          className={classes.search}
          onInput={({ currentTarget }) =>
            changeSearch({ query: currentTarget.value })
          }
          placeholder="M3 x 12, 608, 2020 profile, Raspberry Pi"
          spellcheck={false}
          type="search"
          value={query}
        />
      </form>
      <div className={classes.columns}>
        <fieldset aria-label="Kind of part" className={classes.kinds}>
          {PART_KINDS.map((item) => (
            <label className={classes.kind} key={item.name}>
              <input
                checked={kind === item}
                name="kind"
                onChange={() => changeSearch({ kind: item })}
                type="radio"
              />
              {item.name}
            </label>
          ))}
        </fieldset>
        {!(isNarrow && product) && (
          <div className={classes.results}>
            <p className={modalClasses.note} role="status">
              {getStatus(isLoading, error, products)}
            </p>
            {error && (
              <button
                className={classes.plainButton}
                onClick={loadMore}
                type="button"
              >
                Try again
              </button>
            )}
            <fieldset
              aria-busy={isLoading}
              aria-label="Parts"
              className={cn(classes.products, {
                [classes.old]: isLoading || error,
              })}
            >
              {products?.map((item) => (
                <label className={classes.product} key={item.key}>
                  <input
                    checked={product?.key === item.key}
                    name="part"
                    onChange={() => setProduct(item)}
                    type="radio"
                  />
                  <ProjectPicture src={item.parts[0].pictureUrl ?? ''} />
                  <strong>{item.name}</strong>
                  <span className={modalClasses.note}>{item.note}</span>
                </label>
              ))}
            </fieldset>
            {hasMore && !error && (
              <button
                className={classes.plainButton}
                onClick={loadMore}
                type="button"
              >
                Show more
              </button>
            )}
          </div>
        )}
        {product ? (
          <PartDetails
            key={product.key}
            onBack={isNarrow ? () => setProduct(undefined) : undefined}
            onClose={onClose}
            product={product}
          />
        ) : (
          !isNarrow && (
            <p className={cn(classes.details, modalClasses.note)}>
              Choose a part to see its sizes.
            </p>
          )
        )}
      </div>
      {credits.length > 0 && <CreditList credits={credits} />}
    </Modal>
  );
};

function getStatus(
  isLoading: boolean,
  error: string | undefined,
  products: Product[] | undefined,
): string {
  if (error) {
    return error;
  }
  if (isLoading || !products) {
    return 'Searching…';
  }
  return products.length > 0
    ? `${products.length} ${products.length > 1 ? 'parts' : 'part'}`
    : 'Nothing found. Try fewer words, or another size.';
}
