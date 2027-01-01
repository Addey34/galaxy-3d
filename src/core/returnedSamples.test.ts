import { describe, expect, it } from 'vitest';
import { allBodies } from '@/config/catalog';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { landingSitesOf } from '@/config/landingSites';
import index from '@/config/returnedSampleIndex.json';
import { messages } from '@/i18n/allDictionaries';
import {
  sampleAmount,
  sampleHomes,
  sampleShare,
  samplesOf,
  sampleTotals,
  type ReturnedSample,
} from './returnedSamples';

const SAMPLES = index.samples as readonly ReturnedSample[];
const english = messages.en as Record<string, string>;
const text = (key: string, vars: Record<string, string> = {}): string =>
  english[key]!.replace(/\{(\w+)\}/g, (_, name: string) => vars[name]!);
const format = (n: number, digits: number): string =>
  n.toLocaleString('en-US', { maximumFractionDigits: digits });
const of = (id: string): ReturnedSample => SAMPLES.find((s) => s.id === id)!;

describe('les morceaux rapportés sur Terre', () => {
  it('chaque monde est au catalogue, chaque phrase existe dans les quatre langues', () => {
    const ids = new Set(
      allBodies(CELESTIAL_CONFIG).map(({ name }: { name: string }) => name)
    );
    for (const sample of SAMPLES) {
      expect(ids.has(sample.world) || sample.world === 'sun', sample.id).toBe(
        true
      );
      for (const dictionary of Object.values(messages))
        for (const key of [
          `samples.how.${sample.how}`,
          `samples.kept.${sample.kept}`,
        ])
          expect(
            (dictionary as Record<string, string>)[key],
            `${sample.id} ${key}`
          ).toBeTruthy();
    }
  });

  it('un retour suit l’arrivée au lieu nommé', () => {
    for (const { id, world, site, returned } of SAMPLES) {
      if (!site) continue;
      const landed = landingSitesOf(world).find((s) => s.name === site)!;
      expect(landed.date < returned, id).toBe(true);
    }
  });

  it('les deux contacts de Hayabusa2 sont ceux des lieux de Ryugu', () => {
    expect(
      landingSitesOf('ryugu')
        .filter((s) => s.name.startsWith('Hayabusa2'))
        .map((s) => s.date.slice(0, 7))
    ).toEqual(['2019-02', '2019-07']);
  });

  it('écrit chaque quantité comme sa source', () => {
    expect(sampleAmount(of('apollo-17'), text, format)).toBe('110.52 kg');
    expect(sampleAmount(of('luna-20'), text, format)).toBe('55 g');
    expect(sampleAmount(of('hayabusa2'), text, format)).toBe('5.4 g');
    expect(sampleAmount(of('hayabusa'), text, format)).toBe(
      'less than a milligram'
    );
    expect(sampleAmount(of('stardust'), text, format)).toBe(
      'more than 10,000 grains'
    );
  });

  it('les six Apollo font les 382 kg que la NASA publie', () => {
    const moon = samplesOf(SAMPLES, 'moon');
    expect(sampleTotals(moon, text, format)).toBe(
      '6 missions with astronauts brought back 382 kg in all, 5 robots 4 kg.'
    );
    expect(sampleTotals(samplesOf(SAMPLES, 'bennu'), text, format)).toBeNull();
    expect(sampleShare(of('apollo-17'), moon)).toBe(1);
    expect(sampleShare(of('luna-20'), moon)).toBeLessThan(0.001);
    expect(
      sampleShare(of('osiris-rex'), samplesOf(SAMPLES, 'bennu'))
    ).toBeNull();
  });

  it('nomme les missions quand un monde a plusieurs dépôts', () => {
    const homes = sampleHomes(samplesOf(SAMPLES, 'moon'), text);
    expect(homes).toHaveLength(3);
    expect(homes[0]).toMatch(/^Apollo 11, .*Apollo 17\. Kept in Houston/);
    expect(sampleHomes(samplesOf(SAMPLES, 'sun'), text)[0]).toMatch(/^Kept/);
  });
});
