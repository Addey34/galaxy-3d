import { readFileSync, readdirSync, statSync } from 'fs';
import { join, relative, sep } from 'path';
import { describe, expect, it } from 'vitest';
import { BUILD_ONLY_DIRS } from '@/buildOnly';
import snapshot from '@/config/factSources.snapshot.json';
import { ARTICLE_SHAPES } from '@/config/articleShapes';
import { publishedRadiiKm } from '@/config/bodyFigure';
import { PUBLISHED_ROTATION_BODIES } from '@/config/publishedRotationBodies';
import {
  iauMeridianDeg,
  iauPoleDeg,
  type IauRotationModel,
  type NutationAngles,
} from '@/core/iauPole';
import { clientFactSnapshot } from './clientFactSnapshot';

const SRC = join(__dirname, '..');

/** Les modules livrés au navigateur : `src/`, hors tests et hors dossiers de build. */
function shippedModules(dir = SRC): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = relative(SRC, full).split(sep).join('/');
    if (statSync(full).isDirectory()) {
      if (!BUILD_ONLY_DIRS.some((d) => rel === d || rel.startsWith(`${d}/`)))
        out.push(...shippedModules(full));
    } else if (/\.ts$/.test(name) && !/\.(test|d)\.ts$/.test(name))
      out.push(rel);
  }
  return out;
}

describe('le relevé des faits côté client (lot 52, piste B)', () => {
  const full = snapshot as unknown as Parameters<typeof clientFactSnapshot>[0];
  const reduced = clientFactSnapshot(full, PUBLISHED_ROTATION_BODIES);

  it('chaque corps garde exactement ses rayons publiés', () => {
    const names = Object.keys(full.naifRotation.bodies);
    // LE TÉMOIN : des corps avec rayons, et d'autres sans, existent bien dans le relevé.
    const withRadii = Object.values(reduced.naifRotation.bodies).filter(
      (entry) => entry.radiiKm
    );
    expect(withRadii.length).toBeGreaterThan(30);
    expect(withRadii.length).toBeLessThan(names.length);
    for (const name of names) {
      const radii = reduced.naifRotation.bodies[name]?.radiiKm;
      // Les rayons d'un article voyagent avec lui, pas ici.
      const published = ARTICLE_SHAPES.has(name)
        ? null
        : publishedRadiiKm(name);
      if (published) expect(radii, name).toEqual([...published]);
      else
        expect(
          radii === undefined || radii.length !== 3,
          `${name} : des rayons apparus`
        ).toBe(true);
    }
  });

  it('ne garde que les rayons, et les modèles de rotation que la scène applique', () => {
    expect(Object.keys(reduced)).toEqual(['naifRotation', 'articles']);
    const applied = new Set<string>(PUBLISHED_ROTATION_BODIES);
    for (const [name, entry] of Object.entries(reduced.naifRotation.bodies))
      expect(
        Object.keys(entry).filter((key) => key !== 'radiiKm'),
        name
      ).toEqual(
        !applied.has(name)
          ? []
          : typeof full.naifRotation.bodies[name]!.system === 'number'
            ? ['system', 'rotation']
            : ['rotation']
      );
    // Mars, Jupiter, Saturne, Uranus, Neptune : les seuls systèmes à arguments, ni celui de la Lune ni celui de Mercure.
    expect(Object.keys(reduced.naifRotation.systems)).toEqual([
      '4',
      '5',
      '6',
      '7',
      '8',
    ]);
  });

  it('le modèle livré donne le même axe et le même méridien que le relevé entier, au bit près', () => {
    type Side = typeof full.naifRotation | typeof reduced.naifRotation;
    const at = (side: Side, name: string, days: number) => {
      const { system, rotation } = side.bodies[name]!;
      const model = Object.fromEntries(
        Object.entries(rotation!).filter(([, value]) => value !== null)
      ) as unknown as IauRotationModel;
      const angles = (side.systems?.[String(system)] ?? []) as NutationAngles;
      return [
        iauPoleDeg(model, angles, days / 36525),
        iauMeridianDeg(model, angles, days),
      ];
    };
    for (const name of PUBLISHED_ROTATION_BODIES)
      for (const days of [-36525, 0, 9857.25, 36525])
        expect(at(reduced.naifRotation, name, days), name).toEqual(
          at(full.naifRotation, name, days)
        );
  });

  it('garde des articles la forme, la rotation et la date de l’occultation, sans citation ni anneau', () => {
    const shaped = Object.entries(full.articles).filter(([, a]) => a.shapeOf);
    expect(shaped.length).toBeGreaterThan(0);
    expect(Object.keys(reduced.articles)).toEqual(shaped.map(([id]) => id));
    for (const [id, { shapeOf }] of shaped)
      reduced.articles[id]!.shapeOf.forEach((shape, i) => {
        // Un axe supposé (Hi'iaka) arrive avec l'aveu que l'article ne le publie pas.
        expect(Object.keys(shape).sort()).toEqual([
          ...(shapeOf![i]!.assumedPoleOf ? ['assumedPoleOf'] : []),
          'body',
          // Une lune photographiée de près (Dactyle) : la fiche dit que son orientation est supposée.
          ...(shapeOf![i]!.closeUp ? ['closeUp'] : []),
          // Une lune photographiée de loin (Nix) : la fiche dit d'où vient sa forme, et ce que l'ellipsoïde ne montre pas.
          ...(shapeOf![i]!.imaged ? ['imaged'] : []),
          // Une cible que Lucy n'a pas encore vue (Eurybate) : la fiche dit que sa forme vient de son éclat.
          ...(shapeOf![i]!.lightCurve ? ['lightCurve'] : []),
          ...(shapeOf![i]!.lobesKm ? ['lobesKm'] : []),
          ...(shapeOf![i]!.lockedTo ? ['lockedTo'] : []),
          'occultation',
          // Une période trop incertaine pour dater la face (Quaoar) : la fiche le dit.
          ...(shapeOf![i]!.periodErrorHours ? ['periodErrorHours'] : []),
          // Une toupie (Dinkinesh) : l'exposant du pôle.
          ...(shapeOf![i]!.polarExponent ? ['polarExponent'] : []),
          'radiiKm',
          // Des anneaux donnent l'axe (Chariklo, Chiron) : la fiche dit que ni le sens ni la face ne sont connus.
          ...(shapeOf![i]!.ringed ? ['ringed'] : []),
          'rotation',
          ...(shapeOf![i]!.twoLobes ? ['twoLobes'] : []),
        ]);
        expect(shapeOf![i]).toMatchObject(shape);
        expect(Object.keys(shape.occultation)).toEqual(['seenAt']);
      });
  });

  it('aucun autre module livré n’importe le relevé, il recevrait un objet amputé', () => {
    const readers = shippedModules().filter((rel) =>
      /from\s+['"][^'"]*factSources\.snapshot\.json['"]/.test(
        readFileSync(join(SRC, rel), 'utf8')
      )
    );
    expect(readers.sort()).toEqual([
      'config/articleShapes.ts',
      'config/bodyFigure.ts',
      'config/datedRotation.ts',
    ]);
  });
});
