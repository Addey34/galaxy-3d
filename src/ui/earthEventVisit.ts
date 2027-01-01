/**
 * ALLER À UN ÉVÉNEMENT TERRESTRE depuis la liste du panneau : la date de l'événement, lecture figée, puis la Terre et une plongée au-dessus
 * du lieu une fois la date APPLIQUÉE et le vol fini. Les noms et les mesures s'écrivent ici aussi, pour la liste et pour la carte.
 */
import type { PublicAPI } from '@/SolarSystemApp';
import { DAY_MS } from '@/core/temporal';
import type { EarthEvent } from '@/core/earthEvents';
import { massTonnes } from '@/core/fireballs';
import { meteoriteMass, type Meteorite } from '@/core/meteorites';
import { createStaleGuard } from '@/core/staleGuard';
import { convertDistanceKm } from '@/core/units';
import { formatIsoDay } from '@/core/dateText';
import { getAnnouncer } from './announcer';
import { getLocale, intlLocale, t } from '@/i18n';
import { requestPlaceDive, type DivePlace } from './placeDive';

/** Ce que l'aller demande au reste de l'interface. */
export interface EarthEventActions {
  pause(): void;
  selectBody(name: string): void;
  getSelectedBody(): string | null;
  sync(): void;
}

/** Largeur de terrain cadrée, km : assez pour reconnaître la région et voir arriver une boule de feu. */
const FRAME_KM = 900;
/** Une météorite : son lieu est publié à la minute d'arc, soit deux kilomètres. */
const METEORITE_FRAME_KM = 40;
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

/** Les mesures d'une boule de feu ou d'une météorite, celles que la source donne ; vide pour les autres événements. */
export function eventMeasures(event: EarthEvent): string {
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
  diameterKm: event.meteorite ? METEORITE_FRAME_KM : FRAME_KM,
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
    // Une météorite reste où elle est tombée : la date de la scène ne bouge pas.
    if (!event.meteorite) {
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
    const off = api.animationSystem.onFrame(() => {
      if (!guard.isCurrent(token) || actions.getSelectedBody() !== 'earth')
        return off();
      if (om.pendingJumpDate !== null || api.cameraSystem.isFlying) return;
      off();
      requestPlaceDive(eventPlace(event));
    });
  };
}
