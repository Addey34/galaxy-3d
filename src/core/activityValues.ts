/**
 * LES VALEURS D'UN CORRIGÉ, ÉVALUÉES PUIS ÉCRITES (lot 58). Module PUR.
 *
 * Une fiche d'activité déclare ses valeurs (`src/registry/schema/activity.ts`) ; ce module les
 * calcule sur le domaine d'années de la fiche, vérifie ce qu'elles revendiquent, et les écrit dans
 * une langue. Deux refus, et ce sont eux qui empêchent un corrigé faux d'être publié :
 *
 *   - **une précision qui n'est pas tenue** : une mesure de la scène dont l'arrondi déclaré change
 *     d'une année à l'autre du domaine lève, au lieu d'écrire une valeur qui ne vaut que pour une
 *     année. La phrase imprimée vaut donc pour TOUT le domaine qu'elle annonce ;
 *   - **un désaccord** : une mesure qui déclare `agrees` doit tomber, chaque année, à la tolérance
 *     déclarée de la valeur qu'elle illustre (le plus souvent un fait sourcé).
 *
 * Les faits arrivent par un lecteur passé en argument, en degrés : ce module ne connaît pas le
 * catalogue, et un test peut lui en donner un faux pour le falsifier.
 */
import returnedSamples from '@/config/returnedSampleIndex.json';
import { gapOf1769, MEASURED_1769 } from '@/config/sunTransits';
import { auFromGap, AU_KM } from './sunTransits';
import { KILOTON_J, massTonnes, type Fireball } from './fireballs';
import { fallsInBox, type MeteoriteFile } from './meteorites';
import type { ReturnedSample } from './returnedSamples';
import './timeScale';
import { Body, GeoVector } from 'astronomy-engine';
import { INTL_LOCALE, type Locale } from '@/i18n/locales';
import type { ActivityRecord, ActivityValue } from '@/registry/schema/activity';
import {
  apsisFluxGainPercent,
  apsisGapPercent,
  dayLengthHours,
  eventInYear,
  polarDayLatitudeDeg,
  subsolarLatitudeDeg,
} from './activityMeasures';
import { formatDateText } from './dateText';
import { G_SI } from '@/config/factSources';
import {
  centralMassKg,
  planetSeasons,
  retrogradeLoop,
  sunlightRange,
  halfEllipseTripDays,
  synodicDays,
} from './activitySky';
import { escapeSpeedMs } from './labGravityModel';
import { KM_PER_AU } from './ScaleService';
import type { MissionEventSelector } from './missionEvents';
import type { RouteName } from './roverRoutes';
import { apparentWidth, totalitySeconds } from './eclipseStay';

const SAMPLES = returnedSamples.samples as readonly ReturnedSample[];

/** Les faits qu'une activité sait lire. */
export type ActivityFact =
  | 'axialTilt'
  | 'orbitPeriodDays'
  | 'radiusKm'
  | 'distanceAU'
  | 'massKg'
  | 'rotationPeriod';

/**
 * Lit un fait de la fiche d'un corps (degrés pour `axialTilt`, jours pour `orbitPeriodDays`, km pour `radiusKm`, UA pour `distanceAU`, kg
 * pour `massKg`, heures pour `rotationPeriod`) ; `undefined` s'il n'est pas publié.
 */
export type FactReader = (
  body: string,
  fact: ActivityFact
) => number | undefined;

/** Lit l'intervalle (ms UTC) que décrit l'édition `edition` de l'imagerie d'un corps. */
export type EditionReader = (
  body: string,
  edition: number
) => { from: number; to: number } | undefined;

/** Lit ce que le relevé publie d'un événement de mission ; `undefined` s'il est absent ou ambigu. */
export type EventReader = (
  selector: MissionEventSelector
) => { distanceKm: number; speedKmS: number } | undefined;

/** Lit le relevé d'un groupe de taches du Soleil le plus proche d'une date : son instant et son écart au milieu du disque. */
export type SpotReader = (
  group: number,
  at: Date
) => { ms: number; fromCentreDeg: number } | undefined;

/** Lit la boule de feu de cet instant exact dans le relevé livré. */
export type FireballReader = (at: Date) => Fireball | undefined;

/** Lit un trajet au sol dans les routes livrées : sa longueur, et sa durée en minutes ou en jours martiens selon ce que la source dit. */
export type RouteReader = (
  route: RouteName,
  from: string | number,
  to: string | number
) => { metres: number; minutes?: number; sols?: number } | undefined;

/** Lit une comète à une date : distance au Soleil, longueur de queue, vitesse, retard de la queue de gaz, et la vitesse du vent employée. */
export type CometReader = (
  body: string,
  at: Date
) =>
  | {
      sunKm: number;
      lengthKm: number;
      speedKmS: number;
      windKmS: number;
      lagDeg: number;
    }
  | undefined;

/** Lit le rayon (km) où un anneau de Saturne s'arrête après `afterKm`. */
export type RingEdgeReader = (afterKm: number) => number | undefined;

/** Les planètes dont une activité sait suivre la marche. */
const PLANETS: Readonly<Record<string, Body>> = {
  mercury: Body.Mercury,
  venus: Body.Venus,
  earth: Body.Earth,
  mars: Body.Mars,
  jupiter: Body.Jupiter,
  saturn: Body.Saturn,
};

/** Une unité astronomique à la vitesse de la lumière, en secondes. */
const LIGHT_SECONDS_PER_AU = KM_PER_AU / 299_792.458;

export type EvaluatedValue =
  | { kind: 'degrees'; value: number; decimals: number }
  | { kind: 'percent'; value: number; decimals: number }
  /** Un rapport sans unité (deux périodes), écrit à la précision déclarée. */
  | { kind: 'ratio'; value: number; decimals: number }
  /** Un grand nombre, écrit avec ses milliers séparés. */
  | { kind: 'count'; value: number; decimals: number }
  | { kind: 'hours'; value: number }
  /** Une durée courte, en secondes, écrite « 6 min 20 s ». */
  | { kind: 'seconds'; value: number }
  | { kind: 'date'; date: Date }
  /** Un mois et une année : la précision d'une mosaïque, qui décrit des mois de passages. */
  | { kind: 'month'; date: Date };

const years = (record: ActivityRecord): number[] =>
  record.years
    ? Array.from(
        { length: record.years.to - record.years.from + 1 },
        (_, i) => record.years!.from + i
      )
    : [];

/** Une seule valeur à la précision déclarée, ou une erreur qui nomme les années en désaccord. */
function constant(
  name: string,
  perYear: readonly { year: number; value: number }[],
  round: (value: number) => string
): number {
  const rounded = new Set(perYear.map(({ value }) => round(value)));
  if (rounded.size !== 1)
    throw new Error(
      `valeur « ${name} » : la précision déclarée n'est pas tenue sur le domaine (${[...rounded].join(', ')})`
    );
  const sum = perYear.reduce((total, { value }) => total + value, 0);
  return sum / perYear.length;
}

const fixed = (decimals: number) => (value: number) =>
  // `+ 0` efface le zéro négatif : un équinoxe à −0,00004° s'écrit 0,0 et non −0,0.
  (Math.round(value * 10 ** decimals) / 10 ** decimals + 0).toFixed(decimals);
const minutes = (hours: number): string => String(Math.round(hours * 60));

function perYearMeasure(value: ActivityValue, year: number): number {
  switch (value.kind) {
    case 'subsolarLatitude': {
      const latitude = subsolarLatitudeDeg(eventInYear(value.event, year));
      return value.absolute ? Math.abs(latitude) : latitude;
    }
    case 'polarDayLatitude':
      return polarDayLatitudeDeg(eventInYear(value.event, year));
    case 'dayLength':
      return dayLengthHours(
        eventInYear(value.event, year),
        value.latitude,
        value.longitude
      );
    case 'apsisGapPercent':
      return apsisGapPercent(year);
    case 'apsisFluxGainPercent':
      return apsisFluxGainPercent(year);
    default:
      throw new Error(`mesure annuelle inattendue : ${value.kind}`);
  }
}

/** Une grandeur tirée d'un événement relevé : sa vitesse, ou ce que sa distance et le rayon du corps donnent. */
function missionQuantity(
  name: string,
  value: Extract<ActivityValue, { kind: 'missionEvent' }>,
  seen: { distanceKm: number; speedKmS: number },
  readFact: FactReader
): EvaluatedValue {
  const { decimals } = value;
  const closer = KM_PER_AU / seen.distanceKm;
  const radiusKm = (): number => {
    const read = readFact(value.body ?? 'sun', 'radiusKm');
    if (read === undefined || read <= 0)
      throw new Error(
        `valeur « ${name} » : ${value.body}.radiusKm n'est pas publié`
      );
    return read;
  };
  switch (value.quantity) {
    case 'speedKmS':
      return { kind: 'ratio', value: seen.speedKmS, decimals };
    case 'timesCloser':
      return { kind: 'ratio', value: closer, decimals };
    case 'sunlight':
      return { kind: 'ratio', value: closer ** 2, decimals };
    case 'angularDeg':
      return {
        kind: 'degrees',
        value: (2 * Math.asin(radiusKm() / seen.distanceKm) * 180) / Math.PI,
        decimals,
      };
    case 'crossingSeconds':
      return {
        kind: 'ratio',
        value: (2 * radiusKm()) / seen.speedKmS,
        decimals,
      };
    case 'crossingTime':
      return {
        kind: 'hours',
        value: (2 * radiusKm()) / seen.speedKmS / 3600,
      };
  }
}

const roundedTo = (value: number, step: number | undefined): number =>
  step ? Math.round(value / step) * step : value;

function planet(name: string, body: string): Body {
  const found = PLANETS[body];
  if (!found) throw new Error(`valeur « ${name} » : planète ${body} inconnue`);
  return found;
}

/** Ce qu'une activité tire de la masse et du rayon d'un corps. */
function gravityQuantity(
  value: Extract<ActivityValue, { kind: 'gravity' }>,
  need: (body: string, fact: ActivityFact) => number
): EvaluatedValue {
  const { decimals } = value;
  const massKg = need(value.body, 'massKg');
  const radiusM = need(value.body, 'radiusKm') * 1000;
  const gravity = (G_SI * massKg) / radiusM ** 2;
  switch (value.quantity) {
    case 'timesWeakerThanEarth': {
      const earth =
        (G_SI * need('earth', 'massKg')) /
        (need('earth', 'radiusKm') * 1000) ** 2;
      return {
        kind: 'count',
        value: roundedTo(earth / gravity, value.roundTo),
        decimals,
      };
    }
    case 'escapeSpeedMs':
      return {
        kind: 'count',
        value: roundedTo(escapeSpeedMs(massKg, radiusM), value.roundTo),
        decimals,
      };
    // Un saut qui monte de 50 cm ici : la même poussée monte d'autant plus haut que la pesanteur est faible.
    case 'jumpCm':
    case 'jumpSeconds': {
      const height =
        (0.5 * (G_SI * need('earth', 'massKg'))) /
        (need('earth', 'radiusKm') * 1000) ** 2 /
        gravity;
      return {
        kind: 'count',
        value: roundedTo(
          value.quantity === 'jumpCm'
            ? height * 100
            : 2 * Math.sqrt((2 * height) / gravity),
          value.roundTo
        ),
        decimals,
      };
    }
    case 'fallSeconds':
      return {
        kind: 'count',
        value: roundedTo(Math.sqrt(2 / gravity), value.roundTo),
        decimals,
      };
  }
}

/** Le jour d'un corps, d'un midi à l'autre : il tourne sur lui-même pendant qu'il avance autour du Soleil. */
function spinQuantity(
  name: string,
  value: Extract<ActivityValue, { kind: 'spin' }>,
  need: (body: string, fact: ActivityFact) => number
): EvaluatedValue {
  const { decimals } = value;
  const turnDays = need(value.body, 'rotationPeriod') / 24;
  const yearDays = need(value.body, 'orbitPeriodDays');
  const turns = yearDays / turnDays;
  // Au-delà d'un tour par an, le Soleil fait un tour du ciel de moins que les étoiles ; à un tour par an, il ne bouge plus.
  if (turns <= 1)
    throw new Error(
      `valeur « ${name} » : ${value.body} tourne moins d'une fois par année`
    );
  switch (value.quantity) {
    case 'turnsPerYear':
      return { kind: 'ratio', value: turns, decimals };
    case 'solarDayYears':
      return { kind: 'ratio', value: 1 / (turns - 1), decimals };
    case 'solarDays':
      return { kind: 'count', value: yearDays / (turns - 1), decimals };
    case 'solarDayTime':
      return { kind: 'hours', value: (yearDays / (turns - 1)) * 24 };
  }
}

/** Ce qu'une activité tire d'une éclipse de Soleil datée. */
function eclipseQuantity(
  name: string,
  value: Extract<ActivityValue, { kind: 'solarEclipse' }>
): EvaluatedValue {
  const at = new Date(value.at);
  if (!value.place)
    return {
      kind: 'degrees',
      value: apparentWidth(
        value.quantity === 'moonWidthDeg' ? 'moon' : 'sun',
        at
      ).degrees,
      decimals: value.decimals,
    };
  const seconds = totalitySeconds(
    at,
    value.place.latitude,
    value.place.longitude,
    value.quantity === 'totality'
  );
  if (seconds <= 0)
    throw new Error(`valeur « ${name} » : ce lieu est hors de l'ombre`);
  return { kind: 'seconds', value: roundedTo(seconds, value.roundTo) };
}

/**
 * Toutes les valeurs d'une fiche, évaluées et vérifiées. Lève sur un fait absent, une précision
 * non tenue ou un désaccord.
 */
export function evaluateActivityValues(
  record: ActivityRecord,
  readFact: FactReader,
  readEdition: EditionReader,
  readEvent: EventReader = () => undefined,
  readSpot: SpotReader = () => undefined,
  readComet: CometReader = () => undefined,
  readRingEdge: RingEdgeReader = () => undefined,
  readFireball: FireballReader = () => undefined,
  readRoute: RouteReader = () => undefined,
  meteorites?: Pick<MeteoriteFile, 'falls' | 'until'>
): Record<string, EvaluatedValue> {
  const out: Record<string, EvaluatedValue> = {};
  const span = years(record);
  const perYear: Record<string, { year: number; value: number }[]> = {};
  const needFor =
    (name: string) =>
    (body: string, fact: ActivityFact): number => {
      const read = readFact(body, fact);
      if (read === undefined || read <= 0)
        throw new Error(
          `valeur « ${name} » : ${body}.${fact} n'est pas publié`
        );
      return read;
    };

  for (const [name, value] of Object.entries(record.values)) {
    switch (value.kind) {
      case 'fact': {
        const fact = readFact(value.body, value.fact);
        if (fact === undefined)
          throw new Error(
            `valeur « ${name} » : ${value.body}.${value.fact} n'est pas publié`
          );
        out[name] = {
          kind: value.fact === 'axialTilt' ? 'degrees' : 'ratio',
          value: value.form === 'complement90' ? 90 - fact : fact,
          decimals: value.decimals,
        };
        break;
      }
      case 'factRatio': {
        const outer = readFact(value.outer, value.fact);
        const inner = readFact(value.inner, value.fact);
        for (const [body, read] of [
          [value.outer, outer],
          [value.inner, inner],
        ] as const)
          if (read === undefined || read <= 0)
            throw new Error(
              `valeur « ${name} » : ${body}.${value.fact} n'est pas publié`
            );
        out[name] = {
          kind: 'ratio',
          value: (outer! / inner!) ** (value.power ?? 1),
          decimals: value.decimals,
        };
        break;
      }
      case 'gravity':
        out[name] = gravityQuantity(value, needFor(name));
        break;
      case 'spin':
        out[name] = spinQuantity(name, value, needFor(name));
        break;
      case 'solarEclipse':
        out[name] = eclipseQuantity(name, value);
        break;
      case 'orbitRadius': {
        const gm = G_SI * needFor(name)(value.body, 'massKg');
        const hours = value.resonance
          ? (needFor(name)(value.resonance.moon, 'orbitPeriodDays') * 24) /
            value.resonance.turns
          : value.periodHours!;
        const seconds = hours * 3600;
        out[name] = {
          kind: 'count',
          value: roundedTo(
            Math.cbrt(gm * (seconds / (2 * Math.PI)) ** 2) / 1000,
            value.roundTo
          ),
          decimals: value.decimals,
        };
        break;
      }
      case 'missionEvent': {
        const { craft, event, body, occurrence } = value;
        const seen = readEvent({
          craft,
          event,
          ...(body === undefined ? {} : { body }),
          ...(occurrence === undefined ? {} : { occurrence }),
        });
        if (!seen)
          throw new Error(
            `valeur « ${name} » : ${craft} ${event} ${body ?? ''} n'est pas un événement relevé et unique`
          );
        out[name] = missionQuantity(name, value, seen, readFact);
        break;
      }
      case 'lightTime': {
        const distanceAU = readFact(value.body, 'distanceAU');
        if (distanceAU === undefined || distanceAU <= 0)
          throw new Error(
            `valeur « ${name} » : ${value.body}.distanceAU n'est pas publié`
          );
        out[name] = {
          kind: 'hours',
          value:
            (distanceAU *
              LIGHT_SECONDS_PER_AU *
              (value.trip === 'return' ? 2 : 1)) /
            3600,
        };
        break;
      }
      case 'angularSize': {
        const radiusKm = readFact(value.body, 'radiusKm');
        const distanceAU = readFact(value.distanceOf, 'distanceAU');
        if (radiusKm === undefined || radiusKm <= 0)
          throw new Error(
            `valeur « ${name} » : ${value.body}.radiusKm n'est pas publié`
          );
        if (distanceAU === undefined || distanceAU <= 0)
          throw new Error(
            `valeur « ${name} » : ${value.distanceOf}.distanceAU n'est pas publié`
          );
        out[name] = {
          kind: 'degrees',
          value:
            (2 * Math.atan(radiusKm / (distanceAU * KM_PER_AU)) * 180) /
            Math.PI,
          decimals: value.decimals,
        };
        break;
      }
      case 'transit1769': {
        const { quantity, which, atMillionKm } = value;
        const { vardo, tahiti } = MEASURED_1769[which];
        const exact =
          quantity === 'gap'
            ? atMillionKm === undefined
              ? vardo - tahiti
              : gapOf1769(which)(atMillionKm * 1e6)
            : (quantity === 'millionKm'
                ? auFromGap(gapOf1769(which), vardo - tahiti)
                : AU_KM) / 1e6;
        out[name] =
          quantity === 'gap'
            ? { kind: 'seconds', value: exact }
            : { kind: 'count', value: Math.round(exact), decimals: 0 };
        break;
      }
      case 'fireball': {
        const ball = readFireball(new Date(value.at));
        const mass = ball && massTonnes(ball);
        if (!ball || !mass || !ball.speedKmS)
          throw new Error(
            `valeur « ${name} » : pas de boule de feu mesurée le ${value.at}`
          );
        const { quantity, densityKgM3, roundTo, decimals } = value;
        if ((quantity === 'widthM') !== (densityKgM3 !== undefined))
          throw new Error(
            `valeur « ${name} » : une largeur se calcule avec une masse volumique, et rien d'autre`
          );
        const exact = {
          energyKt: ball.energyKt,
          speedKmS: ball.speedKmS,
          timesTnt: (ball.speedKmS * 1000) ** 2 / 2 / (KILOTON_J / 1e6),
          massTonnes: mass,
          widthM: Math.cbrt((6 * mass * 1000) / (densityKgM3 ?? 1) / Math.PI),
        }[quantity];
        out[name] = {
          // Des milliers de tonnes : le nombre se lit par groupes de trois chiffres.
          kind: 'count',
          value: roundedTo(exact, roundTo),
          decimals,
        };
        break;
      }
      case 'route': {
        const leg = readRoute(value.route, value.from, value.to);
        const { quantity, roundTo, decimals } = value;
        const km = leg ? leg.metres / 1000 : NaN;
        const minutes = leg?.minutes ?? NaN;
        const sols = leg?.sols ?? NaN;
        const exact = {
          metres: km * 1000,
          minutes,
          sols,
          kmPerHour: (km / minutes) * 60,
          minutesPerKm: minutes / km,
          solsPerKm: sols / km,
        }[quantity];
        if (!Number.isFinite(exact))
          throw new Error(
            `valeur « ${name} » : ${value.route} n'a pas de ${quantity} de ${value.from} à ${value.to}`
          );
        out[name] = {
          kind: 'count',
          value: roundedTo(exact, roundTo),
          decimals,
        };
        break;
      }
      case 'meteorites': {
        if (!meteorites)
          throw new Error(
            `valeur « ${name} » : catalogue des météorites absent`
          );
        const { box, than, quantity, fromYear, untilYear, roundTo, decimals } =
          value;
        const radiusKm = needFor(name)('earth', 'radiusKm');
        const areaOf = (b: typeof box): number =>
          ((Math.PI / 180) *
            radiusKm ** 2 *
            (b.east - b.west) *
            (Math.sin((b.north * Math.PI) / 180) -
              Math.sin((b.south * Math.PI) / 180))) /
          1e6;
        const fallsOf = (b: typeof box): number =>
          fallsInBox(meteorites.falls, b, fromYear, untilYear);
        const density = fallsOf(box) / areaOf(box);
        const [endYear, endMonth] = meteorites.until.split('-').map(Number);
        const exact = {
          falls: fallsOf(box),
          areaMkm2: areaOf(box),
          perMkm2: density,
          timesDenser: than ? density / (fallsOf(than) / areaOf(than)) : NaN,
          worldwidePerYear:
            (density * 4 * Math.PI * radiusKm ** 2) /
            1e6 /
            (endYear! + endMonth! / 12 - (fromYear ?? NaN)),
        }[quantity];
        if (!Number.isFinite(exact))
          throw new Error(`valeur « ${name} » : ${quantity} incomplet`);
        out[name] = {
          kind: 'count',
          value: roundedTo(exact, roundTo),
          decimals,
        };
        break;
      }
      case 'sample': {
        const { quantity, roundTo, decimals } = value;
        const weigh = (id: string): number => {
          const sample = SAMPLES.find((s) => s.id === id);
          if (sample?.amount.kind !== 'grams')
            throw new Error(`valeur « ${name} » : ${id} n'a pas été pesé`);
          return sample.amount.value;
        };
        const grams = value.missions.reduce((sum, id) => sum + weigh(id), 0);
        const exact = {
          grams,
          kilograms: grams / 1000,
          barMm: grams / (value.gramsPerMm ?? NaN),
          timesHeavier: grams / (value.than ? weigh(value.than) : NaN),
        }[quantity];
        if (!Number.isFinite(exact))
          throw new Error(`valeur « ${name} » : ${quantity} incomplet`);
        out[name] = {
          kind: 'count',
          value: roundedTo(exact, roundTo),
          decimals,
        };
        break;
      }
      case 'spotDrift': {
        const [first, last] = [value.from, value.to].map((at) =>
          readSpot(value.group, new Date(at))
        );
        if (!first || !last || last.ms <= first.ms)
          throw new Error(
            `valeur « ${name} » : le groupe ${value.group} n'est pas relevé à ces dates`
          );
        // Au degré entier, la finesse du relevé : l'élève additionne les deux angles qu'il a lus et doit tomber juste.
        const [start, end] = [first, last].map((s) =>
          Math.round(s.fromCentreDeg)
        ) as [number, number];
        const moved = end - start;
        const turn = (360 / moved) * ((last.ms - first.ms) / 86_400_000);
        const year = needFor(name)('earth', 'orbitPeriodDays');
        const { quantity, decimals } = value;
        out[name] = {
          kind: quantity.endsWith('Deg') ? 'degrees' : 'ratio',
          value: {
            startDeg: Math.abs(start),
            endDeg: Math.abs(end),
            movedDeg: moved,
            turnDays: turn,
            // La Terre avance dans le même sens pendant ce temps : le tour devant les étoiles est plus court.
            starTurnDays: 1 / (1 / turn + 1 / year),
          }[quantity],
          decimals,
        };
        break;
      }
      case 'synodic': {
        const need = needFor(name);
        const inner = need(value.inner, 'orbitPeriodDays');
        const outer = need(value.outer, 'orbitPeriodDays');
        const days = synodicDays(inner, outer);
        if (value.quantity === 'dailyDelay') {
          out[name] = { kind: 'hours', value: 24 / days };
          break;
        }
        const trip = halfEllipseTripDays(inner, outer);
        const swept = (360 * trip) / outer;
        out[name] = {
          kind: 'count',
          value: {
            days,
            tripDays: trip,
            sweptDegrees: swept,
            aheadDegrees: 180 - swept,
          }[value.quantity],
          decimals: value.decimals,
        };
        break;
      }
      case 'centralMass': {
        const need = needFor(name);
        out[name] = {
          kind: 'count',
          value:
            centralMassKg(
              need(value.moon, 'distanceAU'),
              need(value.moon, 'orbitPeriodDays')
            ) / need('earth', 'massKg'),
          decimals: value.decimals,
        };
        break;
      }
      case 'retrograde': {
        const loop = retrogradeLoop(
          planet(name, value.body),
          new Date(value.opposition)
        );
        out[name] =
          value.quantity === 'start' || value.quantity === 'end'
            ? { kind: 'date', date: loop[value.quantity] }
            : value.quantity === 'days'
              ? { kind: 'count', value: loop.days, decimals: value.decimals }
              : {
                  kind: 'degrees',
                  value: loop.degrees,
                  decimals: value.decimals,
                };
        break;
      }
      case 'earthDistance': {
        const body = planet(name, value.body);
        const kmAt = (at: string): number => {
          const v = GeoVector(body, new Date(at), false);
          return Math.hypot(v.x, v.y, v.z) * KM_PER_AU;
        };
        const km = kmAt(value.at) - (value.since ? kmAt(value.since) : 0);
        const seconds = (km / KM_PER_AU) * LIGHT_SECONDS_PER_AU;
        out[name] = {
          kind: 'count',
          value: { millionKm: km / 1e6, minutes: seconds / 60, seconds }[
            value.quantity
          ],
          decimals: value.decimals,
        };
        break;
      }
      case 'sunlightRange':
        out[name] = {
          kind: 'ratio',
          value: sunlightRange(
            planet(name, value.body),
            needFor(name)(value.body, 'orbitPeriodDays')
          ),
          decimals: value.decimals,
        };
        break;
      case 'planetSeason':
        out[name] = {
          kind: 'count',
          value: planetSeasons(
            planet(name, value.body),
            new Date(value.after),
            needFor(name)(value.body, 'orbitPeriodDays')
          )[value.season].days,
          decimals: value.decimals,
        };
        break;
      case 'comet': {
        const seen = readComet(value.body, new Date(value.at));
        if (!seen)
          throw new Error(
            `valeur « ${name} » : pas de position de ${value.body} à cette date`
          );
        const { decimals } = value;
        out[name] =
          value.quantity === 'lagDeg'
            ? { kind: 'degrees', value: seen.lagDeg, decimals }
            : {
                kind: 'count',
                value: {
                  sunMillionKm: seen.sunKm / 1e6,
                  lengthMillionKm: seen.lengthKm / 1e6,
                  speedKmS: seen.speedKmS,
                  windDays: seen.lengthKm / seen.windKmS / 86_400,
                }[value.quantity],
                decimals,
              };
        break;
      }
      case 'ringEdge': {
        const edge = readRingEdge(value.afterKm);
        if (edge === undefined)
          throw new Error(
            `valeur « ${name} » : aucun bord d'anneau après ${value.afterKm} km`
          );
        out[name] = {
          kind: 'count',
          value: roundedTo(edge, value.roundTo),
          decimals: value.decimals,
        };
        break;
      }
      case 'imageryEdition': {
        const interval = readEdition(value.body, value.edition);
        if (!interval)
          throw new Error(
            `valeur « ${name} » : ${value.body} n'a pas d'édition ${value.edition}`
          );
        out[name] = {
          kind: 'month',
          date: new Date(value.bound === 'from' ? interval.from : interval.to),
        };
        break;
      }
      case 'apsisDate': {
        const dates = span.map((year) => eventInYear(value.event, year));
        // Comparées au JOUR DE L'ANNÉE, pas à l'instant : « le plus précoce » est une date de
        // calendrier, celle qu'une fiche imprimée peut annoncer pour toutes les années.
        const dayOfYear = (d: Date): number =>
          d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1);
        const sorted = [...dates].sort((a, b) => dayOfYear(a) - dayOfYear(b));
        out[name] = {
          kind: 'date',
          date: value.bound === 'earliest' ? sorted[0]! : sorted.at(-1)!,
        };
        break;
      }
      default: {
        const measured = span.map((year) => ({
          year,
          value: perYearMeasure(value, year),
        }));
        perYear[name] = measured;
        if (value.kind === 'dayLength')
          out[name] = {
            kind: 'hours',
            value: constant(name, measured, minutes),
          };
        else
          out[name] = {
            kind:
              value.kind === 'apsisGapPercent' ||
              value.kind === 'apsisFluxGainPercent'
                ? 'percent'
                : 'degrees',
            value: constant(name, measured, fixed(value.decimals)),
            decimals: value.decimals,
          };
      }
    }
  }

  for (const [name, value] of Object.entries(record.values)) {
    if (!('agrees' in value) || value.agrees === undefined) continue;
    const reference = out[value.agrees.value];
    if (!reference || !('value' in reference))
      throw new Error(`valeur « ${name} » : référence d'accord non numérique`);
    for (const { year, value: measured } of perYear[name] ?? []) {
      const gap = Math.abs(measured - reference.value);
      if (gap > value.agrees.tolerance)
        throw new Error(
          `valeur « ${name} » en ${year} : ${measured} s'écarte de « ${value.agrees.value} » (${reference.value}) de ${gap}, au-delà de ${value.agrees.tolerance}`
        );
    }
  }
  return out;
}

const DECIMAL: Record<Locale, string> = {
  en: '.',
  fr: ',',
  es: ',',
  'pt-BR': ',',
};

/**
 * Une valeur écrite dans une langue. Les degrés et les pour cent n'ont pas d'unité ici : le
 * texte de la fiche écrit « {inclinaison}° » ou « {ecart} % », parce que l'espace devant le signe
 * pour cent est une convention de langue que la fiche tient déjà.
 */
function formatActivityValue(value: EvaluatedValue, locale: Locale): string {
  switch (value.kind) {
    case 'degrees':
    case 'percent':
    case 'ratio':
      return fixed(value.decimals)(value.value).replace('.', DECIMAL[locale]);
    case 'count': {
      const [whole, rest] = fixed(value.decimals)(value.value).split('.');
      // Quatre chiffres se lisent sans séparateur, comme partout dans les fiches.
      const grouped =
        whole!.length < 5
          ? whole!
          : whole!.replace(/\B(?=(\d{3})+$)/g, locale === 'en' ? ',' : ' ');
      return rest ? `${grouped}${DECIMAL[locale]}${rest}` : grouped;
    }
    case 'hours': {
      const total = Math.round(value.value * 60);
      // Moins d'une heure : « 43 min », jamais « 0 h 43 min ».
      if (total < 60) return `${total} min`;
      return `${Math.floor(total / 60)} h ${String(total % 60).padStart(2, '0')} min`;
    }
    case 'seconds': {
      const total = Math.round(value.value);
      return `${Math.floor(total / 60)} min ${String(total % 60).padStart(2, '0')} s`;
    }
    case 'month':
      return formatDateText(
        value.date,
        { month: 'long', year: 'numeric', timeZone: 'UTC' },
        locale,
        INTL_LOCALE[locale]
      );
    case 'date':
      // Par la règle de l'ordinal du dépôt : « 1er juillet » en français, jamais « 1 juillet ».
      return formatDateText(
        value.date,
        { day: 'numeric', month: 'long', timeZone: 'UTC' },
        locale,
        INTL_LOCALE[locale]
      );
  }
}

/** Remplit les emplacements `{nom}` d'un texte ; lève sur un emplacement sans valeur. */
export function fillSlots(
  text: string,
  values: Readonly<Record<string, EvaluatedValue>>,
  locale: Locale
): string {
  return text.replace(/\{([^{}]*)\}/g, (_, name: string) => {
    const value = values[name];
    if (!value) throw new Error(`emplacement « {${name}} » sans valeur`);
    return formatActivityValue(value, locale);
  });
}
