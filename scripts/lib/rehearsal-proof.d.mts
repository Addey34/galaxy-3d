/** Déclarations de `scripts/lib/rehearsal-proof.mjs`, pour `src/config/rehearsalProof.test.ts`. */
export interface WorkflowRun {
  readonly id: number;
  readonly event: string;
  readonly path: string;
  readonly status: string;
  readonly conclusion: string | null;
  readonly run_attempt: number;
  readonly run_started_at: string;
  readonly head_sha: string;
  readonly head_commit?: { readonly tree_id: string };
  readonly repository?: { readonly full_name: string };
  readonly head_repository?: { readonly full_name: string };
}
export interface ProofContext {
  readonly tree: string;
  readonly repository: string;
  readonly now: number;
}
export const PROOF_MAX_HOURS: number;
export const WORKFLOW_PATH: string;
export function rehearsalDefects(
  run: WorkflowRun,
  context: ProofContext
): string[];
export function chooseRehearsal(
  runs: readonly WorkflowRun[],
  context: ProofContext
): { proof: WorkflowRun | null; refused: string[] };
