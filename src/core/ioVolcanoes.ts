/**
 * LES VOLCANS DE IO (lot 56) : ce que dit le relevé livré, sans rien afficher. Les puissances couvrent cinq ordres de grandeur, d'où une
 * taille de point qui suit leur logarithme : Loki au même trait que les petits les effacerait tous.
 */
export interface IoVolcano {
  /** Absent pour une source que personne n'a nommée. */
  readonly name?: string;
  /** Un centre éruptif de l'UAI, à côté d'une cuvette du même nom (Loki, et Loki Patera). */
  readonly centre?: true;
  readonly lat: number;
  /** Degrés est. */
  readonly lon: number;
  readonly gigawatts: number;
  readonly kelvin?: number;
  readonly areaKm2?: number;
  /** Vu d'abord par Juno, ou par les grands télescopes de la Terre ; sans ce champ, connu avant eux. */
  readonly seenBy?: 'juno' | 'telescope';
}

export interface IoVolcanoFile {
  readonly retrieved: string;
  readonly source: {
    readonly title: string;
    readonly authors: string;
    readonly url: string;
    readonly licence: string;
    readonly licenceUrl: string;
  };
  /** Entre quoi varie Loki Patera, GW. */
  readonly loki: { readonly from: number; readonly to: number };
  readonly electricity: {
    readonly year: number;
    readonly terawattHours: number;
    readonly publisher: string;
    readonly url: string;
  };
  /** De la plus puissante à la plus faible. */
  readonly sources: readonly IoVolcano[];
}

const HOURS_PER_YEAR = 8760;

/** Le volcan de ce nom ; rien si aucun n'est demandé : une source anonyme ne répond pas à « pas de nom ». */
export const volcanoNamed = (
  { sources }: IoVolcanoFile,
  name: string | undefined
): IoVolcano | undefined =>
  name ? sources.find((source) => source.name === name) : undefined;

export const totalGigawatts = ({ sources }: IoVolcanoFile): number =>
  sources.reduce((sum, { gigawatts }) => sum + gigawatts, 0);

/** Combien de fois toute l'électricité que le monde a demandée, en puissance moyenne sur l'année. */
export const timesWorldElectricity = (
  gigawatts: number,
  { terawattHours }: IoVolcanoFile['electricity']
): number => gigawatts / ((terawattHours * 1000) / HOURS_PER_YEAR);

/** Combien des sources les plus faibles il faut réunir pour approcher celle-ci sans la dépasser. */
export function weakestWithin(
  volcano: IoVolcano,
  { sources }: IoVolcanoFile
): number {
  let sum = 0;
  let count = 0;
  for (let i = sources.length - 1; i >= 0; i--) {
    sum += sources[i]!.gigawatts;
    if (sources[i] === volcano || sum > volcano.gigawatts) break;
    count++;
  }
  return count;
}

/** Le rayon du point, pixels : deux pixels et demi de plus à chaque fois que la puissance est multipliée par dix. */
export const volcanoDotPx = ({ gigawatts }: IoVolcano): number =>
  Math.max(1.5, 2 + 2.5 * Math.log10(Math.max(1, gigawatts)));
