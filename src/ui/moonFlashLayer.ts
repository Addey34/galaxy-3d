/**
 * LES ÉCLAIRS D'IMPACT SUR LE GLOBE DE LA LUNE (lot 62). Couche d'instrument 2D : des repères, jamais un éclair dessiné dans la scène. Un point
 * par éclair, un cercle vide autour de chaque cratère neuf, pour qu'on voie la photo à l'intérieur ; seule la face tournée vers nous est
 * dessinée.
 *
 * Partagée par la fiche (`ui/moonFlashesBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import {
  flashAt,
  flashDotPx,
  moonMark,
  type MoonFlash,
  type MoonFlashFile,
  type MoonMark,
  type NewMoonCrater,
} from '@/core/moonFlashes';
import { getLocale, intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import { formatIsoDay } from '@/core/dateText';
import {
  createGlobeMarks,
  type GlobeEnvironment,
  type GlobeMarks,
  type Spot,
} from './globeMarks';
import type { DivePlace } from './placeDive';

export const FLASH_WORLD = 'moon';
const INK = '#ffd98a';
const SHOWER_INK = '#7fd0ff';
const CRATER_INK = '#ffffff';
/** Ce qu'on cadre autour d'un éclair, km : sa place n'est connue qu'à 15 km près, on montre la région. */
const FLASH_FRAME_KM = 90;
/** Le rayon du globe à l'écran, pixels, à partir duquel les points ont leur taille entière. */
const FULL_SIZE_PX = 260;
/** L'éclat de l'éclair du moment, pixels. */
const GLOW_PX = 16;
const MOON_RADIUS_M = 1_737_400;
const MOON_M_PER_DEG = (MOON_RADIUS_M * Math.PI) / 180;

export interface MoonFlashLayer {
  /** Lit le relevé, une seule fois ; rejette s'il n'est pas venu. */
  load(): Promise<MoonFlashFile>;
  /** Allume la couche, et entoure ce lieu s'il est donné. */
  show(file: MoonFlashFile, picked?: MoonMark | null): void;
  hide(): void;
  isShown(): boolean;
}

export const flashDay = (iso: string): string =>
  formatIsoDay(iso.slice(0, 10), getLocale(), intlLocale());

export const flashSeconds = (seconds: number): string =>
  seconds.toLocaleString(intlLocale(), { maximumFractionDigits: 2 });

/** Le nom d'un éclair : son jour et son heure, en temps universel. */
export const flashName = ({ at }: MoonFlash): string =>
  `${flashDay(at)}, ${at.slice(11, 16)} UTC`;

export const craterName = ({ id, name }: NewMoonCrater): string =>
  name ??
  t(
    id === 'march-2013'
      ? 'flashes.crater.march-2013'
      : 'flashes.crater.september-2013'
  );

export const markName = (mark: MoonMark): string =>
  mark.kind === 'crater' ? craterName(mark.crater) : flashName(mark.flash);

/** Où plonger pour voir ce lieu : un cratère avec ses éclaboussures, ou la région d'un éclair. */
export function flashPlace(mark: MoonMark): DivePlace {
  const { lat, lon } = mark.kind === 'crater' ? mark.crater : mark.flash;
  return {
    body: FLASH_WORLD,
    name: markName(mark),
    lat,
    lon,
    diameterKm:
      mark.kind === 'crater'
        ? Math.max(0.16, mark.crater.metres / 250)
        : FLASH_FRAME_KM,
    unmarked: true,
  };
}

export { moonMark as pickMark };

let shared: MoonFlashLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function moonFlashLayer(env: GlobeEnvironment): MoonFlashLayer {
  return (shared ??= create(env));
}

function create(env: GlobeEnvironment): MoonFlashLayer {
  let marks: GlobeMarks | null = null;
  let reading: Promise<MoonFlashFile> | null = null;
  let file: MoonFlashFile | null = null;
  let picked: MoonMark | null = null;
  let inked = false;

  env.onFrame(() => {
    if (!marks) return;
    const { begin, canvas, ctx, aim, at, disc, plate } = marks;
    const object =
      file && env.target() === FLASH_WORLD ? env.body(FLASH_WORLD) : undefined;
    if (!file || !object || !ctx) {
      if (inked) begin();
      inked = false;
      canvas.dataset['flashes'] = '0';
      return;
    }
    begin();
    inked = true;
    aim(object);
    const scale = Math.max(0.4, Math.min(1, marks.radiusPx() / FULL_SIZE_PX));
    const pickedFlash = picked?.kind === 'flash' ? picked.flash : null;
    const withCrater = new Set(file.craters.map(({ flash }) => flash));
    let seen = 0;
    for (const flash of file.flashes) {
      // L'éclair d'un cratère retrouvé a sa vraie place : le cercle du cratère.
      if (withCrater.has(flash.id) || flash === pickedFlash) continue;
      const spot = at(flash.lat, flash.lon);
      if (!spot) continue;
      seen++;
      disc(spot, flashDotPx(flash) * scale, flash.shower ? SHOWER_INK : INK);
    }
    const ring = (crater: NewMoonCrater): { spot: Spot; r: number } | null => {
      const lift = crater.groundMetres / MOON_RADIUS_M;
      const spot = at(crater.lat, crater.lon, 0, lift);
      if (!spot) return null;
      // De près, le cercle suit le bord du cratère, sans jamais le couvrir.
      const edge = at(
        crater.lat + crater.metres / MOON_M_PER_DEG,
        crater.lon,
        0,
        lift
      );
      const reach = edge ? Math.hypot(edge.x - spot.x, edge.y - spot.y) : 0;
      return { spot, r: Math.max(9 * scale, reach) };
    };
    for (const crater of file.craters) {
      const place = ring(crater);
      if (place) disc(place.spot, place.r, CRATER_INK, true);
    }
    let name = '';
    const live = env.now && flashAt(file, env.now().getTime());
    if (live) {
      const dug = file.craters.find(({ flash }) => flash === live.id);
      const spot = at(dug?.lat ?? live.lat, dug?.lon ?? live.lon);
      if (spot) {
        const glow = ctx.createRadialGradient(
          spot.x,
          spot.y,
          0,
          spot.x,
          spot.y,
          GLOW_PX
        );
        glow.addColorStop(0, '#ffffff');
        glow.addColorStop(0.25, 'rgba(255, 255, 255, 0.9)');
        glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(spot.x, spot.y, GLOW_PX, 0, Math.PI * 2);
        ctx.fill();
        if (!picked) {
          name = flashName(live);
          plate(name, spot.x, spot.y - GLOW_PX - 12);
        }
      }
    }
    canvas.dataset['live'] = live?.id ?? '';
    if (picked) {
      const place =
        picked.kind === 'crater'
          ? ring(picked.crater)
          : { spot: at(picked.flash.lat, picked.flash.lon), r: 12 };
      if (place?.spot) {
        if (picked.kind === 'flash') disc(place.spot, place.r, '#ffffff', true);
        name = markName(picked);
        plate(name, place.spot.x, place.spot.y - place.r - 18);
      }
    }
    canvas.dataset['names'] = name;
    canvas.dataset['flashes'] = String(seen);
  });

  return {
    load() {
      if (reading) return reading;
      reading = Promise.all([
        fetch('/assets/moon-flashes/flashes.json'),
        loadDeferredMessages(),
      ]).then(([answer]) => {
        if (!answer.ok) throw new Error(`moon-flashes : ${answer.status}`);
        return answer.json() as Promise<MoonFlashFile>;
      });
      // Un relevé qui n'est pas venu se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    show(next, pick = null) {
      file = next;
      picked = pick;
      marks ??= createGlobeMarks('moon-flashes-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    hide() {
      file = null;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => file !== null,
  };
}
