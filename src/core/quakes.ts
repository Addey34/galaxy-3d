/**
 * LES TREMBLEMENTS DE LA LUNE ET DE MARS (lot 54), maths pures : ramène les deux relevés livrés (`scripts/generate-quakes.mjs`) à une seule
 * forme, celle que la fiche et le globe lisent.
 */

interface Spot {
  lat: number;
  lon: number;
}

export interface MoonQuakeFile {
  retrieved: string;
  source: { title: string; publisher: string; url: string };
  from: string;
  to: string;
  counts: {
    all: number;
    deep: number;
    impacts: number;
    shallow: number;
    dropped: number;
  };
  /** La profondeur que la source SUPPOSE aux séismes peu profonds, faute de mesure. */
  shallowDepthKm: number;
  shallow: readonly (Spot & {
    at: string;
    magnitude: number;
    minutes: number | null;
    doubtful?: true;
  })[];
  nests: readonly (Spot & {
    id: string;
    latError: number;
    lonError: number;
    depthKm: number;
    depthErrorKm: number;
    assumed?: true;
    farside?: true;
    quakes: number;
  })[];
  crashes: readonly (Spot & {
    name: string;
    at: string;
    minutes: number | null;
  })[];
}

export interface MarsQuakeFile {
  retrieved: string;
  source: { title: string; publisher: string; url: string };
  from: string;
  to: string;
  counts: { all: number; quakes: number; crackles: number };
  lander: Spot;
  region: Spot & {
    name: string;
    withinKm: number;
    quakes: number;
    of: number;
  };
  quakes: readonly (Spot & {
    id: string;
    at: string;
    magnitude: number | null;
    impact?: true;
    /** Où l'instrument avait placé la chute, avant qu'une sonde ne photographie le cratère. */
    estimate?: Spot;
    missKm?: number;
  })[];
}

export type QuakeFile = MoonQuakeFile | MarsQuakeFile;
export type QuakeKind = 'shallow' | 'nest' | 'crash' | 'quake' | 'impact';

/** Une secousse, ou un foyer, dont le lieu est publié. */
export interface PlacedQuake extends Spot {
  id: string;
  kind: QuakeKind;
  /** Instant ISO ; absent d'un foyer, qui a tremblé des dizaines de fois. */
  at?: string;
  magnitude?: number;
  /** Combien de temps l'instrument l'a senti. */
  minutes?: number;
  depthKm?: number;
  depthErrorKm?: number;
  /** Marge du lieu, en degrés, la plus grande des deux. */
  errorDeg?: number;
  assumed?: boolean;
  doubtful?: boolean;
  quakes?: number;
  estimate?: Spot;
  missKm?: number;
}

export const isMoonFile = (file: QuakeFile): file is MoonQuakeFile =>
  'nests' in file;

export function placedQuakes(file: QuakeFile): PlacedQuake[] {
  if (!isMoonFile(file))
    return file.quakes.map(({ impact, magnitude, ...rest }) => ({
      ...rest,
      kind: impact ? 'impact' : 'quake',
      ...(magnitude === null ? {} : { magnitude }),
    }));
  const lasted = (minutes: number | null): { minutes?: number } =>
    minutes === null ? {} : { minutes };
  return [
    ...file.shallow.map(({ minutes, ...rest }) => ({
      ...rest,
      ...lasted(minutes),
      id: rest.at.slice(0, 10),
      kind: 'shallow' as const,
    })),
    ...file.nests.map(({ latError, lonError, lat, farside: _, ...rest }) => ({
      ...rest,
      lat,
      // Un degré de longitude rétrécit vers les pôles.
      errorDeg: Math.max(latError, lonError * Math.cos((lat * Math.PI) / 180)),
      kind: 'nest' as const,
    })),
    ...file.crashes.map(({ name, minutes, ...rest }) => ({
      ...rest,
      ...lasted(minutes),
      id: name,
      kind: 'crash' as const,
    })),
  ];
}

/** Rayon du point sur le globe, px : la magnitude est déjà un logarithme, le nombre de secousses d'un foyer non. */
export function quakeDotPx(quake: PlacedQuake): number {
  if (quake.kind === 'nest') return 1.5 + Math.sqrt(quake.quakes ?? 0) / 4;
  return 2.5 + 1.3 * Math.max(0, quake.magnitude ?? 1);
}
