/**
 * Déclarations de `check-trajectory-coverage.mjs`, pour que `src/config/dataDrift.test.ts` le
 * confronte sous types (même raison que `check-ci-health.d.mts`).
 */
export function servedEndMs(text: string): number;
export const ENDED: Readonly<Record<string, string>>;
export function isLonger(
  fileEndMs: number,
  servedMs: number,
  nowMs: number
): boolean;
export function nodesToCompare(
  entry: { startJdTdb: number; stepDays: number; sampleCount: number },
  servedMs: number,
  nowMs: number
): number[];
export function parsePositions(text: string): number[][];
