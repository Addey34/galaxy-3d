/** Déclarations de `scripts/lib/moon-record.mjs`, pour `src/config/entityScaffold.test.ts`. */
type Texts = Record<string, string>;

export interface ScaffoldMoon {
  readonly id: string;
  readonly naif: number;
  readonly parent: string;
  readonly names: Texts;
  readonly wiki: Texts;
  readonly years: readonly number[];
  readonly shapeGap: { readonly reason: string; readonly source?: string };
}
export interface ScaffoldTables {
  readonly physical?: {
    readonly gmKm3s2?: number;
    readonly gmSigma?: number;
    readonly meanRadiusKm?: number;
    readonly meanRadiusSigma?: number;
  };
  readonly elements: {
    readonly semiMajorAxisKm: number;
    readonly periodDays: number;
  };
  readonly sheet?: {
    readonly radiiKm?: readonly number[];
    readonly visualGeometricAlbedo?: { readonly value: number };
    readonly semiMajorAxisKm?: number;
    readonly siderealOrbitDays?: number;
    readonly rotation?: string;
    readonly rotationDays?: number;
  };
}
export interface ScaffoldOrbit {
  readonly semiMajorAxisAU: number;
  readonly eccentricity: number;
  readonly inclinationDeg: number;
  readonly ascendingNodeDeg: number;
  readonly argPeriapsisDeg: number;
  readonly meanAnomalyDeg: number;
  readonly epoch: string;
  readonly meanPeriodDays?: number;
}
export interface ScaffoldFact {
  readonly value?: unknown;
  readonly source?: string;
  readonly method?: string;
  readonly detail?: string;
  readonly published?: false;
  readonly reason?: Texts;
}
export function meanRadius(axes: readonly number[]): number;
export function moonRecord(
  moon: ScaffoldMoon,
  tables: ScaffoldTables,
  orbit: ScaffoldOrbit,
  kernel: {
    readonly meridianDegPerDay: number;
    readonly citation: string;
  } | null
): {
  readonly startup: false;
  readonly config: {
    readonly rotationSpeed: unknown;
    readonly realData: { readonly description: Texts };
  };
  readonly facts: Record<string, ScaffoldFact>;
};
