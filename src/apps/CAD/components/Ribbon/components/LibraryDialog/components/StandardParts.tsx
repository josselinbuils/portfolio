import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import modalClasses from '@/platform/components/Modal/Modal.module.css';

import { type Product } from '../../../../../utils/partsLibrary/groupParts';
import {
  PART_KINDS,
  type PartKind,
} from '../../../../../utils/partsLibrary/libraryClient';
import { ProjectPicture } from '../../../../ProjectDialogs/components/ProjectPicture';
import { usePartSearch } from '../hooks/usePartSearch';
import classes from '../LibraryDialog.module.css';
import { PartDetails } from './PartDetails';
import { PictureFilter } from './PictureFilter';
import { SearchField } from './SearchField';

export type StandardPartsProps = {
  kind: PartKind;
  onClose: () => void;
  onSearch: (change: { kind?: PartKind; query?: string }) => void;
  query: string;
};

/** The ones of the catalogue of step.parts. */
export const StandardParts: FunctionComponent<StandardPartsProps> = ({
  kind,
  onClose,
  onSearch,
  query,
}) => {
  const [product, setProduct] = useState<Product>();
  const [seenKey, setSeenKey] = useState<string>();
  const { error, hasMore, isLoading, loadMore, products } = usePartSearch(
    query,
    kind,
  );
  const status = getStatus(isLoading, error, products);

  function changeSearch(change: Parameters<typeof onSearch>[0]): void {
    onSearch(change);
    setProduct(undefined);
  }

  return (
    <>
      <PictureFilter />
      <SearchField
        onChange={(newQuery) => changeSearch({ query: newQuery })}
        onSubmit={() => {
          if (!isLoading) {
            setProduct(products?.at(0));
          }
        }}
        placeholder="M3 x 12, 608, 2020 profile, Raspberry Pi"
        query={query}
      />
      {product ? (
        <PartDetails
          key={product.key}
          onBack={() => {
            setSeenKey(product.key);
            setProduct(undefined);
          }}
          onClose={onClose}
          product={product}
          results={status}
        />
      ) : (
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
          <div className={classes.results}>
            <p className={modalClasses.note} role="status">
              {status}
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
            <ul
              aria-busy={isLoading}
              aria-label="Parts"
              className={cn(classes.products, {
                [classes.old]: isLoading || error,
              })}
            >
              {products?.map((item) => (
                <li key={item.key}>
                  <button
                    className={classes.product}
                    onClick={() => setProduct(item)}
                    // Back where it was among the results
                    ref={item.key === seenKey ? focusProduct : undefined}
                    type="button"
                  >
                    <ProjectPicture src={item.parts[0].pictureUrl ?? ''} />
                    <strong>{item.name}</strong>
                    <span className={modalClasses.note}>{item.note}</span>
                  </button>
                </li>
              ))}
            </ul>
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
        </div>
      )}
    </>
  );
};

function focusProduct(button: HTMLButtonElement | null): void {
  button?.focus();
}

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
