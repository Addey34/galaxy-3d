import { describe, expect, it } from 'vitest';
import * as Astronomy from 'astronomy-engine';
import distances from '@/registry/deep-space/distances.json';
import deepsky from '../../public/assets/sky/deepsky.json';
import type { DeepSkyFile } from './deepsky';
import {
  LEVELS,
  apparentArcmin,
  distanceUncertainty,
  galacticCentreScene,
  galacticCoordinates,
  galacticPositionPc,
  levelById,
  levelCameraKpc,
  levelFocusHeightKpc,
  levelFor,
  levelTransitionKpc,
  parseDeepSpaceData,
  physicalExtentPc,
  placeObjects,
  readableDistance,
  resolveObject,
  sceneKpc,
  visibleAtLevel,
} from './deepSpace';

const sky = deepsky as unknown as DeepSkyFile;
const data = parseDeepSpaceData(distances);
const { placed, missing } = placeObjects(data, sky.objects);
const bySlug = (slug: string) => {
  const found = resolveObject(placed, slug);
  if (!found) throw new Error(`absent : ${slug}`);
  return found;
};

describe('le registre des distances', () => {
  it('ne décrit que des objets que le catalogue du ciel profond montre', () => {
    expect(missing).toEqual([]);
    expect(placed.length).toBe(data.objects.length);
  });

  it('couvre les quatre échelles, et chaque objet se voit à la sienne', () => {
    for (const p of placed)
      expect(
        visibleAtLevel(levelById(p.level), p.distance.pc),
        p.designation
      ).toBe(true);
    expect(new Set(placed.map((p) => p.level))).toEqual(
      new Set(['near', 'galaxy', 'group', 'virgo'])
    );
  });

  it('chaque distance cite une référence qui porte un DOI et un identifiant arXiv', () => {
    for (const entry of [data.galacticCentre, ...data.objects]) {
      const ref = data.references[entry.ref]!;
      expect(ref.doi).toMatch(/^10\./);
      expect(ref.arxiv).toMatch(/^(\d{4}\.\d{4,5}|astro-ph\/\d{7})$/);
    }
    // Aucune référence orpheline : chacune est citée au moins une fois.
    const cited = new Set(
      [data.galacticCentre, ...data.objects].map((e) => e.ref)
    );
    expect(Object.keys(data.references).sort()).toEqual([...cited].sort());
  });

  it('une distance publiée en module en est bien le calcul', () => {
    const withModulus = data.objects.filter((o) => o.modulus !== undefined);
    expect(withModulus.length).toBeGreaterThan(5);
    for (const o of withModulus)
      expect(Math.abs(o.pc - 10 ** (o.modulus! / 5 + 1))).toBeLessThan(5_001);
  });

  it("la nature d'une distance ne se confond pas : les Céphéides ne sont pas géométriques", () => {
    const m31 = bySlug('ngc-224').distance;
    const smc = bySlug('ngc-292').distance;
    const omega = bySlug('ngc-5139').distance;
    expect(m31.nature).toBe('standard-candle');
    expect(smc.nature).toBe('geometric');
    expect(omega.nature).toBe('combined');
  });

  it('refuse une entrée mal formée (falsifié)', () => {
    const clone = () => JSON.parse(JSON.stringify(distances));
    const noRef = clone();
    noRef.objects[0].ref = 'inconnue';
    expect(() => parseDeepSpaceData(noRef)).toThrow(/référence/);
    const negative = clone();
    negative.objects[0].pc = -3;
    expect(() => parseDeepSpaceData(negative)).toThrow(/distance/);
    const noError = clone();
    delete noError.objects[0].errStatPc;
    expect(() => parseDeepSpaceData(noError)).toThrow(/incertitude/);
    const duplicate = clone();
    duplicate.objects.push(duplicate.objects[0]);
    expect(() => parseDeepSpaceData(duplicate)).toThrow(/double/);
    const nature = clone();
    nature.objects[0].nature = 'redshift';
    expect(() => parseDeepSpaceData(nature)).toThrow(/nature/);
  });
});

describe("l'incertitude", () => {
  it('statistique et systématique se composent en quadrature (Petit Nuage : 0,47 et 0,81 kpc)', () => {
    const smc = bySlug('ngc-292').distance;
    const { plusPc, minusPc } = distanceUncertainty(smc);
    expect(plusPc).toBeCloseTo(Math.hypot(470, 810), 9);
    expect(minusPc).toBeCloseTo(plusPc, 9);
    expect(plusPc).toBeCloseTo(936.5, 0);
  });

  it('une incertitude asymétrique publiée est gardée telle quelle (M 4 : +15, −16 pc)', () => {
    expect(distanceUncertainty(bySlug('ngc-6121').distance)).toEqual({
      plusPc: 15,
      minusPc: 16,
    });
  });
});

describe('les coordonnées galactiques', () => {
  // Témoin indépendant : la matrice de rotation d'astronomy-engine (code distinct de `core/galactic`).
  // Les deux matrices ne sont pas identiques au dernier chiffre (celle d'Hipparcos est définie dans l'ICRS,
  // celle d'astronomy-engine vient du B1950 de l'IAU 1958) : l'écart mesuré est de 0,0023° (8 secondes
  // d'arc) au pire, négligeable pour un objet placé à des parsecs. Tolérance 0,01°.
  it('retrouvent la rotation équatorial → galactique d’astronomy-engine à 0,01° près pour chaque objet', () => {
    const rot = Astronomy.Rotation_EQJ_GAL();
    for (const p of placed) {
      const ra = (p.sky[5] * Math.PI) / 180;
      const dec = (p.sky[6] * Math.PI) / 180;
      const eq = new Astronomy.Vector(
        Math.cos(dec) * Math.cos(ra),
        Math.cos(dec) * Math.sin(ra),
        Math.sin(dec),
        new Astronomy.AstroTime(0)
      );
      const gal = Astronomy.RotateVector(rot, eq);
      const sph = Astronomy.SphereFromVector(gal);
      expect(Math.abs(p.l - sph.lon)).toBeLessThan(0.01);
      expect(Math.abs(p.b - sph.lat)).toBeLessThan(0.01);
    }
  });

  // Valeurs de référence courantes (SIMBAD), tolérance 0,05° : un garde-fou contre une rotation fausse
  // qui serait fausse dans les DEUX implémentations.
  it('placent M 31, Oméga du Centaure et M 13 là où le ciel les met', () => {
    const m31 = galacticCoordinates(10.6848, 41.2691);
    expect(m31.l).toBeCloseTo(121.17, 1);
    expect(m31.b).toBeCloseTo(-21.57, 1);
    const omega = galacticCoordinates(201.6912, -47.4769);
    expect(omega.l).toBeCloseTo(309.1, 1);
    expect(omega.b).toBeCloseTo(14.97, 1);
    const m13 = galacticCoordinates(250.4235, 36.4613);
    expect(m13.l).toBeCloseTo(59.0, 0);
    expect(m13.b).toBeCloseTo(40.91, 1);
  });

  it('la distance au Soleil de chaque objet est sa distance publiée (norme des trois coordonnées)', () => {
    for (const p of placed) {
      const norm = Math.hypot(...p.galacticPc);
      expect(norm / p.distance.pc).toBeCloseTo(1, 12);
      const sceneNorm = Math.hypot(...p.scene);
      expect(sceneNorm * 1000).toBeCloseTo(p.distance.pc, 6);
    }
  });

  it('le centre galactique est sur +X, le pôle nord galactique sur +Y de la scène', () => {
    expect(sceneKpc([8275, 0, 0])).toEqual([8.275, 0, -0]);
    expect(galacticCentreScene(8275)[0]).toBeCloseTo(8.275, 12);
    const pole = galacticPositionPc(192.85948, 27.12825, 1000);
    expect(pole[2]).toBeCloseTo(1000, 0);
    expect(sceneKpc(pole)[1]).toBeCloseTo(1, 3);
  });

  it('Oméga du Centaure est au-dessus du plan, 47 Tuc au-dessous : le signe de b se retrouve dans Y', () => {
    expect(bySlug('ngc-5139').scene[1]).toBeGreaterThan(0);
    expect(bySlug('ngc-104').scene[1]).toBeLessThan(0);
    // 5,426 kpc × sin(14,97°) ≈ 1,40 kpc au-dessus du plan
    expect(bySlug('ngc-5139').scene[1]).toBeCloseTo(
      5.426 * Math.sin((14.97 * Math.PI) / 180),
      1
    );
  });
});

describe("l'étendue convertie", () => {
  it('la tangente à la main : 1° à 1 kpc = 17,45 pc', () => {
    expect(physicalExtentPc(60, 1000)).toBeCloseTo(17.4533, 3);
  });
  it("aller-retour : l'angle retrouvé est l'angle de départ", () => {
    const extent = physicalExtentPc(177.83, 761_000)!;
    expect(apparentArcmin(extent, 761_000)).toBeCloseTo(177.83, 9);
  });
  it('sans taille publiée, aucune étendue inventée', () => {
    expect(physicalExtentPc(null, 5000)).toBeNull();
    expect(physicalExtentPc(0, 5000)).toBeNull();
  });
  it("M 31 : ~3° vue de 761 kpc font ~39 kpc ; Oméga du Centaure : 27' à 5,4 kpc font ~43 pc", () => {
    expect(bySlug('ngc-224').extentPc! / 1000).toBeCloseTo(39.4, 0);
    expect(bySlug('ngc-5139').extentPc).toBeCloseTo(42.6, 0);
  });
  it('la taille apparente en diamètres lunaires vient du catalogue : M 31 ≈ 5,7 lunes', () => {
    expect(bySlug('ngc-224').moons!).toBeCloseTo(5.72, 1);
  });
});

describe('les niveaux', () => {
  it('chaque objet est montré par au moins un niveau, et son niveau le contient', () => {
    for (const p of placed) {
      const level = LEVELS.find((l) => l.id === p.level)!;
      expect(visibleAtLevel(level, p.distance.pc)).toBe(true);
    }
  });
  it('les niveaux se succèdent par ordre de grandeur croissant', () => {
    for (let i = 1; i < LEVELS.length; i++)
      expect(LEVELS[i]!.radiusPc).toBeGreaterThan(LEVELS[i - 1]!.radiusPc * 10);
  });
  it('le centre galactique est dans le niveau « galaxie » seulement', () => {
    const pc = data.galacticCentre.pc;
    expect(levelFor(pc).id).toBe('galaxy');
    expect(visibleAtLevel(LEVELS[0]!, pc)).toBe(false);
    expect(visibleAtLevel(LEVELS[2]!, pc)).toBe(false);
  });
  it('la transition de recul est géométrique, extrémités exactes, monotone', () => {
    const a = levelCameraKpc(LEVELS[0]!);
    const b = levelCameraKpc(LEVELS[2]!);
    expect(levelTransitionKpc(a, b, 0)).toBe(a);
    expect(levelTransitionKpc(a, b, 1)).toBe(b);
    let last = a;
    for (let p = 0.05; p < 1; p += 0.05) {
      const d = levelTransitionKpc(a, b, p);
      expect(d).toBeGreaterThan(last);
      last = d;
    }
    // Même rapport à chaque pas de progression symétrique : le milieu est la moyenne géométrique.
    expect(levelTransitionKpc(a, b, 0.5)).toBeCloseTo(Math.sqrt(a * b), 9);
  });
});

describe("l'unité lisible", () => {
  it('parsec, kiloparsec, mégaparsec', () => {
    expect(readableDistance(388)).toEqual({ value: 388, unit: 'pc' });
    expect(readableDistance(5426)).toEqual({ value: 5.426, unit: 'kpc' });
    expect(readableDistance(1_200_000)).toEqual({ value: 1.2, unit: 'Mpc' });
  });
});

describe('les adresses', () => {
  it("une désignation, un numéro de Messier avec ou sans tiret, et l'inconnu", () => {
    expect(resolveObject(placed, 'ngc-5139')?.designation).toBe('NGC 5139');
    expect(resolveObject(placed, 'm-13')?.designation).toBe('NGC 6205');
    expect(resolveObject(placed, 'M13')?.designation).toBe('NGC 6205');
    // La désignation du catalogue, avec son espace, comme la fiche du ciel la passe.
    expect(resolveObject(placed, 'NGC 5139')?.designation).toBe('NGC 5139');
    expect(resolveObject(placed, 'M 31')?.designation).toBe('NGC 224');
    expect(resolveObject(placed, 'ngc-9999')).toBeNull();
  });
});

describe('la visée de la caméra', () => {
  it('reste sur le Soleil jusqu’au Groupe local, puis monte vers la Vierge', () => {
    for (const id of ['near', 'galaxy', 'group'] as const)
      expect(levelFocusHeightKpc(levelCameraKpc(levelById(id)))).toBe(0);
    const height = levelFocusHeightKpc(levelCameraKpc(levelById('virgo')));
    // Les galaxies de la Vierge sont bien au-dessus du plan, et la visée est entre elles et le Soleil.
    const m87 = bySlug('ngc-4486').scene;
    expect(m87[1]).toBeGreaterThan(height);
    expect(height).toBeGreaterThan(m87[1] / 3);
  });
});

describe('la précision numérique (positions envoyées au GPU en simple précision)', () => {
  it("l'écart de représentation reste très au-dessous de l'incertitude publiée de chaque distance", () => {
    for (const o of placed) {
      const gpu = o.scene.map((v) => Math.fround(v));
      const errPc =
        Math.hypot(
          gpu[0]! - o.scene[0],
          gpu[1]! - o.scene[1],
          gpu[2]! - o.scene[2]
        ) * 1000;
      const { plusPc, minusPc } = distanceUncertainty(o.distance);
      // Au plus 1 % de la plus petite incertitude publiée, et jamais plus de 0,13 pc jusqu'à 1 Mpc.
      if (o.distance.pc <= 1_000_000)
        expect(errPc, o.designation).toBeLessThan(0.13);
      expect(errPc, o.designation).toBeLessThan(
        0.01 * Math.min(plusPc, minusPc)
      );
    }
  });

  it('un objet à 400 pc garde mieux que le millième de parsec', () => {
    const orion = bySlug('ngc-1976');
    const gpu = orion.scene.map((v) => Math.fround(v));
    const errPc =
      Math.hypot(
        gpu[0]! - orion.scene[0],
        gpu[1]! - orion.scene[1],
        gpu[2]! - orion.scene[2]
      ) * 1000;
    expect(errPc).toBeLessThan(0.001);
  });
});
