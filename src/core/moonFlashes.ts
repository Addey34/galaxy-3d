/**
 * LES ÉCLAIRS D'IMPACT SUR LA LUNE (lot 62) : ce que dit le relevé livré, sans rien afficher. Un éclair a un lieu et une durée ; un cratère
 * neuf a une photo, et parfois son éclair.
 */
export interface MoonFlash {
  /** « n296 » : l'éclair 296 de la NASA ; « a114 » : le 114 d'Athènes ; sinon le nom du cratère qu'il a creusé. */
  readonly id: string;
  readonly by: 'nasa' | 'athens' | 'spain';
  readonly at: string;
  readonly lat: number;
  /** Degrés est, de -180 à 180. */
  readonly lon: number;
  readonly seconds: number;
  /** Le cratère nommé le plus proche, ou celui que la NASA cite. */
  readonly near: string;
  /** Le code de la pluie d'étoiles filantes, quand la source en nomme une. */
  readonly shower?: string;
  /** La NASA n'est pas sûre de cette pluie. */
  readonly unsure?: true;
  /** La masse du caillou et la largeur du trou, entre deux bornes. */
  readonly grams?: readonly [number, number];
  readonly metres?: readonly [number, number];
}

export interface NewMoonCrater {
  readonly id: string;
  readonly name?: string;
  readonly lat: number;
  readonly lon: number;
  readonly metres: number;
  readonly depthMetres?: number;
  /** L'altitude du sol à côté, mètres au-dessus de la sphère de 1 737,4 km : au fond d'une mer, la caméra passe SOUS cette sphère. */
  readonly groundMetres: number;
  readonly kilograms?: number;
  readonly near: string;
  /** L'éclair qui l'a creusé, quand quelqu'un l'a vu. */
  readonly flash?: string;
  /** Sinon, les mois entre lesquels il est né. */
  readonly born?: { readonly from: string; readonly to: string };
  readonly url: string;
  readonly paper?: { readonly title: string; readonly url: string };
}

interface FlashSource {
  readonly title: string;
  readonly publisher: string;
  readonly url: string;
  readonly licence?: string;
  readonly licenceUrl?: string;
}

export interface MoonFlashFile {
  readonly retrieved: string;
  readonly sources: {
    readonly nasa: FlashSource;
    readonly athens: FlashSource;
  };
  readonly counts: {
    readonly nasa: number;
    readonly nasaPlaced: number;
    readonly unplaced: number;
    readonly setAside: number;
    readonly athens: number;
  };
  /** Hors des pluies d'étoiles filantes, sur toute la Lune. */
  readonly perHour: number;
  readonly craters: readonly NewMoonCrater[];
  /** Du plus ancien au plus récent. */
  readonly flashes: readonly MoonFlash[];
}

/** Ce qu'on peut choisir : un éclair, ou un cratère neuf. */
export type MoonMark =
  | { readonly kind: 'flash'; readonly flash: MoonFlash }
  | {
      readonly kind: 'crater';
      readonly crater: NewMoonCrater;
      readonly flash?: MoonFlash | undefined;
    };

/** Un cratère l'emporte sur l'éclair du même nom : c'est lui qu'on voit en photo. */
export function moonMark(
  { craters, flashes }: MoonFlashFile,
  id: string | null | undefined
): MoonMark | null {
  if (!id) return null;
  const crater = craters.find((one) => one.id === id);
  if (crater)
    return {
      kind: 'crater',
      crater,
      flash: flashes.find((one) => one.id === crater.flash),
    };
  const flash = flashes.find((one) => one.id === id);
  return flash ? { kind: 'flash', flash } : null;
}

const MOON_KM_PER_DEG = (1737.4 * Math.PI) / 180;
const RAD = Math.PI / 180;

/** La distance entre la place imprimée d'un éclair et son cratère retrouvé, km. */
export function missedByKm(flash: MoonFlash, crater: NewMoonCrater): number {
  const cos =
    Math.sin(flash.lat * RAD) * Math.sin(crater.lat * RAD) +
    Math.cos(flash.lat * RAD) *
      Math.cos(crater.lat * RAD) *
      Math.cos((flash.lon - crater.lon) * RAD);
  return (Math.acos(Math.min(1, cos)) / RAD) * MOON_KM_PER_DEG;
}

export const longestFlashes = (
  { flashes }: MoonFlashFile,
  count: number
): MoonFlash[] =>
  [...flashes].sort((a, b) => b.seconds - a.seconds).slice(0, count);

/** Les pluies du relevé, de celle qui a le plus d'éclairs à celle qui en a le moins. */
export function flashShowers({
  flashes,
}: MoonFlashFile): { code: string; flashes: MoonFlash[] }[] {
  const groups = new Map<string, MoonFlash[]>();
  for (const flash of flashes) {
    if (!flash.shower) continue;
    const group = groups.get(flash.shower);
    if (group) group.push(flash);
    else groups.set(flash.shower, [flash]);
  }
  return [...groups]
    .map(([code, group]) => ({ code, flashes: group }))
    .sort((a, b) => b.flashes.length - a.flashes.length);
}

/** Un éclair dure moins de dix secondes : on le garde allumé ce temps-là, pour qu'il se voie, ms. */
const GLOW_MS = 120_000;

/** L'éclair de cet instant, s'il y en a un. */
export const flashAt = (
  { flashes }: MoonFlashFile,
  now: number
): MoonFlash | undefined =>
  flashes.find(({ at }) => {
    const since = now - Date.parse(at);
    return since > -1000 && since < GLOW_MS;
  });

/** Le rayon du point, pixels. Un éclair dure de un trentième de seconde à huit secondes : la taille suit le logarithme. */
export const flashDotPx = ({ seconds }: MoonFlash): number =>
  2 + 2 * Math.log10(Math.max(1, seconds * 30));
