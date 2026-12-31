/** Déclarations de `extend-trajectories.mjs`, pour `src/config/trajectoryExtension.test.ts` (même raison que `check-ci-health.d.mts`). */
export interface TrajectoryFile {
  startJdTdb: number;
  stepDays: number;
  sampleCount: number;
  bytes: Buffer;
}
export function stopText(ms: number): string;
export function lastNodeMs(
  startMs: number,
  stepDays: number,
  servedMs: number
): number;
export function replaceStop(
  text: string,
  name: string,
  stop: string
): string | null;
export function unsettledSegments(
  encounters: readonly {
    segment?: {
      name: string;
      stepMinutes: number;
      details?: readonly { name: string; stepMinutes: number }[];
    } | null;
  }[],
  bodies: Record<string, { stepDays: number }>
): string[];
export function findJumps(
  file: TrajectoryFile,
  floorKm?: number
): { km: number; day: string }[];
export function compareTrajectories(
  before: TrajectoryFile,
  after: TrajectoryFile,
  nowMs: number
): { past: number; future: number; common: number };
