export class Model {
  checkMandatoryFieldsPresence(fields: readonly string[]): void {
    for (const field of fields) {
      if ((this as unknown as Record<string, unknown>)[field] === undefined) {
        throw new Error(`Field ${field} is mandatory`);
      }
    }
  }

  fillProperties(config: object): void {
    for (const [key, value] of Object.entries(config)) {
      if (value !== undefined) {
        (this as unknown as Record<string, unknown>)[key] = value;
      }
    }
  }
}
