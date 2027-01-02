/**
 * LE CHAUD ET LE FROID SUR LA LUNE (lot 73) : la carte est une coque (`components/celestial/MoonHeatShell`), le lieu choisi et sa température
 * sont peints à plat.
 *
 * Partagée par la fiche (`ui/moonHeatBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import { moonNoonLongitude } from '@/config/moonHour';
import { MoonHeatShell } from '@/components/celestial/MoonHeatShell';
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import {
  celsius,
  heatAt,
  isHeatPlace,
  moonHour,
  type HeatPlaceId,
  type MoonHeat,
  type MoonHeatFile,
} from '@/core/moonHeat';
import { convertTemperatureC, getUnitSystem } from '@/core/units';
import { intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import {
  createGlobeMarks,
  type GlobeEnvironment,
  type GlobeMarks,
} from './globeMarks';
import type { DivePlace } from './placeDive';

export const HEAT_WORLD = 'moon';
const DATA = '/assets/moon-heat';
/** Au-dessus des carreaux des calottes polaires, qui se dessinent à 40 et leur niveau (`surface/PolarCap`) : ils perçaient la carte aux pôles. */
const HEAT_ORDER = DATA_OVERLAY_ORDER + 40;
/** La Lune entière, en km. */
const WORLD_FRAME_KM = 4600;
const TOUCHED_FRAME_KM = 1500;
/** Vers où regarder la Lune entière : l'après-midi et la nuit qui la suit, le coucher du Soleil entre les deux. */
const AFTER_NOON_DEG = 65;

export interface HeatSpot {
  lat: number;
  lon: number;
  /** Un lieu raconté, ou un endroit touché. */
  id: HeatPlaceId | null;
}
export interface HeatEnvironment extends GlobeEnvironment {
  now(): Date;
  /** Remet l'image au centre de l'écran. */
  recentre(): void;
}
export interface MoonHeatLayer {
  /** Lit la carte, une seule fois ; rejette si elle n'est pas venue. */
  load(): Promise<MoonHeat>;
  show(heat: MoonHeat, spot: HeatSpot | null): void;
  /** D'où regarder. `raised` : le globe un peu plus haut, pour que la légende d'une visite ne le couvre pas. */
  dive(heat: MoonHeat, spot: HeatSpot | null, raised?: boolean): DivePlace;
  hide(): void;
  isShown(): boolean;
  spot(): HeatSpot | null;
  /** L'heure du lieu choisi à la date de la scène ; `null` tant que la Lune n'est pas là. */
  hour(): number | null;
}

/** « −178 °C », au degré. */
export function heatText(kelvin: number): string {
  const { value, unit } = convertTemperatureC(celsius(kelvin));
  return `${Math.round(value).toLocaleString(intlLocale()).replace('-', '−')}\u00a0${unit}`;
}
/** Un écart de température, sans signe. */
export const heatGapText = (kelvins: number): string => {
  const imperial = getUnitSystem() === 'imperial';
  return `${Math.round(imperial ? kelvins * 1.8 : kelvins).toLocaleString(
    intlLocale()
  )}\u00a0${imperial ? '°F' : '°C'}`;
};
export const heatSpotName = (id: HeatPlaceId | null): string =>
  t(id ? `moonheat.place.${id}` : 'moonheat.place.touched');

let shared: MoonHeatLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function moonHeatLayer(env: HeatEnvironment): MoonHeatLayer {
  return (shared ??= create(env));
}

/** Les octets d'une image en gris, relus tels qu'ils ont été écrits. */
async function bytesOf(blob: Blob, file: MoonHeatFile): Promise<Uint8Array> {
  const image = await createImageBitmap(blob, {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  });
  const { width, height } = image;
  if (width !== file.columns || height !== file.rows * file.steps)
    throw new Error('température : image inattendue');
  const canvas = document.createElement('canvas');
  const ground = new Uint8Array(width * height);
  // Par heure : une image de 4 320 lignes dépasse ce qu'un téléphone accepte de peindre d'un coup.
  canvas.width = width;
  canvas.height = file.rows;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  let sum = 0;
  for (let step = 0; step < file.steps; step++) {
    ctx.drawImage(image, 0, -step * file.rows);
    const { data } = ctx.getImageData(0, 0, width, file.rows);
    const from = step * width * file.rows;
    for (let i = 0; i < width * file.rows; i++)
      sum += ground[from + i] = data[i * 4]!;
  }
  image.close();
  if (Math.abs(sum / ground.length - file.mean) > 1)
    throw new Error('température : ce navigateur brouille les images relues');
  return ground;
}

function create(env: HeatEnvironment): MoonHeatLayer {
  let marks: GlobeMarks | null = null;
  let shell: MoonHeatShell | null = null;
  let reading: Promise<MoonHeat> | null = null;
  let heat: MoonHeat | null = null;
  let spot: HeatSpot | null = null;
  let sunLon: number | null = null;
  let inked = false;
  let moved = false;

  /** La minute de la dernière lecture : le Soleil y avance de moins d'un centième de degré. */
  let readAt = NaN;
  const followSun = (): void => {
    const minute = Math.floor(env.now().getTime() / 60_000);
    if (minute === readAt) return;
    readAt = minute;
    sunLon = moonNoonLongitude(env.now());
  };

  env.onFrame(() => {
    const globe =
      heat && env.target() === HEAT_WORLD ? env.body(HEAT_WORLD) : undefined;
    if (globe) followSun();
    if (shell) {
      shell.mesh.visible = !!globe && sunLon !== null;
      if (sunLon !== null) shell.setSun(sunLon);
    }
    if (!marks) return;
    const { begin, canvas, ctx, aim, at, disc, plate } = marks;
    if (!globe || !ctx || sunLon === null) {
      if (inked) begin();
      inked = false;
      canvas.dataset['heat'] = '';
      return;
    }
    begin();
    inked = true;
    aim(globe);
    canvas.dataset['heat'] = 'map';
    const shown = spot ?? { lat: 0, lon: sunLon, id: null };
    const kelvin = heatAt(
      heat!,
      shown.lat,
      shown.lon,
      moonHour(shown.lon, sunLon)
    );
    const place = at(shown.lat, shown.lon);
    canvas.dataset['celsius'] = String(Math.round(celsius(kelvin)));
    if (!place) return;
    disc(place, 9, '#ffffff', true);
    disc(place, 2.5, '#ffffff');
    plate(
      t('moonheat.plate', {
        place: spot ? heatSpotName(spot.id) : t('moonheat.noon'),
        heat: heatText(kelvin),
      }),
      place.x,
      place.y - 28
    );
  });

  return {
    load() {
      if (reading) return reading;
      const read = async (name: string): Promise<Response> => {
        const answer = await fetch(`${DATA}/${name}`);
        if (!answer.ok) throw new Error(`température : ${answer.status}`);
        return answer;
      };
      reading = Promise.all([
        read('index.json').then(
          (answer) => answer.json() as Promise<MoonHeatFile>
        ),
        read('hours.bin').then((answer) => answer.arrayBuffer()),
        read('ground.webp').then((answer) => answer.blob()),
        loadDeferredMessages(),
      ]).then(async ([file, hours, image]) => {
        if (hours.byteLength !== file.rows * file.quarters * 2)
          throw new Error('température : journée tronquée');
        return {
          file,
          hours: new Uint16Array(hours),
          ground: await bytesOf(image, file),
        };
      });
      // Une carte qui n'est pas venue se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    show(next, place) {
      const globe = env.body(HEAT_WORLD);
      if (!globe) return;
      heat = next;
      spot = place;
      shell ??= new MoonHeatShell(globe, next, HEAT_ORDER);
      marks ??= createGlobeMarks('moon-heat-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    dive({ file }, place, raised = false) {
      moved = raised;
      followSun();
      const frameKm = file.places.find(({ id }) => id === place?.id)?.frameKm;
      return {
        body: HEAT_WORLD,
        name: '',
        lat: place?.lat ?? 0,
        lon: place?.lon ?? (sunLon ?? 0) + AFTER_NOON_DEG,
        diameterKm: frameKm ?? (place ? TOUCHED_FRAME_KM : WORLD_FRAME_KM),
        unmarked: true,
        ...(raised
          ? { lensShift: [0, -Math.round(window.innerHeight * 0.13)] as const }
          : {}),
      };
    },
    hide() {
      if (moved) env.recentre();
      moved = false;
      heat = null;
      spot = null;
      if (shell) shell.mesh.visible = false;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => heat !== null,
    spot: () => spot,
    hour: () => (spot && sunLon !== null ? moonHour(spot.lon, sunLon) : null),
  };
}

export const spotOf = (
  { places }: MoonHeatFile,
  view: string
): HeatSpot | null => {
  const place = isHeatPlace(view)
    ? places.find(({ id }) => id === view)
    : undefined;
  return place ? { lat: place.lat, lon: place.lon, id: place.id } : null;
};
