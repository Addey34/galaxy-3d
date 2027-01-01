/**
 * ALLER À UN ÉVÉNEMENT TERRESTRE depuis la liste du panneau : la date de l'événement, lecture figée, puis la Terre et une plongée au-dessus
 * du lieu une fois la date APPLIQUÉE et le vol fini. Les noms et les mesures s'écrivent ici aussi, pour la liste et pour la carte.
 */
import type { PublicAPI } from '@/SolarSystemApp';
import { DAY_MS } from '@/core/temporal';
import type { EarthEvent } from '@/core/earthEvents';
import { massTonnes } from '@/core/fireballs';
import { meteoriteMass, type Meteorite } from '@/core/meteorites';
import type { Crater, CraterAge } from '@/core/impactCraters';
import { createStaleGuard } from '@/core/staleGuard';
import { convertDistanceKm } from '@/core/units';
import { formatIsoDay } from '@/core/dateText';
import { getAnnouncer } from './announcer';
import { getLocale, intlLocale, t } from '@/i18n';
import { requestPlaceDive, type DivePlace } from './placeDive';
import { waitForMorning } from './placeDaylight';

/** Ce que l'aller demande au reste de l'interface. */
export interface EarthEventActions {
  pause(): void;
  selectBody(name: string): void;
  getSelectedBody(): string | null;
  sync(): void;
  showStones(stone: string): void;
}

/** Largeur de terrain cadrée, km : assez pour reconnaître la région et voir arriver une boule de feu. */
const FRAME_KM = 900;
/** Une météorite : son lieu est publié à la minute d'arc, soit deux kilomètres. */
const METEORITE_FRAME_KM = 40;
/** Le plus serré des cadrages d'un cratère : le sol est photographié à dix mètres près. */
const CRATER_MIN_FRAME_KM = 1;
/** Celui d'un petit cratère dont le lieu est arrondi à deux kilomètres : il est quelque part dans la vue. */
const COARSE_FRAME_KM = 5;
/** Au-delà d'un séisme, sa minute : la source l'exclurait si la fenêtre finissait à la seconde même. */
const AFTER_MS = 60_000;

const format = (value: number, digits = 3): string =>
  new Intl.NumberFormat(intlLocale(), {
    maximumSignificantDigits: digits,
  }).format(value);

/** Le nom d'un événement : l'énergie d'une boule de feu s'écrit avec la virgule ou le point de la langue. */
export function eventName(event: EarthEvent): string {
  return event.fireball ? `${format(event.fireball.energyKt)} kt` : event.label;
}

/** « 37 kg · pierre · vue tomber », et le monde d'où elle vient quand on le sait. */
function meteoriteFacts(m: Meteorite): string {
  return [
    m.grams === null
      ? t('earthEvents.meteorites.unweighed')
      : meteoriteMass(m.grams, format),
    m.matter && t(`earthEvents.meteorites.${m.matter}`),
    t(`earthEvents.meteorites.${m.seen ? 'seen' : 'found'}`),
    m.origin && t(`earthEvents.meteorites.${m.origin}`),
  ]
    .filter(Boolean)
    .join(' · ');
}

/** « 100 km », « 20 à 40 km », « 45 m ». */
export function craterWidth({ lowKm, highKm }: Crater): string {
  const small = highKm < 1;
  const of = (km: number): { value: number; unit: string } =>
    small ? { value: km * 1000, unit: 'm' } : convertDistanceKm(km);
  const { value, unit } = of(highKm);
  const low = lowKm < highKm ? format(of(lowKm).value) : null;
  return low
    ? t('earthEvents.craters.range', { low, high: `${format(value)} ${unit}` })
    : `${format(value)} ${unit}`;
}

/** « 216 millions », « 56 300 » : au-dessous du million, le nombre s'écrit en entier. */
const yearCount = (years: number): string =>
  new Intl.NumberFormat(intlLocale(), {
    maximumSignificantDigits: 3,
    ...(years >= 1e6 ? { notation: 'compact', compactDisplay: 'long' } : {}),
  }).format(years);
const yearText = (years: number): string =>
  t(
    years >= 1e6
      ? 'earthEvents.craters.manyYears'
      : 'earthEvents.craters.years',
    { count: yearCount(years) }
  );

function craterAgeText({ kind, low, high, doubtful }: CraterAge): string {
  const age = yearText((kind === 'about' || kind === 'over' ? low : high)!);
  const text =
    kind === 'between'
      ? t('earthEvents.craters.between', { low: yearCount(low!), age })
      : t(`earthEvents.craters.${kind}`, { age });
  return doubtful ? `${text} ${t('earthEvents.craters.doubtful')}` : text;
}

/** Les mesures d'une boule de feu, d'une météorite ou d'un cratère, celles que la source donne ; vide pour les autres événements. */
export function eventMeasures(event: EarthEvent): string {
  if (event.crater)
    return [
      craterAgeText(event.crater.age),
      event.crater.rock && t(`earthEvents.craters.${event.crater.rock}`),
      event.crater.coarse && t('earthEvents.craters.coarse'),
    ]
      .filter(Boolean)
      .join(' · ');
  if (event.meteorite) return meteoriteFacts(event.meteorite);
  const ball = event.fireball;
  if (!ball) return '';
  const parts: string[] = [];
  if (ball.altitudeKm !== null) {
    const { value, unit } = convertDistanceKm(ball.altitudeKm);
    parts.push(
      t('earthEvents.fireballs.altitude', {
        altitude: `${format(value)} ${unit}`,
      })
    );
  }
  if (ball.speedKmS !== null)
    parts.push(
      t('earthEvents.fireballs.speed', { speed: format(ball.speedKmS) })
    );
  const mass = massTonnes(ball);
  if (mass !== null)
    parts.push(t('earthEvents.fireballs.mass', { mass: format(mass, 2) }));
  return parts.join(' · ');
}

/** Où plonger pour voir un événement. */
export const eventPlace = (event: EarthEvent): DivePlace => ({
  body: 'earth',
  name: eventName(event),
  lat: event.latitudeDeg,
  lon: event.longitudeDeg,
  diameterKm: event.crater
    ? Math.max(
        event.crater.highKm,
        event.crater.coarse ? COARSE_FRAME_KM : CRATER_MIN_FRAME_KM
      )
    : event.meteorite
      ? METEORITE_FRAME_KM
      : FRAME_KM,
  unmarked: true,
});

export function createEarthEventVisit(
  api: PublicAPI,
  actions: EarthEventActions
): (event: EarthEvent) => void {
  const guard = createStaleGuard();
  const om = api.orbitalMechanics;
  return (event) => {
    const token = guard.issue();
    actions.pause();
    // Une météorite reste où elle est tombée, un cratère aussi : la date de la scène ne bouge pas, sauf de quelques heures pour qu'il
    // fasse jour au-dessus du cratère.
    if (!event.meteorite && !event.crater) {
      const at = event.product.validTime.from + (event.fireball ? 0 : AFTER_MS);
      om.addTimeOffset((at - om.simulationDate.getTime()) / DAY_MS);
      getAnnouncer().announce(
        t('a11y.dateChanged', {
          date: formatIsoDay(
            new Date(at).toISOString().slice(0, 10),
            getLocale(),
            intlLocale()
          ),
        })
      );
    }
    actions.selectBody('earth');
    actions.sync();
    let dawn = !event.crater;
    let settling = 0;
    const off = api.animationSystem.onFrame(() => {
      if (!guard.isCurrent(token) || actions.getSelectedBody() !== 'earth')
        return off();
      if (om.pendingJumpDate !== null || api.cameraSystem.isFlying) return;
      // Le globe ne tourne à la nouvelle heure qu'aux images suivantes.
      if (settling > 0) return void settling--;
      const wait = dawn
        ? 0
        : waitForMorning(api, 'earth', event.latitudeDeg, event.longitudeDeg);
      dawn = true;
      if (wait) {
        settling = 3;
        om.addTimeOffset(wait);
        return actions.sync();
      }
      off();
      requestPlaceDive(eventPlace(event));
    });
  };
}
