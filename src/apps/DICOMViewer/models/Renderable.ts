import { Subject } from '@josselinbuils/utils/Subject';

import { Model } from './Model';

// Models declare their fields with `declare`: a field without it would exist,
// undefined, on every instance, which decorateProperties() would then observe.
export class Renderable extends Model {
  declare onUpdate: Subject<string>;

  declare private dirty: boolean;

  decorateProperties(): void {
    const self = this;

    for (const [key, startValue] of Object.entries(
      this as unknown as Record<string, unknown>,
    )) {
      let value = startValue;

      Object.defineProperty(this, key, {
        get(): unknown {
          return value;
        },
        set(newValue: unknown): void {
          if (newValue !== value) {
            value = newValue;

            if (isRenderable(value)) {
              value.onUpdate.subscribe(() => self.makeDirty(key));
            }
            self.makeDirty(key);
          }
        },
      });
    }
    this.dirty = true;
    this.onUpdate = new Subject();
  }

  override fillProperties(config: object): void {
    for (const [key, value] of Object.entries(config)) {
      if (value !== undefined) {
        (this as unknown as Record<string, unknown>)[key] = value;

        if (isRenderable(value)) {
          value.onUpdate.subscribe(() => this.makeDirty(key));
        }
      }
    }
  }

  isDirty(): boolean {
    return this.dirty;
  }

  makeClean(): void {
    this.dirty = false;

    for (const propertyValue of Object.values(this)) {
      if (isRenderable(propertyValue)) {
        propertyValue.makeClean();
      }
    }
  }

  private makeDirty(key: string): void {
    this.dirty = true;
    this.onUpdate.next(key);
  }
}

function isRenderable(value: unknown): value is Renderable {
  // onUpdate is only defined once decorateProperties() has been called
  return (
    (value as Partial<Renderable> | null | undefined)?.onUpdate !== undefined
  );
}
