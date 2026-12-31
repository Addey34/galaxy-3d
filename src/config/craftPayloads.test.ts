/**
 * LES INSTRUMENTS DES ENGINS QUE LE PDS N'ARCHIVE PAS (lot 32). Le générateur a cherché chaque nom dans la page lue ; ici on tient
 * ce qui reste vrai sans réseau : rien n'est oublié, rien n'est à moitié dit, et le fichier livré correspond à ses cibles.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { groupByHost, payloadArchive } from '@/core/instruments';
import type { CraftPayload } from '@/core/instruments';
import craftPayloads from './craftPayloadIndex.json';
import instrumentIndex from './instrumentIndex.json';
import { payloadPages } from '../../scripts/check-source-health.mjs';

const payloads = craftPayloads as Record<string, CraftPayload>;
const targets = JSON.parse(
  readFileSync(
    resolve(import.meta.dirname, '../../scripts/craft-payload-targets.json'),
    'utf8'
  )
) as {
  spacecraft: Record<
    string,
    { url?: string; instruments: { name: string; short?: string }[] }
  >;
  none: Record<string, string>;
};

describe('instruments lus chez l’agence', () => {
  it('répond pour CHAQUE engin que le PDS ignore : une liste, ou une raison', () => {
    const answered = [
      ...Object.keys(payloads),
      ...Object.keys(targets.none),
    ].sort();
    expect(answered).toEqual(Object.keys(instrumentIndex.absent).sort());
    for (const [id, reason] of Object.entries(targets.none))
      expect(reason.length, id).toBeGreaterThan(25);
  });

  it('livre exactement les noms déclarés, sans doublon', () => {
    for (const [id, { instruments }] of Object.entries(payloads)) {
      const names = instruments.map((i) => i.name);
      expect(names, id).toEqual(
        targets.spacecraft[id]!.instruments.map((i) =>
          i.short ? `${i.name} (${i.short})` : i.name
        )
      );
      expect(new Set(names).size, id).toBe(names.length);
      expect(names.length, id).toBeGreaterThan(0);
    }
  });

  it('cite une page https datée, ou la fiche SPASE de chaque instrument', () => {
    for (const [id, { source, instruments }] of Object.entries(payloads)) {
      expect(source.url, id).toMatch(/^https:\/\//);
      expect(source.retrieved, id).toMatch(/^20\d\d-\d\d-\d\d$/);
      const registry = targets.spacecraft[id]!.url === undefined;
      for (const instrument of instruments)
        expect(Boolean(instrument.id), `${id} ${instrument.name}`).toBe(
          registry
        );
    }
  });

  it('se lit comme une archive, sans porteur ni investigation inventés', () => {
    const archive = payloadArchive(payloads['jwst']!);
    expect(archive.hosts).toEqual([]);
    expect(archive.investigations).toEqual([]);
    expect(archive.source?.publisher).toBe('NASA');
    expect(groupByHost(archive).orphans).toHaveLength(5);
  });

  it('donne au guetteur des sources un mot à chercher sur chaque page', () => {
    const pages = payloadPages();
    const urls = new Set(pages.map((p) => p.url));
    for (const { url } of Object.values(targets.spacecraft))
      if (url) expect(urls.has(url), url).toBe(true);
    for (const { word } of pages) expect(word.length).toBeGreaterThan(1);
  });
});
