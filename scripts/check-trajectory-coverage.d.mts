/**
 * Déclarations de `check-trajectory-coverage.mjs`, pour que `src/config/dataDrift.test.ts` le
 * confronte sous types (même raison que `check-ci-health.d.mts`).
 */
export function servedEndMs(text: string): number;
export const ENDED: Readonly<Record<string, string>>;
export const HOLES: Readonly<Record<string, string>>;
export function isFrozen(positions: readonly (readonly number[])[]): boolean;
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
export interface WatchedEntry {
  target: string;
  center: string;
  segmentOf?: string;
}
export function watchedTrajectories<T extends WatchedEntry>(
  bodies: Record<string, T>
): { probes: [string, T][]; smallBodies: [string, T][] };
export function targetAt(
  entry: {
    target: string;
    primary?: { target: string; fromJdTdb: number; toJdTdb: number };
  },
  jd: number
): string;
export function isSteady(target: string): boolean;
export function nodesAcross(
  entry: { startJdTdb: number; stepDays: number; sampleCount: number },
  nowMs: number
): number[];
export function parsePositions(text: string): number[][];
