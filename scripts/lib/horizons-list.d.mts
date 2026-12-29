/** Déclarations de `scripts/lib/horizons-list.mjs`, pour `src/config/entityScaffold.test.ts`. */
export interface HorizonsRow {
  readonly code: number;
  readonly name: string;
  readonly designation: string;
}
export interface HorizonsMoon {
  readonly code: number;
  readonly planet: string;
  readonly name: string | null;
  readonly designation: string;
}
export const HORIZONS_LIST_URL: string;
export function horizonsRows(text: string): HorizonsRow[];
export function horizonsMoons(rows: readonly HorizonsRow[]): HorizonsMoon[];
export function horizonsCraft(rows: readonly HorizonsRow[]): HorizonsRow[];
export function absentFrom(
  rows: readonly HorizonsRow[],
  known: ReadonlySet<number>
): { moons: HorizonsMoon[]; craft: HorizonsRow[] };
