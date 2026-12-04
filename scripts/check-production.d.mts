/**
 * Déclarations de `check-production.mjs`, pour que `src/config/productionHealth.test.ts` en
 * confronte les juges SOUS TYPES. Écrit à la main, comme `check-source-health.d.mts` : une
 * déclaration qui dériverait de l'implémentation ferait rougir la garde.
 */

export interface Verdict {
  ok: boolean;
  detail: string;
}

export interface ServedResponse {
  status: number;
  contentType: string | null;
  headers?: Record<string, string>;
  body: string;
}

export const PLACE_NAME: string;
export function canonicalOf(html: string): string | null;
export function sitemapSamples(xml: string): {
  count: number;
  samples: { family: string; path: string }[];
};
export function judgePage(
  path: string,
  response: ServedResponse,
  shell: ServedResponse
): Verdict;
export function judgeShell(response: ServedResponse): Verdict;
export function expectedHeaders(
  firebase: unknown,
  path: string
): Record<string, string>;
export function judgeHeaders(
  expected: Record<string, string>,
  served: Record<string, string>
): Verdict;
export function judgeConsole(errors: string[]): Verdict;

export interface BakedTileset {
  id: string;
  template: string;
  style: string;
  tileMatrixSet: string;
  matrix: { columnsAtLevelZero: number; rowsAtLevelZero: number };
  maxLevel: number;
  /**
   * Présente pour un jeu RÉGIONAL : `bbox` = [ouest, sud, est, nord] en degrés, `levels` publiés ;
   * `probes` (GAL-REGIONAL-EXPLORATION-001) : les deux tuiles-témoins ÉCRITES que le cuiseur désigne.
   */
  region?: {
    bbox: number[];
    levels: number[];
    probes?: Array<{ level: number; row: number; column: number }>;
  };
}
export function bakedTilesets(): BakedTileset[];
export function bakedTileProbes(
  set: BakedTileset
): { id: string; kind: string; url: string }[];
export function judgeBakedTile(
  kind: string,
  response: {
    status: number;
    contentType: string | null;
    headers: Record<string, string>;
    bytes: number;
  },
  origin: string
): Verdict;
export function judgeStableAsset(
  response: { status: number; headers: Record<string, string> },
  origin: string
): Verdict;
