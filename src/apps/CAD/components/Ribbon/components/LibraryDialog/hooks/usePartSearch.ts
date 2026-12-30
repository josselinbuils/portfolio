import { useEffect, useState } from 'preact/hooks';

import { type CataloguePart } from '../../../../../types/CataloguePart';
import {
  groupParts,
  type Product,
} from '../../../../../utils/partsLibrary/groupParts';
import {
  type PartKind,
  searchParts,
} from '../../../../../utils/partsLibrary/libraryClient';

export type PartSearch = {
  error?: string;
  hasMore: boolean;
  isLoading: boolean;
  /** Undefined before the first answer. */
  products?: Product[];
};

type Found = {
  nextPage?: number;
  parts: CataloguePart[];
  products: Product[];
  request: SearchRequest;
};

type SearchRequest = {
  /** Above 0, shows more products or tries again. */
  attempt: number;
  kind: PartKind;
  query: string;
};

const DEBOUNCE_MS = 250;
/** Some pages of the catalogue only hold the sizes of a few products. */
const MIN_NEW_PRODUCTS = 24;

/** Asks the catalogue again when the words change, once they are typed. */
export function usePartSearch(
  query: string,
  kind: PartKind,
): PartSearch & { loadMore: () => void } {
  const [request, setRequest] = useState<SearchRequest>({
    attempt: 0,
    kind,
    query,
  });
  const [error, setError] = useState<string>();
  const [found, setFound] = useState<Found>();

  if (request.query !== query || request.kind !== kind) {
    setRequest({ attempt: 0, kind, query });
  }

  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    const timer = setTimeout(
      () => {
        search(request, found, controller.signal).then(
          setFound,
          (reason: unknown) => {
            if (!controller.signal.aborted) {
              setError((reason as Error).message);
            }
          },
        );
      },
      request.attempt === 0 && found ? DEBOUNCE_MS : 0,
    );

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // Only a new request starts a search
    // oxlint-disable-next-line react/exhaustive-deps
  }, [request]);

  return {
    error,
    hasMore: found?.nextPage !== undefined,
    isLoading: !error && found?.request !== request,
    loadMore: () => setRequest({ ...request, attempt: request.attempt + 1 }),
    products: found?.products,
  };
}

/** Goes on after what was found for the same words. The products already shown keep their place. */
async function search(
  request: SearchRequest,
  found: Found | undefined,
  signal: AbortSignal,
): Promise<Found> {
  const { kind, query } = request;
  const previous =
    found?.request.kind === kind && found.request.query === query
      ? found
      : undefined;
  const parts = [...(previous?.parts ?? [])];
  const places = new Map(
    previous?.products.map(({ key }, index) => [key, index]),
  );
  const getPlace = ({ key }: Product) => places.get(key) ?? places.size;
  let nextPage = previous ? previous.nextPage : 1;
  let products = previous?.products ?? [];

  while (nextPage && products.length < places.size + MIN_NEW_PRODUCTS) {
    const page = await searchParts(query, kind, nextPage, signal);

    parts.push(...page.parts);
    products = groupParts(parts, query).toSorted(
      (a, b) => getPlace(a) - getPlace(b),
    );
    nextPage = page.hasNextPage ? nextPage + 1 : undefined;
  }
  return { nextPage, parts, products, request };
}
