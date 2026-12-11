import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  evidenceText,
  type ProductSource,
  type ProfileSource,
} from '@/core/observationRecords';
import {
  INSTRUMENT_OBSERVATIONS,
  PROBE_OBSERVATIONS,
  type InstrumentObservationLink,
} from './instrumentObservations';
import { SPACECRAFT_MISSIONS } from './spacecraft';

const ROOT = resolve(import.meta.dirname, '../..');
const json = <T>(file: string): T =>
  JSON.parse(readFileSync(resolve(ROOT, file), 'utf-8')) as T;

const PRODUCTS = ['tilesets', 'heightfields', 'textures'].flatMap((dir) =>
  readdirSync(resolve(ROOT, 'src/registry/products', dir))
    .filter((name) => name.endsWith('.json'))
    .map((name) =>
      json<ProductSource & { mission?: string }>(
        `src/registry/products/${dir}/${name}`
      )
    )
);
const byId = new Map(PRODUCTS.map((p) => [p.id, p]));
const CRAFTS = new Set(SPACECRAFT_MISSIONS.map((m) => m.name));

interface Archive {
  investigations: { lid: string }[];
  instruments: { lid: string; host: string | null }[];
  hosts: { lid: string; name: string }[];
}
const archive = (craft: string): Archive | null => {
  const file = `public/assets/instruments/${craft}.json`;
  return existsSync(resolve(ROOT, file)) ? json<Archive>(file) : null;
};

/** La mission que la fiche d'une mosaïque doit nommer pour qu'on la relie à cette sonde. */
const MISSION_OF: Record<string, string> = {
  cassini: 'Cassini',
  voyager1: 'Voyager 1',
  voyager2: 'Voyager 2',
  'new-horizons': 'New Horizons',
};

/** Ce qui est faux dans des relations : produit, preuve, sonde, instrument, mission. */
function audit(links: readonly InstrumentObservationLink[]): string[] {
  const issues: string[] = [];
  for (const link of links) {
    const at = `${link.product} → ${link.craft}`;
    const product = byId.get(link.product);
    if (!product) {
      issues.push(`${at} : fiche absente`);
      continue;
    }
    if (!CRAFTS.has(link.craft)) issues.push(`${at} : sonde absente`);
    if (!evidenceText(product).includes(link.evidence))
      issues.push(`${at} : preuve « ${link.evidence} » absente de la fiche`);
    const items = archive(link.craft)?.instruments ?? [];
    for (const id of link.instruments)
      if (!items.some((i) => i.lid.endsWith(`:${id}`)))
        issues.push(`${at} : instrument ${id} absent de l'archive`);
    if (product.type !== 'texture') {
      const mission = MISSION_OF[link.craft];
      if (!mission || !product.mission?.includes(mission))
        issues.push(`${at} : la fiche ne nomme pas cette mission`);
    }
  }
  return issues;
}

describe('relations instrument → observation (données livrées)', () => {
  it('chaque relation se lit dans la fiche et dans l’archive', () => {
    expect(audit(INSTRUMENT_OBSERVATIONS)).toEqual([]);
  });

  it('une paire produit-sonde n’est déclarée qu’une fois', () => {
    const keys = INSTRUMENT_OBSERVATIONS.map((l) => `${l.product}:${l.craft}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('FALSIFICATIONS : preuve, instrument, sonde, fiche et mission fausses sont vues', () => {
    const base = INSTRUMENT_OBSERVATIONS.find(
      (l) => l.product === 'titan-cassini-vims-colorratio-global-32ppd'
    )!;
    expect(audit([{ ...base, evidence: 'Radar' }])).toHaveLength(1);
    expect(audit([{ ...base, instruments: ['absent.co'] }])).toHaveLength(1);
    expect(audit([{ ...base, product: 'titan-inexistant' }])).toHaveLength(1);
    // La même mosaïque attribuée à une autre sonde : ni son instrument ni sa mission.
    expect(audit([{ ...base, craft: 'voyager1' }]).length).toBeGreaterThan(0);
    expect(audit([{ ...base, craft: 'galileo' }]).length).toBeGreaterThan(0);
  });

  it('aucune mosaïque ou relief nommant un instrument d’une sonde de Galaxy ne reste sans relation', () => {
    const missing: string[] = [];
    for (const product of PRODUCTS) {
      if (product.type === 'texture' || !product.instrument) continue;
      for (const [craft, mission] of Object.entries(MISSION_OF)) {
        if (!product.mission?.includes(mission)) continue;
        if (
          !INSTRUMENT_OBSERVATIONS.some(
            (l) => l.product === product.id && l.craft === craft
          )
        )
          missing.push(`${product.id} (${craft})`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('aucune texture nommant un instrument de Galaxy ne reste sans relation', () => {
    const named =
      /Cassini ISS|Voyager 2 Imaging Science|Voyager 2 narrow-angle|OSINAC|OCAMS|Hayabusa2 ONC|LORRI\/MVIC/;
    const missing = PRODUCTS.filter(
      (p) =>
        p.type === 'texture' &&
        named.test(evidenceText(p)) &&
        !INSTRUMENT_OBSERVATIONS.some((l) => l.product === p.id)
    ).map((p) => p.id);
    expect(missing).toEqual([]);
  });

  it('une fiche qui cite la mission sans instrument n’est pas reliée', () => {
    const linked = new Set(INSTRUMENT_OBSERVATIONS.map((l) => l.product));
    for (const id of ['iapetus-surface', 'rhea-surface']) {
      expect(byId.has(id)).toBe(true);
      expect(linked.has(id)).toBe(false);
    }
    // Aucune sonde Galileo au catalogue, donc aucune relation vers elle ; Juno n'a pas d'observation reliée.
    expect(CRAFTS.has('galileo')).toBe(false);
    expect(INSTRUMENT_OBSERVATIONS.some((l) => l.craft === 'juno')).toBe(false);
  });
});

describe('sondes atmosphériques', () => {
  const profile = (body: string): ProfileSource =>
    json<ProfileSource>(`public/assets/atmosphere-profiles/${body}.json`);

  it('chaque profil nomme l’instrument de sa sonde', () => {
    expect(profile('jupiter').instrument).toContain('Galileo Probe');
    expect(profile('titan').instrument).toContain('Huygens');
    expect(PROBE_OBSERVATIONS.map((p) => p.body)).toEqual(['jupiter', 'titan']);
  });

  it('Huygens est portée par Cassini selon l’archive ; la sonde Galileo n’a pas de porteur', () => {
    const titan = PROBE_OBSERVATIONS.find((p) => p.body === 'titan')!;
    expect(
      archive(titan.carrier!.craft)!.investigations.some(
        (i) => i.lid === titan.carrier!.investigation
      )
    ).toBe(true);
    // L'archive de Cassini ne liste que l'orbiteur : Huygens n'est pas un de ses hôtes.
    expect(archive('cassini')!.hosts.map((h) => h.name)).toEqual([
      'Cassini Orbiter',
    ]);
    expect(
      PROBE_OBSERVATIONS.find((p) => p.body === 'jupiter')!.carrier
    ).toBeNull();
  });
});
