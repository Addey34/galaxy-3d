/**
 * LES ÉRUPTIONS DU JOUR SUR LE SOLEIL (lot 60). Couche d'instrument 2D : un repère à l'endroit d'où chacune est partie, et une lueur sur celle
 * qui a lieu à l'heure de la scène. La taille d'une éruption n'est pas publiée : le repère dit sa force, pas sa largeur.
 *
 * Partagée par la fiche (`ui/sunFlaresBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import { iauLongitudeToSceneLongitude } from '@/core/gazetteer';
import {
  decodeFlares,
  flareClass,
  flareMarkPx,
  flaresOn,
  isFlaring,
  strongestFlares,
  X_CLASS,
  type FlareFile,
  type SunFlare,
} from '@/core/sunFlares';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import {
  createGlobeMarks,
  type GlobeEnvironment,
  type GlobeMarks,
  type Spot,
} from './globeMarks';
import type { OverlayText } from './instrumentCanvas';

export const FLARE_STAR = 'sun';
/** Sur le disque orangé du Soleil, seuls le blanc et le bleu se détachent. */
const M_INK = '#bfe3ff';
const X_INK = '#ffffff';
/** Une lueur : en cours, elle bat. */
const GLOW = '140, 215, 255';
/** Plus près que cela, deux éruptions viennent du même endroit pour l'œil. */
const SAME_PLACE_PX = 18;
/** Depuis la Terre on voit le Soleil jusqu'à 90° du centre ; depuis la vue proche de la fiche, jusqu'à 78°. */
const RIM_DEG = 12;

export interface FlareRecord {
  file: FlareFile;
  flares: readonly SunFlare[];
}

export interface FlareLayer {
  /** Lit le relevé, une seule fois ; rejette s'il n'est pas venu. */
  load(): Promise<FlareRecord>;
  /** Dessine celles du jour de la scène ; `picked` est entourée et nommée. */
  show(record: FlareRecord, picked?: SunFlare | null): void;
  hide(): void;
  isShown(): boolean;
}

/** Ce que la couche demande à la scène, en plus d'un globe : l'heure. */
export interface FlareEnvironment extends GlobeEnvironment {
  now(): Date;
}

/** La plus forte de celles qui ont lieu à cette heure. */
export const flareNow = (
  { flares }: FlareRecord,
  date: Date
): SunFlare | null =>
  strongestFlares(
    flaresOn(flares, date).filter((flare) => isFlaring(flare, date.getTime())),
    1
  )[0] ?? null;

let shared: FlareLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function flareLayer(env: FlareEnvironment): FlareLayer {
  return (shared ??= create(env));
}

function create(env: FlareEnvironment): FlareLayer {
  let marks: GlobeMarks | null = null;
  let reading: Promise<FlareRecord> | null = null;
  let record: FlareRecord | null = null;
  let picked: SunFlare | null = null;
  let inked = false;
  let day = Number.NaN;
  let today: SunFlare[] = [];

  /** Autour de l'anneau, jamais dessus : la tache reste visible. */
  const glow = ({ x, y }: Spot, inner: number): void => {
    const ctx = marks?.ctx;
    if (!ctx) return;
    const radius = inner * 3;
    const halo = ctx.createRadialGradient(x, y, inner, x, y, radius);
    halo.addColorStop(0, `rgba(${GLOW}, 0.95)`);
    halo.addColorStop(0.3, `rgba(${GLOW}, 0.4)`);
    halo.addColorStop(1, `rgba(${GLOW}, 0)`);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.arc(x, y, inner, 0, Math.PI * 2, true);
    ctx.fill();
  };

  env.onFrame(() => {
    if (!marks) return;
    const { begin, canvas, ctx, aim, at, disc, plate, room, write } = marks;
    const object =
      record && env.target() === FLARE_STAR ? env.body(FLARE_STAR) : undefined;
    if (!record || !object || !ctx) {
      if (inked) begin();
      inked = false;
      canvas.dataset['flares'] = '0';
      return;
    }
    begin();
    inked = true;
    aim(object);
    const now = env.now();
    const number = Math.floor(now.getTime() / 86_400_000);
    if (number !== day) {
      day = number;
      today = flaresOn(record.flares, now);
    }
    const seen = today.flatMap((flare) => {
      if (flare.lon === undefined || flare.lat === undefined) return [];
      const spot = at(
        flare.lat,
        iauLongitudeToSceneLongitude(flare.lon),
        RIM_DEG
      );
      return spot ? [{ flare, spot }] : [];
    });
    // Un groupe de taches en lance souvent dix dans la journée : un seul anneau par endroit, vide, pour que la tache reste visible.
    const places: (typeof seen)[] = [];
    for (const one of [...seen].sort(
      (a, b) =>
        Number(b.flare === picked) - Number(a.flare === picked) ||
        b.flare.size - a.flare.size
    )) {
      const near = places.find(
        ([first]) =>
          Math.hypot(first!.spot.x - one.spot.x, first!.spot.y - one.spot.y) <
          SAME_PLACE_PX
      );
      if (near) near.push(one);
      else places.push([one]);
    }
    const texts: OverlayText[] = [];
    let named = '';
    for (const place of places) {
      const { flare, spot } = place[0]!;
      const radius = flareMarkPx(flare) + 6;
      if (place.some(({ flare: each }) => isFlaring(each, now.getTime())))
        glow(spot, radius);
      disc(spot, radius, flare.size >= X_CLASS ? X_INK : M_INK, true);
      const name =
        place.length > 1
          ? `${flareClass(flare)} +${place.length - 1}`
          : flareClass(flare);
      if (flare === picked) {
        named = flareClass(flare);
        plate(named, spot.x, spot.y - radius - 16);
      } else texts.push([name, spot.x, spot.y - radius - 4, X_INK]);
    }
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 4;
    canvas.dataset['names'] = [named, ...write(texts, room)]
      .filter(Boolean)
      .join(' | ');
    ctx.shadowBlur = 0;
    canvas.dataset['flares'] = String(seen.length);
  });

  return {
    load() {
      if (reading) return reading;
      reading = Promise.all([
        fetch('/assets/sun/flares.json'),
        loadDeferredMessages(),
      ]).then(async ([answer]) => {
        if (!answer.ok) throw new Error(`flares : ${answer.status}`);
        const file = (await answer.json()) as FlareFile;
        return { file, flares: decodeFlares(file) };
      });
      // Un relevé qui n'est pas venu se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    show(next, pick = null) {
      record = next;
      picked = pick;
      marks ??= createGlobeMarks('flares-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    hide() {
      record = null;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => record !== null,
  };
}
