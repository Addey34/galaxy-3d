import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { orientationAt } from '@/config/groundSky';
import { forEachBody } from '@/config/catalog';
import type { CelestialBodyConfig } from '@/types';
import { EphemerisService } from './EphemerisService';
import { sunOverhead } from './groundSky';
import { sunAltitudeDeg } from './localDaylight';
import {
  angularDiffDeg,
  inActivityWindow,
  parseMeteorsFile,
  sunLongitudeJ2000,
} from './meteors';
import {
  flashAt,
  flashDotPx,
  flashShowers,
  longestFlashes,
  missedByKm,
  moonMark,
  type MoonFlashFile,
} from './moonFlashes';

/** LES ÉCLAIRS D'IMPACT SUR LA LUNE (lot 62) : le fichier livré, confronté au calcul du Soleil, aux pluies de l'UAI et aux photos. */
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const file = read('public/assets/moon-flashes/flashes.json') as MoonFlashFile;
const service = new EphemerisService();
let moon!: CelestialBodyConfig;
forEachBody(CELESTIAL_CONFIG, ({ name, config }) => {
  if (name === 'moon') moon = config;
});

/** La hauteur du Soleil au-dessus d'un lieu de la Lune, degrés. */
function sunHeight(at: string, lat: number, lon: number): number {
  const date = new Date(at);
  const { x, y, z } = service.getHeliocentricAU(moon.astroBody!, date);
  const axes = orientationAt('moon', moon, date)!;
  const sun = sunOverhead(axes, { x: -x, y: -y, z: -z });
  return sunAltitudeDeg(
    { latitudeDeg: lat, longitudeDeg: lon },
    { latitudeDeg: sun.latDeg, longitudeDeg: sun.lonDeg }
  );
}

describe('les éclairs d’impact sur la Lune', () => {
  it('sont tous tombés dans la nuit de la Lune, du côté tourné vers la Terre', () => {
    for (const { at, lat, lon, id } of file.flashes) {
      expect(sunHeight(at, lat, lon), id).toBeLessThan(0);
      expect(Math.abs(lon), id).toBeLessThan(95);
    }
  });

  it('nomment une pluie active ce jour-là', () => {
    const { showers } = parseMeteorsFile(
      read('public/assets/sky/meteors.json')
    );
    const MARGIN_DEG = 12;
    for (const { at, shower, id } of file.flashes) {
      if (!shower) continue;
      const now = sunLongitudeJ2000(new Date(at));
      const known = showers.filter(([, code]) =>
        // Les Taurides ont deux branches, les Virginides plusieurs.
        shower === 'TAU' ? /^[NS]TA$/.test(code) : code === shower
      );
      if (!known.length) {
        expect(['VIR', 'ELY', 'JBO'], id).toContain(shower);
        continue;
      }
      expect(
        known.some(
          ([, , , from, to]) =>
            inActivityWindow(now, from, to) ||
            Math.abs(angularDiffDeg(now, from)) < MARGIN_DEG ||
            Math.abs(angularDiffDeg(now, to)) < MARGIN_DEG
        ),
        `${id} ${shower} ${at}`
      ).toBe(true);
    }
  });

  it('mènent à trois cratères, chacun sur une photo livrée', () => {
    const folder = 'src/registry/products/tilesets';
    const photos = readdirSync(folder)
      .filter((name) =>
        /^moon-lroc-nac-(march17|september11|mcgetchin)/.test(name)
      )
      .map((name) => JSON.stringify(read(`${folder}/${name}`)));
    expect(photos).toHaveLength(6);
    const march = moonMark(file, 'march-2013')!;
    expect(march).toMatchObject({
      kind: 'crater',
      crater: { metres: 18, kilograms: 16 },
      flash: { id: 'n296', by: 'nasa' },
    });
    if (march.kind !== 'crater') return;
    // La NASA avait placé l'éclair avant que le cratère ne soit retrouvé.
    expect(missedByKm(march.flash!, march.crater)).toBeGreaterThan(35);
    expect(missedByKm(march.flash!, march.crater)).toBeLessThan(50);
    for (const { groundMetres } of file.craters)
      expect(groundMetres).toBeLessThan(0);
  });

  it('se choisissent par leur nom, et un nom inconnu ne donne rien', () => {
    expect(moonMark(file, 'n296')).toMatchObject({ kind: 'flash' });
    expect(moonMark(file, 'mcgetchin')).toMatchObject({ flash: undefined });
    expect(moonMark(file, 'zzz')).toBeNull();
    const march = Date.parse('2013-03-17T03:50:54Z');
    expect(flashAt(file, march)!.id).toBe('n296');
    expect(flashAt(file, march + 180_000)).toBeUndefined();
    expect(moonMark(file, '')).toBeNull();
    expect(longestFlashes(file, 1)[0]!.id).toBe('september-2013');
    expect(flashShowers(file)[0]!.code).toBe('GEM');
    const sizes = longestFlashes(file, 999).map(flashDotPx);
    expect(Math.max(...sizes)).toBeLessThan(7);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(2);
  });

  it('disent dans la visite ce que dit le relevé', () => {
    const tour = read('src/registry/tours/moon-flashes.json') as {
      steps: {
        kind: string;
        place?: string;
        date?: { $date: string };
        text?: Record<string, string>;
      }[];
    };
    let date = '';
    for (const step of tour.steps) {
      if (step.date) date = step.date.$date;
      if (step.kind !== 'showMoonFlashes' || !step.place) continue;
      const mark = moonMark(file, step.place)!;
      expect(mark, step.place).not.toBeNull();
      if (mark.kind !== 'crater') continue;
      // La photo se regarde de jour, et après la naissance du cratère.
      const { lat, lon, born } = mark.crater;
      expect(sunHeight(date, lat, lon), step.place).toBeGreaterThan(15);
      expect(date > (mark.flash?.at ?? born!.to)).toBe(true);
    }
    const geminids = file.flashes.filter(
      ({ at, shower }) => shower === 'GEM' && at.startsWith('2015-12-1')
    );
    const said = tour.steps.map(({ text }) => text?.['en'] ?? '').join(' ');
    expect(said).toContain(`${geminids.length} flashes`);
    for (const { metres } of file.craters)
      expect(said).toContain(`${metres} m`);
  });
});
