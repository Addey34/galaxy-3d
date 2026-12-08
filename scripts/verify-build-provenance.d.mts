/** Déclarations de `scripts/verify-build-provenance.mjs`. */
export interface TreeDigest {
  treeSha256: string;
  fileCount: number;
  totalBytes: number;
  files: Record<string, string>;
}
export interface BuildProvenance extends TreeDigest {
  sha: string;
  entry: string;
  indexSha256: string;
}
export function listFiles(
  dir: string
): { rel: string; path: string; size: number }[];
export function hashTree(dir: string): TreeDigest;
export function describeBuild(dir: string, sha: string): BuildProvenance;
export function mismatches(
  recorded: Partial<BuildProvenance> | undefined,
  actual: BuildProvenance,
  expectTree?: string
): string[];
