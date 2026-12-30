import { describe, expect, it } from 'vitest';
import shares from '@/config/gibsShares.json';
import { SEA_ICE_PRODUCTS, SNOW_PRODUCTS } from './earthSurfaceSources';
import {
  GIBS_SHARE_LAYERS,
  gibsShareTable,
  paintShares,
  shareDecoder,
} from './gibsShares';

describe('cartes de part de la NASA repeintes', () => {
  it('livre exactement les barèmes déclarés, chacun de 0 ou 1 à 100 %', () => {
    expect(Object.keys(shares)).toEqual([...GIBS_SHARE_LAYERS]);
    for (const layer of GIBS_SHARE_LAYERS) {
      const { entries, source } = gibsShareTable(layer);
      expect(source).toMatch(/^https:\/\/gibs\.earthdata\.nasa\.gov\//);
      const values = entries.map((e) => e[3]!);
      expect(values.at(-1)).toBe(100);
      expect(values).toEqual([...values].sort((a, b) => a - b));
      expect(new Set(values).size).toBe(values.length);
    }
  });

  it('décrit les couches réellement demandées', () => {
    expect(GIBS_SHARE_LAYERS).toContain(SNOW_PRODUCTS[0]!.layer);
    expect(GIBS_SHARE_LAYERS).toContain(SEA_ICE_PRODUCTS[0]!.layer);
  });

  it.each(GIBS_SHARE_LAYERS)('relit chaque couleur de %s', (layer) => {
    const table = gibsShareTable(layer);
    const decode = shareDecoder(table);
    for (const [r, g, b, share] of table.entries)
      expect(decode(r!, g!, b!)).toBe(share);
  });

  it('tolère un canal décalé d’une unité, pas une couleur étrangère', () => {
    const decode = shareDecoder(
      gibsShareTable('GHRSST_L4_MUR_Sea_Ice_Concentration')
    );
    // 99 à 100 % : 255,230,230. Un navigateur qui brouille la lecture peut rendre 254,230,231.
    expect(decode(254, 230, 231)).toBe(99);
    expect(decode(12, 200, 90)).toBeNull();
  });

  it('peint la teinte partout, et la part dans l’opacité', () => {
    const [r, g, b] = gibsShareTable(
      'MODIS_Terra_L3_Snow_Cover_Monthly_Average_Pct'
    ).entries.find((e) => e[3] === 50)!;
    const pixels = Uint8Array.from([
      ...[r!, g!, b!, 255], // 50 %
      ...[255, 0, 0, 255], // 100 %
      ...[r!, g!, b!, 0], // hors du produit : mer, nuit polaire
      ...[1, 2, 3, 255], // couleur étrangère
    ]);
    paintShares(
      pixels,
      shareDecoder(
        gibsShareTable('MODIS_Terra_L3_Snow_Cover_Monthly_Average_Pct')
      ),
      [255, 254, 253]
    );
    expect([...pixels]).toEqual([
      ...[255, 254, 253, 127],
      ...[255, 254, 253, 255],
      ...[255, 254, 253, 0],
      ...[255, 254, 253, 0],
    ]);
  });
});
