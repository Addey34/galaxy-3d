/** Déclarations de `scripts/lib/release-gate.mjs`, pour `src/config/releaseGate.test.ts`. */
export const ENVELOPE_MINUTES: number;
export const WARN_FRACTION: number;
export const SUMMARY_SCHEMA: number;
export interface FileCounts {
  expected: number;
  unexpected: number;
  flaky: number;
  skipped: number;
  unrun: number;
}
export interface ShardSummary {
  schema: number;
  shard: number;
  total: number;
  sha: string;
  cpu: string;
  covered: string[];
  skippedOnly: string[];
  perFile: Record<string, FileCounts>;
  expected: number;
  unexpected: number;
  flaky: number;
  skipped: number;
  unrun: number;
  errors: number;
  testSeconds: number;
  stepSeconds: number | null;
}
export function normalizeSpecPath(file: string): string;
export function summarizeShard(
  report: unknown,
  context: {
    shard: number;
    total: number;
    sha: string;
    cpu?: string;
    stepSeconds?: number | null;
  }
): ShardSummary;
export function validateSummary(summary: unknown): string[];
export function decide(
  summaries: readonly unknown[],
  context: { sha: string; total: number; plan?: readonly (readonly string[])[] }
): { publish: boolean; blockers: string[]; warnings: string[] };
export function requiredJobs(results: {
  verify: string | undefined;
  pages: string | undefined;
  tree: string | undefined;
  pagesTree: string | undefined;
  e2e: string | undefined;
  secrets: string | undefined;
  proven?: boolean;
}): string[];
