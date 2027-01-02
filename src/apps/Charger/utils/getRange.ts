/** What a Honda e drives with one kWh of the charger, a part of which is lost on the way to the battery. */
const KM_PER_KWH = 6;

/** In km, from an energy in Wh. */
export function getRange(energy: number): number {
  return Math.round((energy / 1000) * KM_PER_KWH);
}
