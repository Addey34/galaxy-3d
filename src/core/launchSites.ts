/** D'OÙ PARTENT LES FUSÉES (lot 71) : les bases, leurs lancements année par année, et l'élan que leur sol donne à une fusée. */

export interface LaunchSite {
  readonly id: string;
  /** Le pays où elle se trouve (ISO 3166) ; `null` en pleine mer. */
  readonly country: string | null;
  readonly name: string;
  readonly names?: {
    readonly fr?: string;
    readonly es?: string;
    readonly pt?: string;
  };
  readonly lat: number;
  readonly lon: number;
  readonly total: number;
  readonly failed: number;
  /** Le premier lancement réussi ; absent si aucun ne l'a encore été. */
  readonly first?: { readonly day: string; readonly rocket: string };
  /** Un nombre par an, à partir de `firstYear`. */
  readonly years: readonly number[];
}
export interface LaunchFile {
  readonly retrieved: string;
  /** Le jour du dernier lancement compté. */
  readonly last: string;
  readonly firstYear: number;
  readonly source: string;
  readonly pages: { readonly south: string; readonly platform: string };
  readonly total: number;
  readonly failed: number;
  readonly sites: readonly LaunchSite[];
}

/** Les bases qui ont une histoire à elles dans la fiche. */
export const TOLD_SITES = [
  'baikonur',
  'canaveral',
  'plesetsk',
  'vandenberg',
  'kourou',
  'jiuquan',
  'sriharikota',
  'mahia',
  'starbase',
  'sea-launch',
  'san-marco',
  'hammaguir',
  'woomera',
] as const;
export type ToldSite = (typeof TOLD_SITES)[number];
export const isTold = (id: string): id is ToldSite =>
  (TOLD_SITES as readonly string[]).includes(id);

export const lastLaunchYear = ({ firstYear, sites }: LaunchFile): number =>
  firstYear + sites[0]!.years.length - 1;

/** Les lancements d'une année, d'une base ou du monde. */
export function launchesIn(
  file: LaunchFile,
  year: number,
  site?: LaunchSite
): number {
  const i = year - file.firstYear;
  return site
    ? (site.years[i] ?? 0)
    : file.sites.reduce((sum, { years }) => sum + (years[i] ?? 0), 0);
}
/** Les lancements d'une base, de 1957 à la fin de cette année. */
export function launchesUntil(
  file: LaunchFile,
  site: LaunchSite,
  year: number
): number {
  return site.years
    .slice(0, year - file.firstYear + 1)
    .reduce((sum, count) => sum + count, 0);
}
/** L'année la plus chargée d'une base, la première si plusieurs se valent. */
export function busiestYear(
  file: LaunchFile,
  site: LaunchSite
): { year: number; count: number } {
  const count = Math.max(...site.years);
  return { year: file.firstYear + site.years.indexOf(count), count };
}

const EQUATOR_KM = 6378.137;
const FLATTENING = 1 / 298.257223563;
/** Un tour de la Terre sur elle-même, en heures. */
const TURN_H = 86_164.0905 / 3600;
/** La vitesse du sol qui tourne, en km/h : l'élan d'une fusée qui part vers l'est. */
export function groundSpeedKmh(lat: number): number {
  const phi = (lat * Math.PI) / 180;
  const squash = FLATTENING * (2 - FLATTENING);
  const normal = EQUATOR_KM / Math.sqrt(1 - squash * Math.sin(phi) ** 2);
  return (2 * Math.PI * normal * Math.cos(phi)) / TURN_H;
}

/** Une base se dessine par l'AIRE de son disque, à la même échelle pour une année et pour toute l'histoire. */
export const launchRadiusPx = (count: number): number =>
  count === 0 ? 0 : Math.max(2.5, 0.6 * Math.sqrt(count));
