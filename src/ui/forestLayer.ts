/**
 * LES FORÊTS PERDUES, SUR LE GLOBE (lot 87) : la carte des causes, toutes ou une seule, et l'endroit touché. Le calcul est `core/forestLoss`.
 *
 * Partagée par la fiche (`ui/forestBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import { FOREST_LIFT, ForestShell } from '@/components/celestial/ForestShell';
import {
  causeAt,
  cellAt,
  forestPlace,
  type ForestCause,
  type ForestFile,
  type ForestGroup,
  type ForestPlace,
  type ForestView,
} from '@/core/forestLoss';
import { intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import { IS_MOBILE } from '@/config/engine';
import {
  createGlobeMarks,
  freeDive,
  takeGlobe,
  type GlobeEnvironment,
  type GlobeMarks,
} from './globeMarks';
import { greyBytes } from './greyImage';
import type { DivePlace } from './placeDive';

export const FOREST_WORLD = 'earth';
const DATA = '/assets/forest-loss';
/** Les pays, au même endroit que pour les lumières de la nuit. */
const LANDS = '/assets/night-lights/lands.webp';

export interface ForestSpot {
  readonly lat: number;
  readonly lon: number;
  readonly cause: ForestCause | null;
  readonly country: string | null;
}
export interface ForestLayer {
  /** Lit les nombres et la carte, une seule fois ; rejette s'ils ne sont pas venus. */
  load(): Promise<ForestFile>;
  /** `only` : une seule cause ; `null` : toutes. `view` : l'endroit raconté, dont le pays s'écrit sur la carte. */
  show(file: ForestFile, only?: ForestGroup | null, view?: ForestView): void;
  /** Ce qu'il y a là ; écrit la cause sur le globe. */
  touch(lat: number, lon: number): ForestSpot;
  hide(): void;
  isShown(): boolean;
  only(): ForestGroup | null;
}

export const countryName = (code: string): string =>
  new Intl.DisplayNames(intlLocale(), { type: 'region' }).of(code) ?? code;

export const forestDive = (
  id: ForestView,
  over: 'card' | 'caption'
): DivePlace => freeDive(FOREST_WORLD, forestPlace(id)!, over);

let shared: ForestLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function forestLayer(env: GlobeEnvironment): ForestLayer {
  return (shared ??= create(env));
}

function create(env: GlobeEnvironment): ForestLayer {
  let marks: GlobeMarks | null = null;
  let shell: ForestShell | null = null;
  let file: ForestFile | null = null;
  let bytes: Uint8Array | null = null;
  let lands: Uint8Array | null = null;
  let reading: Promise<ForestFile> | null = null;
  let shown = false;
  let inked = false;
  let only: ForestGroup | null = null;
  let spot: ForestSpot | null = null;
  /** Loin de l'équateur, le nord n'est pas toujours en haut : sans son nom, la Suède ne se reconnaît pas. */
  let named: ForestPlace | null = null;
  // Une carte graphique qui ne tient pas la grande en reçoit la moitié.
  const grid = (read: ForestFile): ForestFile['maps'][number] =>
    read.maps[IS_MOBILE ? 1 : 0]!;

  const answer = async (url: string): Promise<Response> => {
    const got = await fetch(url);
    if (!got.ok) throw new Error(`forêts : ${url}, ${got.status}`);
    return got;
  };

  env.onFrame(() => {
    if (!marks || !shell) return;
    const globe =
      shown && env.target() === FOREST_WORLD
        ? env.body(FOREST_WORLD)
        : undefined;
    shell.mesh.visible = !!globe;
    if (!globe) {
      if (inked) marks.begin();
      inked = false;
      return;
    }
    shell.setSea(globe.oceanMap());
    marks.begin();
    inked = true;
    marks.canvas.dataset['only'] = only ?? 'all';
    marks.aim(globe);
    const middle =
      named && !spot && marks.at(named.lat, named.lon, 0, FOREST_LIFT);
    if (middle) marks.plate(countryName(named!.country!), middle.x, middle.y);
    if (!spot) return;
    const here = marks.at(spot.lat, spot.lon, 0, FOREST_LIFT);
    if (!here) return;
    marks.disc(here, 9, '#ffffff', true);
    marks.disc(here, 2.5, '#ffffff');
    if (spot.cause)
      marks.plate(t(`forest.cause.${spot.cause}`), here.x, here.y - 26);
  });

  const layer: ForestLayer = {
    load() {
      if (reading) return reading;
      reading = Promise.all([
        answer(`${DATA}/index.json`).then(
          (got) => got.json() as Promise<ForestFile>
        ),
        answer(LANDS).then((got) => got.blob()),
        loadDeferredMessages(),
      ]).then(async ([read, blob]) => {
        const map = grid(read);
        const image = await answer(`${DATA}/${map.name}`);
        bytes = await greyBytes(await image.blob(), map);
        // Sans les pays, il reste la carte et le monde.
        lands = await greyBytes(blob, read.lands).catch(() => null);
        return read;
      });
      // Une carte qui n'est pas venue se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    show(next, wanted = null, view) {
      takeGlobe(layer);
      const globe = env.body(FOREST_WORLD);
      if (!globe || !bytes) return;
      file = next;
      shown = true;
      only = wanted;
      spot = null;
      const place = view && forestPlace(view);
      named = place?.country ? place : null;
      const { columns, rows, count } = grid(next);
      shell ??= new ForestShell(
        globe,
        {
          columns,
          rows: rows * count,
          bytes,
          levels: next.levels,
          north: next.north,
          south: next.south,
        },
        DATA_OVERLAY_ORDER
      );
      shell.setOnly(wanted);
      marks ??= createGlobeMarks('forest-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    touch(lat, lon) {
      const cause =
        file && bytes ? causeAt(file, grid(file), bytes, lat, lon) : null;
      const cell = file && lands && cellAt(file.lands, file.lands, lat, lon);
      const code = cell
        ? lands![cell.row * file!.lands.columns + cell.column]!
        : 0;
      spot = { lat, lon, cause, country: file?.countries[code - 1] ?? null };
      return spot;
    },
    hide() {
      shown = false;
      spot = null;
      if (shell) shell.mesh.visible = false;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => shown,
    only: () => only,
  };
  return layer;
}
