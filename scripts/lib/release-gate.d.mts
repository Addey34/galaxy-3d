/** Déclarations de `scripts/lib/release-gate.mjs`, pour `src/config/releaseGate.test.ts`. */
export const ENVELOPE_MINUTES: number;
export const WARN_FRACTION: number;
export const BLOCK_FRACTION: number;
export interface ShardSummary {
  shard: number;
  total: number;
  sha: string;
  files: string[];
  cpu: string;
  expected: number;
  unexpected: number;
  flaky: number;
  skipped: number;
  minutes: number;
}
export function summarizeShard(
  report: unknown,
  context: {
    shard: number;
    total: number;
    sha: string;
    files: string[];
    cpu?: string;
  }
): ShardSummary;
export function decide(
  summaries: readonly unknown[],
  context: { sha: string; total: number; plan?: readonly (readonly string[])[] }
): { publish: boolean; blockers: string[]; warnings: string[] };
export function requiredJobs(results: {
  verify: string | undefined;
  e2e: string | undefined;
}): string[];
