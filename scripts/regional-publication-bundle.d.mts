export const ALREADY_PUBLISHED: Set<string>;
export interface RegionalPublicationRegion {
  id: string;
  body: string;
  hash: string;
  destination: string;
  origin: string;
  mime: string;
  count: number;
  totalBytes: number;
  tilesPerLevel: Record<string, number>;
  license: string;
  rights: string;
  credit: string[];
  inventory: string;
  inventorySha256: string;
}
export interface RegionalPublicationBundle {
  id: string;
  additive: boolean;
  note: string;
  totals: { regions: number; objects: number; bytes: number };
  regions: RegionalPublicationRegion[];
}
export const BUNDLES: readonly string[];
export function buildBundle(bundleId?: string): RegionalPublicationBundle;
