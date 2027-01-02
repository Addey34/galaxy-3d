/**
 * LES OCÉANS QUI SE VIDENT, SUR LE GLOBE (lot 82) : la carte des fonds (`components/celestial/OceanFloorShell`), le niveau qui descend, et le nom
 * de ce qui apparaît. Le calcul est `core/oceanFloor`.
 *
 * Partagée par la fiche (`ui/oceanFloorBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import {
  OCEAN_FLOOR_LIFT,
  OceanFloorShell,
} from '@/components/celestial/OceanFloorShell';
import {
  between,
  depthAt,
  oceanPlace,
  type OceanFloorFile,
  type OceanPlace,
  type OceanView,
} from '@/core/oceanFloor';
import { t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import { prefersReducedMotion } from '@/utils/reducedMotion';
import {
  createGlobeMarks,
  takeGlobe,
  type GlobeEnvironment,
  type GlobeMarks,
} from './globeMarks';
import { greyBytes } from './greyImage';
import { metresName } from './heightText';
import type { DivePlace } from './placeDive';

/** Pour la fiche, qui montre les mêmes couleurs sans emporter la coque avec elle. */
export { FLOOR_INKS } from '@/components/celestial/OceanFloorShell';

export const OCEAN_WORLD = 'earth';
const DATA = '/assets/ocean-floor';
/** Les images se relisent par bandes : un téléphone refuse un canevas trop grand. */
const BANDS = 4;
/** Le temps que met la mer à se vider tout entière, ms ; un trajet plus court prend moins. */
const WHOLE_MS = 12_000;
const LEAST_MS = 1500;

export interface OceanFloorLayer {
  /** Lit les deux cartes, une seule fois ; rejette si elles ne sont pas venues. */
  load(): Promise<OceanFloorFile>;
  /** La carte, à ce niveau ; `place` : ce qu'on y nomme. */
  show(
    file: OceanFloorFile,
    metres: number,
    options?: { place?: OceanPlace; above?: boolean }
  ): void;
  /** La mer descend, ou remonte, jusque-là. `asked` : on l'a demandé d'un bouton, le mouvement se voit même quand ils sont réduits. */
  drain(metres: number, asked?: boolean): void;
  hold(): void;
  seek(metres: number): void;
  /** La profondeur d'un endroit ; `null` à terre. */
  depthAt(lat: number, lon: number): number | null;
  /** Écrit la profondeur de cet endroit. */
  mark(spot: { lat: number; lon: number } | null): void;
  hide(): void;
  isShown(): boolean;
  isMoving(): boolean;
  metres(): number;
}

/** « Mer à 3 000 m plus bas ». */
export function levelText(metres: number): string {
  return metres < 1
    ? t('ocean.level.today')
    : t('ocean.level', { height: metresName(roundMetres(metres)) });
}
/** Une case fait 9 km : deux chiffres suffisent. */
export const roundMetres = (metres: number): number =>
  Number(metres.toPrecision(2));

const namedText = (id: OceanView, { deepestM }: OceanFloorFile): string => {
  switch (id) {
    case 'atlantic':
      return t('ocean.named.atlantic');
    case 'zealandia':
      return 'Zealandia';
    case 'hawaii':
      return 'Mauna Kea';
    case 'mariana':
      return `Challenger Deep · ${metresName(deepestM)}`;
    default:
      return '';
  }
};

/** Ce qu'on met en face ; `over` : la fiche couvre le tiers droit d'un grand écran, la légende d'une visite le bas. */
export function oceanDive(id: OceanView, over: 'card' | 'caption'): DivePlace {
  const { lat, lon, frameKm } = oceanPlace(id)!;
  const wide = window.innerWidth > 900;
  const turn = frameKm / 111;
  const shrink = Math.cos((lat * Math.PI) / 180);
  return {
    body: OCEAN_WORLD,
    name: '',
    lat: lat - (over === 'caption' ? turn * 0.2 : wide ? 0 : -turn * 0.35),
    lon: lon + (over === 'card' && wide ? (turn * 0.45) / shrink : 0),
    diameterKm: frameKm,
    unmarked: true,
  };
}

let shared: OceanFloorLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function oceanFloorLayer(env: GlobeEnvironment): OceanFloorLayer {
  return (shared ??= create(env));
}

function create(env: GlobeEnvironment): OceanFloorLayer {
  let marks: GlobeMarks | null = null;
  let shell: OceanFloorShell | null = null;
  let file: OceanFloorFile | null = null;
  let depth: Uint8Array | null = null;
  let shade: Uint8Array | null = null;
  let reading: Promise<OceanFloorFile> | null = null;
  let shown = false;
  let above = false;
  let inked = false;
  let place: OceanPlace | undefined;
  let spot: { lat: number; lon: number } | null = null;
  let level = 0;
  let moving: { from: number; to: number; at: number; ms: number } | null =
    null;

  const advance = (): void => {
    if (!moving) return;
    const share = (performance.now() - moving.at) / moving.ms;
    level = between(moving.from, moving.to, share);
    if (share >= 1) {
      level = moving.to;
      moving = null;
    }
  };

  const paint = (): void => {
    const { begin, aim, at, disc, plate, ctx, canvas } = marks!;
    begin();
    inked = true;
    canvas.dataset['metres'] = String(Math.round(level));
    if (!ctx) return;
    aim(env.body(OCEAN_WORLD)!);
    if (above) {
      // En visite, juste au-dessus de la légende : le haut de l'écran porte les crédits de l'imagerie.
      const card = document
        .querySelector('.stour-card')
        ?.getBoundingClientRect();
      if (card?.height)
        plate(levelText(level), window.innerWidth / 2, card.top - 22);
    }
    if (place?.named) {
      const here = at(...place.named, 0, OCEAN_FLOOR_LIFT);
      if (here) {
        disc(here, 5, '#ffd24a');
        plate(namedText(place.id, file!), here.x, here.y - 22);
      }
    }
    if (spot) {
      const here = at(spot.lat, spot.lon, 0, OCEAN_FLOOR_LIFT);
      const metres = depthAt(file!, depth!, spot.lat, spot.lon);
      if (here && metres !== null) {
        disc(here, 5, '#ffffff');
        plate(metresName(roundMetres(metres)), here.x, here.y - 22);
      }
    }
  };

  env.onFrame(() => {
    if (!marks) return;
    const globe =
      shown && env.target() === OCEAN_WORLD ? env.body(OCEAN_WORLD) : undefined;
    if (shell) shell.mesh.visible = !!globe;
    if (globe) {
      advance();
      shell?.setLevel(level);
      paint();
    } else if (inked) {
      marks.begin();
      inked = false;
    }
  });

  const answer = async (name: string): Promise<Response> => {
    const got = await fetch(`${DATA}/${name}`);
    if (!got.ok) throw new Error(`fonds des mers : ${name}, ${got.status}`);
    return got;
  };
  const load = (): Promise<OceanFloorFile> => {
    if (reading) return reading;
    const image = (name: string): Promise<Blob> =>
      answer(name).then((got) => got.blob());
    reading = Promise.all([
      answer('index.json').then((got) => got.json() as Promise<OceanFloorFile>),
      image('depth.webp'),
      image('shade.webp'),
      loadDeferredMessages(),
    ]).then(async ([read, depths, shades]) => {
      const { columns, rows, means } = read;
      const grid = { columns, rows: rows / BANDS, count: BANDS };
      depth = await greyBytes(depths, { ...grid, mean: means[0] });
      shade = await greyBytes(shades, { ...grid, mean: means[1] });
      return read;
    });
    // Un fichier qui n'est pas venu se redemande à la fois suivante.
    reading.catch(() => (reading = null));
    return reading;
  };

  const layer: OceanFloorLayer = {
    load,
    show(next, metres, options = {}) {
      takeGlobe(layer);
      file = next;
      shown = true;
      level = metres;
      moving = null;
      place = options.place;
      above = options.above ?? false;
      spot = null;
      const globe = env.body(OCEAN_WORLD);
      if (!globe) return;
      shell ??= new OceanFloorShell(
        globe,
        next,
        depth!,
        shade!,
        DATA_OVERLAY_ORDER
      );
      marks ??= createGlobeMarks('ocean-floor-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    drain(metres, asked = false) {
      const way = Math.abs(Math.sqrt(metres) - Math.sqrt(level));
      moving = {
        from: level,
        to: metres,
        at: performance.now(),
        ms:
          prefersReducedMotion() && !asked
            ? 1
            : Math.max(
                LEAST_MS,
                (way / Math.sqrt(file?.scaleM ?? 1)) * WHOLE_MS
              ),
      };
    },
    seek(metres) {
      level = metres;
      moving = null;
    },
    hold() {
      moving = null;
    },
    depthAt: (lat, lon) => file && depth && depthAt(file, depth, lat, lon),
    mark(next) {
      spot = next;
      if (next) place = undefined;
    },
    hide() {
      shown = false;
      moving = null;
      spot = null;
      if (shell) shell.mesh.visible = false;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => shown,
    isMoving: () => moving !== null,
    metres: () => level,
  };
  return layer;
}
