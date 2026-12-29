import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { forEachBody } from '@/config/catalog';
import {
  horizonsManifest,
  horizonsServiceFromDisk,
  solarSwing,
} from './horizonsTestFixture';

/**
 * ORBITES DES SATELLITES, lues sur les fichiers Horizons RÉELLEMENT LIVRÉS.
 *
 * Les autres tests d'orbite travaillent sur le repli képlérien du catalogue ; celui-ci lit
 * `public/assets/ephemerides/*.bin`, c'est-à-dire exactement ce que voit l'utilisateur.
 *
 * Défaut réellement livré, mesuré ici corps par corps. Le manifeste échantillonne TOUS les
 * corps au même pas (`stepDays: 4`), alors que 22 des 24 satellites du catalogue ont une
 * période inférieure à 32 jours. L'interpolation de Hermite entre deux échantillons suppose
 * un mouvement lisse sur l'intervalle : quand le corps y fait plusieurs tours, elle ne
 * reconstruit rien. Avant correction, angle balayé sur une période orbitale (360° attendus) :
 * Phobos 2°, Mimas 17°, Protée 18°, Deimos 27°, Amalthée 55°, Téthys 59°, Miranda 82°,
 * Encelade 101°, Dioné 141°, Umbriel 144°, Ariel 158°, Rhéa 210° — et le rayon d'Encelade
 * variait d'un facteur 11,4, celui de Triton de 2,75, celui de Charon de 1,92.
 *
 * Ce que le test vérifie, et pourquoi c'est non circulaire : la période attendue vient du
 * CATALOGUE (`realData.orbitPeriodDays`, valeur publiée), la trajectoire vient des FICHIERS
 * HORIZONS. Deux sources sans rien en commun. Qu'un satellite boucle exactement un tour
 * dans le temps que lui donne le catalogue ne peut pas arriver par accident.
 *
 * Portée : ce fichier lit les binaires committés. Il tombera légitimement si un futur
 * `pnpm ephemeris:generate` change le pas ou la couverture — c'est le but, ces fichiers
 * font partie du produit.
 */

const TODAY = new Date('2026-03-15T00:00:00Z');
/** Aujourd'hui, ou un mois avant la fin d'un fichier que le JPL arrête plus tôt (Daphnis, 2018). */
const dateFor = (name: string): Date => {
  const { startJdTdb, stepDays, sampleCount } = horizonsManifest.bodies[name]!;
  const end =
    (startJdTdb + (sampleCount - 1) * stepDays - 2_440_587.5) * 86_400_000;
  return new Date(Math.min(TODAY.getTime(), end - 30 * 86_400_000));
};

const satellites: {
  name: string;
  parent: string;
  period: number;
  eccentricity: number;
  /** Ce que le Soleil la fait balancer autour de son ellipse, en radians. */
  swing: number;
}[] = [];
forEachBody(CELESTIAL_CONFIG, ({ name, config, parentName }) => {
  const period = config.realData?.orbitPeriodDays;
  if (parentName === null || !period) return;
  if (!(name in horizonsManifest.bodies)) return;
  const eccentricity = config.relativeOrbitalElements?.eccentricity ?? 0;
  const parentPeriod =
    CELESTIAL_CONFIG.bodies[parentName]?.realData?.orbitPeriodDays;
  satellites.push({
    name,
    parent: parentName,
    period,
    eccentricity,
    swing: parentPeriod
      ? solarSwing(parentName, period, parentPeriod, eccentricity)
      : 0,
  });
});

describe('orbites des satellites sur les binaires Horizons livrés', () => {
  const service = horizonsServiceFromDisk();

  it('couvre bien les satellites qui ont un binaire', () => {
    expect(satellites.length).toBeGreaterThanOrEqual(18);
  });

  for (const { name, parent, period, swing } of satellites) {
    it(`${name} boucle un tour autour de ${parent} en ${period.toFixed(2)} j`, () => {
      const steps = 720;
      let swept = 0;
      let radiusMin = Infinity;
      let radiusMax = 0;
      let lastStep = 0;
      let previous: THREE.Vector3 | null = null;

      for (let i = 0; i <= steps; i++) {
        const date = new Date(
          dateFor(name).getTime() + (i / steps) * period * 86_400_000
        );
        const position = service.getParentRelativeAU(name, parent, date);
        expect(position, `${name} : position absente`).not.toBeNull();
        const radius = position!.length();
        radiusMin = Math.min(radiusMin, radius);
        radiusMax = Math.max(radiusMax, radius);
        if (previous) {
          lastStep = previous.angleTo(position!);
          swept += lastStep;
        }
        previous = position!;
      }

      // Un tour complet sur une période catalogue. La marge couvre l'écart entre période
      // sidérale publiée et période osculatrice du jour, plus la discrétisation en 720 pas.
      // Une lune lointaine balance en plus sous le Soleil ; ce retard se lit à sa vitesse angulaire du moment.
      const sweptDeg = swept * (180 / Math.PI);
      const rate = Math.max(1, (lastStep * steps) / (2 * Math.PI));
      const margin = 8 + 2 * swing * rate * (180 / Math.PI);
      expect(sweptDeg, `${name} : angle balayé`).toBeGreaterThan(360 - margin);
      expect(sweptDeg, `${name} : angle balayé`).toBeLessThan(360 + margin);
    });
  }

  /**
   * Une orbite quasi circulaire doit RESTER quasi circulaire, et une ellipse garder la sienne. C'est la formulation directe
   * du symptôme visible — « certaines orbites ne sont pas rondes » — et elle sépare bien
   * l'excentricité réelle (Néréide, e = 0,75) du repliement d'interpolation.
   *
   * Le seuil tient compte de deux effets physiques réels qui ne sont pas des défauts :
   * l'excentricité propre du satellite, et le balancement de la planète autour du
   * barycentre du système (~3,6 % pour les lunes de Pluton, dont la planète est loin d'être
   * immobile face à Charon).
   */
  for (const { name, parent, period, eccentricity, swing } of satellites) {
    it(`${name} garde le rayon de son ellipse autour de ${parent}`, () => {
      // Une ellipse va de a(1 − e) à a(1 + e) : son excentricité est la seule variation permise en plus de la marge.
      const ellipse =
        eccentricity > 0.05 ? (1 + eccentricity) / (1 - eccentricity) : 1;
      let radiusMin = Infinity;
      let radiusMax = 0;
      for (let i = 0; i <= 720; i++) {
        const date = new Date(
          dateFor(name).getTime() + (i / 720) * period * 86_400_000
        );
        const position = service.getParentRelativeAU(name, parent, date)!;
        const radius = position.length();
        radiusMin = Math.min(radiusMin, radius);
        radiusMax = Math.max(radiusMax, radius);
      }
      expect(
        radiusMax / radiusMin,
        `${name} : variation de rayon sur une orbite`
        // 1,13 et non plus 1,12 (lot 2b) : depuis que le ballant de Pluton est RESTITUÉ à la
        // date demandée au lieu d'être lissé par l'interpolation, Styx montre le rapport
        // physique. Autour du centre de Pluton il vaut (42 600 + 2 130) / (42 600 − 2 130) =
        // 1,105, fois (1 + e) / (1 − e) ≈ 1,012, soit ~1,118 ; mesuré 1,1200, pour une erreur
        // de 89 km en moyenne contre Horizons (514 km avant). Un repliement d'interpolation,
        // lui, donnait des facteurs de 1,9 à 11.
      ).toBeLessThan(1.13 * ellipse * (1 + 2 * swing));
    });
  }
});
