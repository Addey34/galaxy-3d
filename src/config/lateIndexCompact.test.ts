import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { HorizonsBodyManifest } from '@/core/HorizonsEphemerisService';
import { addEphemerides, fetchPacket, worlds as rows } from './lateWorlds';

/**
 * L'INDEX ET LES PAQUETS TARDIFS SONT ÉCRITS COURT (2026-12-31) : une couleur répétée, un minuit et le début d'un nom de fichier n'y sont
 * pas. Ce que l'application relit doit rester, au caractère près, ce que disent les fiches et le manifeste.
 */
const read = <T>(path: string): T =>
  JSON.parse(readFileSync(path, 'utf-8')) as T;
const manifest = read<{ bodies: Record<string, { file: string }> }>(
  'public/assets/ephemerides/manifest.json'
).bodies;

describe('un monde tardif relu est celui de sa fiche', () => {
  it('sa couleur, même quand la ligne du dessus l’a déjà dite', () => {
    let shared = 0;
    let above = '';
    for (const { id, kind, color } of rows) {
      const craft = kind === 'spacecraft';
      const record = read<{
        color?: string;
        config?: Record<string, unknown>;
        elements?: Record<string, unknown>;
      }>(`src/registry/${craft ? 'spacecraft' : 'entities'}/${id}.json`);
      const body = record.config ?? record.elements ?? {};
      expect(color, id).toBe(
        craft
          ? record.color
          : (body.orbitalColor ?? body.color ?? body.fallbackColor)
      );
      if (color === above) shared++;
      above = color;
    }
    expect(shared).toBeGreaterThan(20);
  });

  it('une sonde : les instants où elle devient satellite et cesse de l’être', () => {
    let phases = 0;
    for (const { id, craft } of rows) {
      if (!craft) continue;
      const { satelliteOf = [] } = read<{
        satelliteOf?: { body: string; from: string; to: string }[];
      }>(`src/registry/spacecraft/${id}.json`);
      expect(craft.satelliteOf, id).toEqual(
        satelliteOf.map(({ body, from, to }) => ({
          body,
          fromMs: Date.parse(from),
          toMs: Date.parse(to),
        }))
      );
      phases += satelliteOf.length;
    }
    expect(phases).toBeGreaterThan(10);
  });

  it('chaque fichier de positions, sous le nom que le manifeste lui donne', async () => {
    const ids = new Set(rows.map(({ id }) => id));
    const ephemerides: Record<string, HorizonsBodyManifest> = {};
    // Une lune entre avec son parent tardif : elle n'a pas de paquet à elle.
    for (const { id, parent } of rows)
      if (parent === null || !ids.has(parent))
        addEphemerides(ephemerides, (await fetchPacket(id)).ephemerides);
    const names = Object.keys(ephemerides);
    expect(names.length).toBeGreaterThan(rows.length);
    for (const name of names)
      expect(ephemerides[name]!.file, name).toBe(manifest[name]!.file);
  });
});
