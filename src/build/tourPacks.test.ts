import { describe, expect, it } from 'vitest';
import { PACKS } from 'virtual:tour-packs';
import orderFile from '@/registry/tours/order.json';
import { loadTourScripts } from '@/registry/tours/all';
import { recordFromPack } from '@/registry/tours/offlinePack';
import { toTourScript } from '@/registry/tours';
import { tourPacks } from './tourPacks';

describe('les visites hors ligne, par thème', () => {
  it('chaque visite est dans un groupe et un seul, dans l’ordre du sélecteur', () => {
    const packs = tourPacks(orderFile);
    expect([...packs.keys()]).toEqual(orderFile.sections.map((s) => s.from));
    expect([...packs.values()].flat()).toEqual(orderFile.order);
    expect(PACKS.flatMap(([ids]) => ids)).toEqual(orderFile.order);
  });

  it('refuse une visite placée avant le premier groupe', () => {
    expect(() =>
      tourPacks({ order: ['a', 'b'], sections: [{ from: 'b' }] })
    ).toThrow(/avant le premier groupe/);
  });

  it('un groupe porte les mêmes visites que les fiches', async () => {
    const records = (
      await Promise.all(PACKS.map(async ([, load]) => (await load()).default))
    ).flat();
    expect(records.map(toTourScript)).toEqual(loadTourScripts());
  });

  it('rend la visite demandée, et rejette si son groupe manque', async () => {
    expect((await recordFromPack('seasons')).id).toBe('seasons');
    await expect(
      recordFromPack('seasons', [
        [['seasons'], () => Promise.reject(new Error('groupe perdu'))],
      ])
    ).rejects.toThrow('groupe perdu');
    await expect(recordFromPack('inconnue')).rejects.toThrow(/absente/);
  });
});
