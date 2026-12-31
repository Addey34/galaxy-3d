import type { RegionSource } from './pds-region.mjs';

/** Une image placée en 8 bits ; l'empreinte, la taille et le nom du produit s'ajoutent dans `region-source.mjs`. */
export function readByteOrtho(
  file: string,
  options?: {
    window?: { west: number; east: number; south: number; north: number };
    stretch?: { offset: number; slope: number };
  }
): Promise<RegionSource>;
