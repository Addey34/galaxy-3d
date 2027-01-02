/**
 * PLUS LOURD ICI, PLUS LÉGER LÀ, SUR LE GLOBE (lot 78) : la carte de la pesanteur (`components/celestial/GravityShell`) et ce que marque la
 * balance à l'endroit choisi.
 *
 * Partagée par la fiche (`ui/gravityBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import { GravityShell } from '@/components/celestial/GravityShell';
import {
  GRAVITY_WORLDS,
  gramsAt,
  PERSON_KG,
  type GravityFile,
  type GravityMap,
  type GravityPlaceId,
  type GravityWorld,
} from '@/core/gravityMap';
import { convertMassKg, getUnitSystem } from '@/core/units';
import { intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import {
  createGlobeMarks,
  type GlobeEnvironment,
  type GlobeMarks,
  takeGlobe,
} from './globeMarks';
import { greyBytes } from './greyImage';
import type { DivePlace } from './placeDive';

const DATA = '/assets/gravity';
const GRAMS_PER_OUNCE = 28.349523125;
/** Le monde entier : sa face, et ce qu'on voit d'un coup, en km. */
const WHOLE: Record<GravityWorld, { lat: number; lon: number; km: number }> = {
  moon: { lat: 8, lon: 12, km: 1900 },
  mars: { lat: 5, lon: -100, km: 3600 },
};
const PLACE_KM: Record<GravityWorld, number> = { moon: 620, mars: 1000 };

export interface GravitySpot {
  lat: number;
  lon: number;
  /** Un lieu raconté, ou un endroit touché. */
  id: GravityPlaceId | null;
}
export interface GravityLayer {
  /** Lit la carte de ce monde, une seule fois ; rejette si elle n'est pas venue. */
  load(world: GravityWorld): Promise<GravityMap>;
  show(map: GravityMap, spot: GravitySpot | null): void;
  hide(): void;
  /** Le monde dont la carte est montrée. */
  shown(): GravityWorld | null;
  spot(): GravitySpot | null;
}

export const isGravityWorld = (name: string | null): name is GravityWorld =>
  GRAVITY_WORLDS.some((world) => world === name);

/** Ce que marque la balance : « 70,13 kg ». */
export function scaleText(grams: number): string {
  const { value, unit } = convertMassKg(PERSON_KG + grams / 1000);
  return `${value.toLocaleString(intlLocale(), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}\u00a0${unit}`;
}
/** Un écart, sans signe ou avec : « +130 g », à la dizaine. */
export function gramsText(grams: number, signed = false): string {
  const imperial = getUnitSystem() === 'imperial';
  const value = imperial
    ? Math.round((grams / GRAMS_PER_OUNCE) * 10) / 10
    : Math.round(grams / 10) * 10;
  return `${value
    .toLocaleString(intlLocale(), {
      signDisplay: signed ? 'exceptZero' : 'never',
    })
    .replace('-', '−')}\u00a0${imperial ? 'oz' : 'g'}`;
}
export const gravitySpotName = (id: GravityPlaceId | null): string =>
  t(id ? `gravity.place.${id}` : 'moonheat.place.touched');

export const gravitySpot = (
  { file }: GravityMap,
  id: string | undefined
): GravitySpot | null => file.places.find((place) => place.id === id) ?? null;

export const gravityDive = (
  world: GravityWorld,
  spot: GravitySpot | null
): DivePlace => ({
  body: world,
  name: '',
  lat: spot?.lat ?? WHOLE[world].lat,
  lon: spot?.lon ?? WHOLE[world].lon,
  diameterKm: spot ? PLACE_KM[world] : WHOLE[world].km,
  unmarked: true,
});

let shared: GravityLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function gravityLayer(env: GlobeEnvironment): GravityLayer {
  return (shared ??= create(env));
}

function create(env: GlobeEnvironment): GravityLayer {
  let marks: GlobeMarks | null = null;
  const shells = new Map<GravityWorld, GravityShell>();
  const readings = new Map<GravityWorld, Promise<GravityMap>>();
  let view: { map: GravityMap; spot: GravitySpot | null } | null = null;
  let inked = false;

  env.onFrame(() => {
    const world =
      view && env.target() === view.map.world ? view.map.world : null;
    for (const [name, { mesh }] of shells) mesh.visible = name === world;
    if (!marks) return;
    const spot = world && view!.spot;
    if (spot || inked) marks.begin();
    inked = !!spot;
    if (!spot) return;
    marks.aim(env.body(world)!);
    const at = marks.at(spot.lat, spot.lon);
    if (!at) return;
    marks.disc(at, 9, '#ffffff', true);
    marks.disc(at, 2.5, '#ffffff');
    marks.plate(
      t('gravity.plate', {
        place: gravitySpotName(spot.id),
        weight: scaleText(gramsAt(view!.map, spot.lat, spot.lon)),
      }),
      at.x,
      at.y - 28
    );
  });

  const layer: GravityLayer = {
    load(world) {
      const known = readings.get(world);
      if (known) return known;
      const read = async (name: string): Promise<Response> => {
        const answer = await fetch(`${DATA}/${name}`);
        if (!answer.ok) throw new Error(`pesanteur : ${answer.status}`);
        return answer;
      };
      const reading = Promise.all([
        read('index.json').then(
          (answer) => answer.json() as Promise<GravityFile>
        ),
        read(`${world}.webp`).then((answer) => answer.blob()),
        loadDeferredMessages(),
      ]).then(async ([{ worlds, retrieved }, image]) => ({
        world,
        file: worlds[world],
        retrieved,
        bytes: await greyBytes(image, worlds[world]),
      }));
      readings.set(world, reading);
      // Une carte qui n'est pas venue se redemande à la fois suivante.
      reading.catch(() => readings.delete(world));
      return reading;
    },
    show(map, spot) {
      takeGlobe(layer);
      const globe = env.body(map.world);
      if (!globe) return;
      view = { map, spot };
      if (!shells.has(map.world))
        shells.set(map.world, new GravityShell(globe, map, DATA_OVERLAY_ORDER));
      marks ??= createGlobeMarks('gravity-overlay', env.camera);
      marks.canvas.hidden = false;
      marks.canvas.dataset['world'] = map.world;
      marks.canvas.dataset['place'] = spot ? (spot.id ?? 'touched') : '';
    },
    hide() {
      view = null;
      for (const { mesh } of shells.values()) mesh.visible = false;
      if (marks) marks.canvas.hidden = true;
    },
    shown: () => view?.map.world ?? null,
    spot: () => view?.spot ?? null,
  };
  return layer;
}
