import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { forEachBody } from '@/config/catalog';
import { EphemerisService } from './EphemerisService';
import { OrbitalElementsService } from './OrbitalElementsService';
import { OrbitalMechanics } from './OrbitalMechanics';
import { SimulationClock } from './SimulationClock';
import type { PreciseEphemerisProvider } from './PreciseEphemerisProvider';
import { horizonsServiceFromDisk } from './horizonsTestFixture';
import { keplerianPositionEcliptic, meanMotion } from './kepler';
import { livesAt } from './lifespan';
import { OPEN_ORBIT_AU } from './orbitPath';
import type { CelestialBodies } from '@/components/systems/SceneSystem';
import type { CelestialBodyConfig } from '@/types';

/**
 * RÉPARTITION DES POINTS SUR LA LIGNE D'ORBITE.
 *
 * Une ligne d'orbite est une polyligne : sa fidélité ne tient pas au nombre de points mais
 * à l'endroit où on les met. Échantillonner uniformément dans le TEMPS les place là où le
 * corps passe son temps — c'est-à-dire, par la deuxième loi de Kepler, presque tous près de
 * l'aphélie. Plus l'orbite est excentrique, moins il en reste là où la courbe tourne le plus.
 *
 * Défaut réellement livré, signalé à l'œil (« Halley n'est pas ovale ») puis mesuré : sur
 * 512 points répartis sur les 76 ans de Halley (e = 0,967), deux points consécutifs
 * s'écartaient de 130°, une corde droite traversait toute la région du périhélie, et la
 * ligne n'atteignait jamais sa distance minimale — rapport des rayons rendu 6,7 pour 7,8
 * attendu. Le bout pointu de l'ellipse était coupé. Le même code servant les deux modes, le
 * défaut était présent dans les deux, Explo n'étant qu'atténué par ses 4096 points (20,7°).
 *
 * Deux assertions, pour deux propriétés qu'il ne faut pas confondre :
 *
 *   - AMPLITUDE : la ligne atteint-elle vraiment le périhélie et l'aphélie ? Vérifiée contre
 *     (1+e)/(1−e) calculé depuis l'excentricité du catalogue — une vérité géométrique
 *     indépendante du code de rendu, et compressée en √ en mode Éducatif comme le veut ce
 *     mode. C'est elle qui attrape une courbe tronquée.
 *   - RÉGULARITÉ : aucun segment ne doit sauter une portion d'orbite. C'est elle qui attrape
 *     une courbe qui atteindrait ses apsides mais les relierait par des cordes.
 *
 * Les deux sont nécessaires : la première seule passerait sur une ligne en zigzag qui touche
 * les bons extrêmes, la seconde seule passerait sur un cercle parfaitement régulier mais faux.
 */

const noPreciseData: PreciseEphemerisProvider = {
  getHeliocentricAU: () => null,
  getParentRelativeAU: () => null,
};

const DATE = new Date('2026-03-15T00:00:00Z');

function makeMechanics(
  mode: 'educ' | 'explo',
  precise: PreciseEphemerisProvider = noPreciseData
): OrbitalMechanics {
  const mechanics = new OrbitalMechanics(
    new SimulationClock(),
    new EphemerisService(),
    new OrbitalElementsService(),
    precise,
    CELESTIAL_CONFIG,
    {} as CelestialBodies
  );
  mechanics.setMode(mode);
  return mechanics;
}

/** Corps héliocentriques dont le catalogue publie l'excentricité. */
const eccentricBodies: {
  name: string;
  config: CelestialBodyConfig;
  e: number;
}[] = [];
forEachBody(CELESTIAL_CONFIG, ({ name, config, parentName }) => {
  const elements = config.orbitalElements;
  if (parentName !== null || !elements) return;
  eccentricBodies.push({ name, config, e: elements.eccentricity });
});

/** Un monde borné dans le temps se dessine de son vivant : la veille de sa fin. */
const aliveDate = ({ lifespan }: CelestialBodyConfig): Date =>
  lifespan ? new Date(lifespan.toMs - 864e5) : DATE;

/**
 * Le rapport vrai entre le plus loin et le plus près. Un passage (orbite ouverte, ou de plusieurs centaines de milliers d'années) est tracé
 * jusqu'à `OPEN_ORBIT_AU` ; ISON s'est brisée quelques heures avant son périhélie, sa ligne s'arrête où elle a fini.
 */
function trueRatioOf({
  orbitalElements,
  lifespan,
}: CelestialBodyConfig): number {
  const el = orbitalElements!;
  const { eccentricity: e, semiMajorAxisAU: a } = el;
  if (e < 1 && a < 5_000) return (1 + e) / (1 - e);
  const perihelionMs =
    el.epoch.getTime() - (el.meanAnomalyAtEpochRad / meanMotion(el)) * 864e5;
  if (!lifespan || lifespan.toMs > perihelionMs)
    return OPEN_ORBIT_AU / (a * (1 - e));
  const end = keplerianPositionEcliptic(el, new Date(lifespan.toMs));
  return OPEN_ORBIT_AU / Math.hypot(end.x, end.y, end.z);
}

interface LineMetrics {
  radiusRatio: number;
  maxGapDeg: number;
  maxSegmentRatio: number;
}

function measure(
  mechanics: OrbitalMechanics,
  name: string,
  config: CelestialBodyConfig
): LineMetrics | null {
  const points = mechanics.computeOrbitPoints(name, config, aliveDate(config));
  if (!points) return null;
  const count = points.length / 3 - 1;

  let radiusMin = Infinity;
  let radiusMax = 0;
  let maxGapDeg = 0;
  let maxSegment = 0;
  let totalSegment = 0;
  const current = new THREE.Vector3();
  const previous = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    current.set(points[i * 3], points[i * 3 + 1], points[i * 3 + 2]);
    const radius = current.length();
    radiusMin = Math.min(radiusMin, radius);
    radiusMax = Math.max(radiusMax, radius);
    if (i > 0) {
      maxGapDeg = Math.max(
        maxGapDeg,
        previous.angleTo(current) * (180 / Math.PI)
      );
      const segment = previous.distanceTo(current);
      maxSegment = Math.max(maxSegment, segment);
      totalSegment += segment;
    }
    previous.copy(current);
  }

  return {
    radiusRatio: radiusMax / radiusMin,
    maxGapDeg,
    maxSegmentRatio: maxSegment / (totalSegment / (count - 1)),
  };
}

describe('répartition des points sur la ligne d’orbite', () => {
  it('couvre bien les corps excentriques du catalogue', () => {
    expect(eccentricBodies.length).toBeGreaterThanOrEqual(8);
    // Sans un corps très excentrique, la suite ne prouverait presque rien.
    expect(Math.max(...eccentricBodies.map(({ e }) => e))).toBeGreaterThan(0.9);
  });

  for (const mode of ['educ', 'explo'] as const) {
    describe(mode, () => {
      const mechanics = makeMechanics(mode);

      for (const { name, config, e } of eccentricBodies) {
        it(`${name} (e = ${e.toFixed(3)}) atteint ses apsides et reste lisse`, () => {
          const metrics = measure(mechanics, name, config);
          expect(metrics, `${name} : pas de ligne`).not.toBeNull();

          // Rapport apoapse/periapse de l'orbite vraie. En Éducatif, la distance radiale
          // est compressée en √ (cf. `_computeEducPos`), donc le rapport l'est aussi.
          const trueRatio = trueRatioOf(config);
          const expectedRatio =
            mode === 'educ' ? Math.sqrt(trueRatio) : trueRatio;
          expect(
            metrics!.radiusRatio / expectedRatio,
            `${name} : la ligne n'atteint pas ses apsides`
          ).toBeCloseTo(1, 1);

          // Régularité : aucun segment ne saute une portion d'orbite. Avant correction,
          // Halley montait à 130° d'écart et 55× le segment moyen.
          expect(metrics!.maxGapDeg, `${name} : trou angulaire`).toBeLessThan(
            10
          );
          expect(
            metrics!.maxSegmentRatio,
            `${name} : segment démesuré`
          ).toBeLessThan(4);
        });
      }
    });
  }

  /**
   * Garde générale sur TOUT le catalogue, excentrique ou non : aucune ligne d'orbite ne doit
   * comporter de saut. Attrape un corps dont l'échantillonnage se dégraderait sans que
   * personne pense à l'ajouter à la liste ci-dessus.
   */
  it('ne laisse aucun trou sur les lignes d’orbite du catalogue', () => {
    const mechanics = makeMechanics('educ');
    let checked = 0;
    forEachBody(CELESTIAL_CONFIG, ({ name, config }) => {
      if (config.kind === 'skybox' || config.kind === 'star') return;
      const metrics = measure(mechanics, name, config);
      if (!metrics) return;
      checked++;
      expect(metrics.maxGapDeg, `${name} : trou angulaire`).toBeLessThan(10);
    });
    expect(checked).toBeGreaterThanOrEqual(30);
  });

  /**
   * La MEME garde, mais sur le chemin de PRODUCTION : binaires Horizons réellement committés
   * plutôt que repli képlérien forcé.
   *
   * Sans elle, la garde ci-dessus ne prouve rien de ce que voit l'utilisateur. Elle injecte un
   * fournisseur vide, donc tout corps dont la position vient d'un binaire retourne `null` et
   * se fait **silencieusement sauter** par le `if (!metrics) return`. C'était le cas de la
   * moitié du catalogue.
   *
   * Elle ferme aussi un piège identifié mais non gardé jusqu'ici : la répartition en anomalie
   * excentrique s'active sur la présence d'éléments orbitaux (`_orbitSampleDate`). Un futur
   * corps très excentrique alimenté par un binaire mais SANS jeu d'éléments retomberait donc
   * sur l'échantillonnage uniforme en temps — exactement le défaut Halley. Ici il se verrait,
   * puisqu'on mesure la courbe telle qu'elle est tracée.
   */
  for (const mode of ['educ', 'explo'] as const) {
    it(`ne laisse aucun trou sur les lignes d’orbite réelles (${mode}, binaires Horizons)`, () => {
      const mechanics = makeMechanics(mode, horizonsServiceFromDisk());
      let checked = 0;
      forEachBody(CELESTIAL_CONFIG, ({ name, config }) => {
        if (config.kind === 'skybox' || config.kind === 'star') return;
        const metrics = measure(mechanics, name, config);
        if (!metrics) return;
        checked++;
        expect(metrics.maxGapDeg, `${name} : trou angulaire`).toBeLessThan(10);
        expect(
          metrics.maxSegmentRatio,
          `${name} : segment démesuré`
        ).toBeLessThan(6);
      });
      expect(checked).toBeGreaterThanOrEqual(30);
    });
  }
});

/**
 * Le CORPS est-il sur sa propre ligne ? Deux défauts trouvés au lot 11, quand les corps
 * képlériens ont reçu leur binaire Horizons, et invisibles tant que corps et ligne venaient
 * des mêmes éléments :
 *
 *   - `orbitSampleDate` décalait chaque date de la ligne d'un nombre ENTIER de périodes (son
 *     anomalie moyenne n'était pas ramenée au tour de l'anomalie excentrique résolue) : Halley
 *     en 2026 était à 2e7 km de sa ligne, tracée sur la révolution précédente ;
 *   - près des bords de la couverture, la ligne retombait sur les éléments quand le corps
 *     restait sur son binaire : 1,5e8 km pour Halley en 2099, 1,6e6 km pour Cérès en 1900.
 *
 * Mesuré sur les binaires livrés, aux dates des deux bords et du milieu. Les objets à éléments
 * BARYCENTRIQUES sont exclus à dessein (cf. `OrbitPathBuilder.osculatingLine`).
 */
describe('le corps est sur sa ligne d’orbite', () => {
  const DATES = [
    '1900-06-01',
    '1910-04-20',
    '1986-02-09',
    '2026-01-01',
    '2075-01-01',
    '2099-06-01',
    '2100-10-01',
  ];
  const AU_KM = 149_597_870.7;
  const precise = horizonsServiceFromDisk();

  for (const mode of ['explo', 'educ'] as const) {
    it(`à moins de 1 000 km, héliocentriques non barycentriques (${mode})`, () => {
      const mechanics = makeMechanics(mode, precise);
      const positions = (
        mechanics as unknown as {
          _positions: {
            resolve: (
              n: string,
              c: CelestialBodyConfig,
              d: Date
            ) => THREE.Vector3 | null;
          };
        }
      )._positions;
      const checked = new Set<string>();
      const worst: string[] = [];
      forEachBody(CELESTIAL_CONFIG, ({ name, config, parentName }) => {
        const elements = config.orbitalElements;
        if (parentName !== null || !elements || elements.barycentric) return;
        for (const iso of DATES) {
          const date = new Date(`${iso}T00:00:00Z`);
          const at = precise.getHeliocentricAU(name, date);
          if (!at || !livesAt(config, date)) continue;
          // La ligne d'une orbite ouverte s'arrête à 40 UA : au-delà, le corps est plus loin qu'elle.
          if (elements.eccentricity > 1 && at.length() > OPEN_ORBIT_AU)
            continue;
          const points = mechanics.computeOrbitPoints(name, config, date);
          const bodyAU = positions.resolve(name, config, date);
          expect(points, `${name} ${iso}`).not.toBeNull();
          // La ligne est dans les unités de la scène, le corps en UA : même conversion que
          // `computeOrbitPoints` (linéaire en Explo, √ en Éducatif).
          const body =
            mode === 'explo'
              ? bodyAU!.clone().multiplyScalar(35)
              : bodyAU!
                  .clone()
                  .normalize()
                  .multiplyScalar(Math.sqrt(bodyAU!.length()) * 35);
          const a = new THREE.Vector3();
          const b = new THREE.Vector3();
          const segment = new THREE.Line3();
          const closest = new THREE.Vector3();
          let best = Infinity;
          for (let i = 0; i + 5 < points!.length; i += 3) {
            a.set(points![i], points![i + 1], points![i + 2]);
            b.set(points![i + 3], points![i + 4], points![i + 5]);
            segment.set(a, b).closestPointToPoint(body, true, closest);
            best = Math.min(best, closest.distanceTo(body));
          }
          // En Éducatif la distance radiale est compressée : on compare dans l'espace de la
          // scène, ramené en km à la distance du corps (dérivée de √r : ×2√r).
          const kmPerUnit =
            (mode === 'explo' ? 1 : 2 * Math.sqrt(bodyAU!.length())) *
            (AU_KM / 35);
          const km = best * kmPerUnit;
          checked.add(name);
          // La ligne est en simple précision : loin du Soleil (Hale-Bopp en 1900, au-delà de 150 UA) son arrondi dépasse 1 000 km.
          const rounding = body.length() * 2 ** -23 * kmPerUnit;
          if (km > Math.max(1_000, rounding))
            worst.push(`${name} ${iso} : ${km.toExponential(2)} km`);
        }
      });
      expect(worst).toEqual([]);
      // Les corps qui ont motivé la garde : Halley (période plus longue que la moitié de la
      // couverture) et un astéroïde proche de la Terre.
      expect(checked).toContain('halley');
      expect(checked).toContain('bennu');
      expect(checked.size).toBeGreaterThanOrEqual(10);
    });
  }
});
