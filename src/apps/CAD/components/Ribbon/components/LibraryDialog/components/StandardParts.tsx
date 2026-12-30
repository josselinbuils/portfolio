import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { useMediaQuery } from '@/platform/hooks/useMediaQuery';

import { type Product } from '../../../../../utils/partsLibrary/groupParts';
import {
  PART_KINDS,
  type PartKind,
} from '../../../../../utils/partsLibrary/libraryClient';
import modalClasses from '../../../../Modal/Modal.module.css';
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

/** The details then take the place of the results. */
const NARROW_QUERY = '(max-width: 799px)';

/** The ones of the catalogue of step.parts. */
export const StandardParts: FunctionComponent<StandardPartsProps> = ({
  kind,
  onClose,
  onSearch,
  query,
}) => {
  const [product, setProduct] = useState<Product>();
  const { error, hasMore, isLoading, loadMore, products } = usePartSearch(
    query,
    kind,
  );
  const isNarrow = useMediaQuery(NARROW_QUERY);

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
    </>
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
