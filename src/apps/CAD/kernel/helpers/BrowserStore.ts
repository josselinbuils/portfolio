const KEY = 'key';
/** The oldest values are deleted beyond. */
const MAX_VALUES = 10;
const STORE_NAME = 'values';

type Source = ArrayBuffer | Uint8Array<ArrayBuffer>;

/**
 * Keeps in the browser what takes long to compute from some data. The browser
 * may refuse it, or have no room left.
 */
export class BrowserStore<Value> {
  constructor(
    private readonly name: string,
    /** To change when the same data gives something else. */
    private readonly version: string,
  ) {}

  async add(source: Source, value: Value): Promise<void> {
    try {
      const key = await this.getKey(source);
      const store = await this.open('readwrite');

      if ((await settle(store.index(KEY).count(key))) > 0) {
        return;
      }
      await settle(store.add({ key, value }));
      const ids = await settle(store.getAllKeys());
      ids.slice(0, -MAX_VALUES).forEach((id) => store.delete(id));
    } catch {
      // Computed again the next time
    }
  }

  async get(source: Source): Promise<Value | undefined> {
    try {
      const key = await this.getKey(source);
      const store = await this.open('readonly');
      const request = store.index(KEY).get(key) as IDBRequest<
        { value: Value } | undefined
      >;
      return (await settle(request))?.value;
    } catch {
      // As if it was not there
    }
  }

  private async getKey(source: Source): Promise<string> {
    const hash = await crypto.subtle.digest('SHA-256', source);
    return `${this.version} ${new Uint8Array(hash).join('-')}`;
  }

  private async open(mode: IDBTransactionMode): Promise<IDBObjectStore> {
    const request = indexedDB.open(this.name, 1);

    request.addEventListener('upgradeneeded', () =>
      request.result
        .createObjectStore(STORE_NAME, { autoIncrement: true })
        .createIndex(KEY, KEY),
    );
    return (await settle(request))
      .transaction(STORE_NAME, mode)
      .objectStore(STORE_NAME);
  }
}

async function settle<Result>(request: IDBRequest<Result>): Promise<Result> {
  return new Promise((resolve, reject) => {
    request.addEventListener('success', () => resolve(request.result));
    request.addEventListener('error', () => reject(request.error!));
  });
}
