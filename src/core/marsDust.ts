/**
 * LA POUSSIÈRE DANS L'AIR DE MARS À UNE DATE (lot 52, 2027-01-01) : lecture des cartes livrées par
 * `scripts/mars-dust-openmars.py`, qui décrit la source (la réanalyse OpenMARS) et la forme des fichiers. Module pur.
 *
 * La grandeur est l'ÉPAISSEUR OPTIQUE en lumière visible : 0 pour un air parfaitement clair, 1 quand 63 % de la lumière venue
 * d'aplomb est arrêtée ou déviée en route. Une carte par jour martien, mailles de 5 degrés.
 */

/** Jours juliens et temps terrestre, en millisecondes UTC ; l'écart TT − UTC ne bouge pas d'une seconde sur la période. */
const JULIAN_UNIX_EPOCH = 2440587.5;
const DAY_MS = 86_400_000;
const TT_MINUS_UTC_MS = 69_184;

export interface DustFile {
  readonly source: string;
  /** Jour où le dépôt a été lu. */
  readonly asOf: string;
  readonly columns: number;
  readonly rows: number;
  readonly maxTau: number;
  readonly calm: number;
  readonly noonJd: number;
  readonly solDays: number;
  readonly firstSol: number;
  readonly sols: number;
  readonly first: string;
  readonly last: string;
  readonly solsPerFile: number;
  /** Début de chaque année martienne : son numéro, son premier jour. */
  readonly years: readonly (readonly [number, number])[];
  /** Suites de jours où l'instrument n'a rien relevé : la carte y est celle du modèle seul. Bornes comprises. */
  readonly unobserved: readonly (readonly [number, number])[];
  /** Moyenne de la planète, un octet par jour, en base 64. */
  readonly mean: string;
  readonly files: readonly { readonly sol: number }[];
}

/** L'octet d'une carte est une racine carrée : 0 à 255 devient 0 à `maxTau`. */
export const tauOf = (byte: number, maxTau: number): number =>
  (byte / 255) ** 2 * maxTau;

/** Jour martien de la source à cet instant ; entier au milieu du jour. */
export const dustSolAt = (file: DustFile, ms: number): number =>
  ((ms + TT_MINUS_UTC_MS) / DAY_MS + JULIAN_UNIX_EPOCH - file.noonJd) /
  file.solDays;

/** L'instant du milieu de ce jour martien. */
export const dustSolMs = (file: DustFile, sol: number): number =>
  (file.noonJd + sol * file.solDays - JULIAN_UNIX_EPOCH) * DAY_MS -
  TT_MINUS_UTC_MS;

export const coversSol = (file: DustFile, sol: number): boolean =>
  sol >= file.firstSol - 0.5 && sol < file.firstSol + file.sols - 0.5;

/** Les deux cartes qui encadrent cet instant, et la part de la seconde. Aux deux bouts, la même deux fois. */
export function dustNeighbours(
  file: DustFile,
  sol: number
): { a: number; b: number; share: number } {
  const last = file.firstSol + file.sols - 1;
  const at = Math.min(Math.max(sol, file.firstSol), last);
  const a = Math.floor(at);
  return { a, b: Math.min(a + 1, last), share: at - a };
}

/** Premier jour du fichier qui porte ce jour. */
export const fileSolOf = (file: DustFile, sol: number): number =>
  file.firstSol +
  Math.floor((sol - file.firstSol) / file.solsPerFile) * file.solsPerFile;

/** La moyenne de la planète, jour après jour, en épaisseur optique. */
export function decodeMeans(file: DustFile): Float32Array {
  const text = atob(file.mean);
  if (text.length !== file.sols)
    throw new Error('poussière de Mars : moyennes tronquées');
  return Float32Array.from(text, (c) => tauOf(c.charCodeAt(0), file.maxTau));
}

export const isObserved = (file: DustFile, sol: number): boolean => {
  const day = Math.round(sol);
  return !file.unobserved.some(([from, to]) => day >= from && day <= to);
};

/** L'année martienne de ce jour : son numéro, et ses jours livrés (fin exclue). */
export function marsYearAt(
  file: DustFile,
  sol: number
): { year: number; from: number; to: number } {
  const after = file.years.findIndex(([, start]) => start > sol);
  const i = after === -1 ? file.years.length - 1 : after - 1;
  const end = file.firstSol + file.sols;
  return {
    year: i < 0 ? file.years[0]![0] - 1 : file.years[i]![0],
    from: i < 0 ? file.firstSol : file.years[i]![1],
    to: after === -1 ? end : file.years[after]![1],
  };
}

/** Part de la lumière venue d'aplomb que la poussière arrête ou détourne avant le sol. */
export const directLightLost = (tau: number): number => 1 - Math.exp(-tau);

/** Une carte entre deux jours, écrite dans `out`. Mêlée dans l'unité des octets : un jour ne change pas assez pour que cela compte. */
export function blendDust(
  a: Uint8Array,
  b: Uint8Array,
  share: number,
  out: Uint8Array
): void {
  for (let i = 0; i < out.length; i++)
    out[i] = Math.round(a[i]! * (1 - share) + b[i]! * share);
}
