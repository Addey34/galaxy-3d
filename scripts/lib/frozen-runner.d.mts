/** Déclarations de `scripts/lib/frozen-runner.mjs`, pour `src/config/frozenRunner.test.ts`. */
export interface RunJob {
  readonly name: string;
  readonly status: string;
  readonly conclusion: string | null;
  readonly started_at?: string;
  readonly steps?: readonly {
    readonly name: string;
    readonly status: string;
    readonly started_at?: string | null;
    readonly completed_at?: string | null;
  }[];
}
export interface FrozenJob {
  readonly name: string;
  readonly step: string;
  readonly since: string;
}
export const GRACE_MINUTES: number;
export function frozenSince(job: RunJob, now: number): FrozenJob | null;
export function decideRun(
  run: { readonly status: string },
  jobs: readonly RunJob[],
  now: number
): { action: 'done' | 'wait' | 'red' | 'unfreeze'; frozen: FrozenJob[] };
