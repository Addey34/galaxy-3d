import type { RegionSource } from './pds-region.mjs';

/** Une mosaïque lue ; l'empreinte, la taille et le nom du produit s'ajoutent dans `region-source.mjs`. */
export function readIsisOrtho(
  file: string,
  labelFile: string,
  options?: {
    window?: { west: number; east: number; south: number; north: number };
    stretch?: { offset: number; slope: number };
  }
): Promise<RegionSource>;
