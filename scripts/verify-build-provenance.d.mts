/** Déclarations de `scripts/verify-build-provenance.mjs`. */
export interface BuildProvenance {
  sha: string;
  entry: string;
  indexSha256: string;
}
export function describeBuild(dir: string, sha: string): BuildProvenance;
export function mismatches(
  recorded: BuildProvenance | undefined,
  actual: BuildProvenance
): string[];
