/**
 * LES TACHES DU SOLEIL À UNE DATE (lot 29, 2026-12-31) : lecture des relevés livrés (`scripts/generate-sun-spots.mjs`, qui
 * décrit les sources et la forme des fichiers) et du relevé en ligne des trente derniers jours, pour les jours que les
 * fichiers n'ont pas encore. Module pur : ni DOM, ni Three.js, ni réseau.
 *
 * CE QUE LE RELEVÉ DIT : la position et l'aire de chaque GROUPE, une fois par jour, sur la face tournée vers la Terre.
 * CE QU'IL NE DIT PAS : la forme du groupe, ni ce qui se passe sur la face cachée. L'application le dit au visiteur.
 */

const DAY_MS = 86_400_000;

/** Un relevé vaut pour la scène à moins de cet écart : les relevés sont quotidiens, à midi ou à minuit selon l'époque. */
export const RECORD_REACH_MS = 0.75 * DAY_MS;

export interface SpotGroup {
  /** Numéro du groupe (Greenwich jusqu'en 1976, NOAA ensuite) ; 0 : groupe sans numéro. */
  readonly number: number;
  /** Longitude de Carrington, en degrés : celle du modèle de rotation de l'UAI. */
  readonly lon: number;
  readonly lat: number;
  /** Aire en millionièmes de l'hémisphère visible, corrigée de la perspective ; 0 : trop petite pour être mesurée. */
  readonly area: number;
  /** Aire du cœur sombre, même unité ; 0 : non mesurée. */
  readonly umbra: number;
}

export interface SpotDay {
  readonly ms: number;
  /** `null` : personne n'a relevé le Soleil ce jour-là. Une liste vide : aucune tache. */
  readonly groups: readonly SpotGroup[] | null;
}

export interface SpotManifest {
  readonly epoch: string;
  readonly first: string;
  readonly last: string;
  readonly firstBulletin: string;
  readonly groups: number;
  readonly daysWithoutRecord: number;
  readonly umbraShare: number;
  readonly files: readonly { readonly decade: number }[];
}

export const decadeOf = (date: Date): number =>
  Math.floor(date.getUTCFullYear() / 10) * 10;

/** Relit un fichier de décennie. Un fichier tronqué lève : mieux vaut aucune tache qu'une tache mal placée. */
export function parseSpotFile(buffer: ArrayBuffer, epochMs: number): SpotDay[] {
  const view = new DataView(buffer);
  const count = view.getUint32(0, true);
  const days: SpotDay[] = [];
  let at = 4 + count * 6;
  for (let i = 0; i < count; i++) {
    const ms = epochMs + (view.getInt32(4 + i * 6, true) / 1000) * DAY_MS;
    const n = view.getInt16(8 + i * 6, true);
    if (n < 0) {
      days.push({ ms, groups: null });
      continue;
    }
    const groups: SpotGroup[] = [];
    for (let k = 0; k < n; k++, at += 10)
      groups.push({
        number: view.getUint16(at, true),
        lon: view.getUint16(at + 2, true) / 10,
        lat: view.getInt16(at + 4, true) / 10,
        area: view.getUint16(at + 6, true),
        umbra: view.getUint16(at + 8, true),
      });
    days.push({ ms, groups });
  }
  if (at !== buffer.byteLength)
    throw new Error(
      `relevé des taches : ${buffer.byteLength} octets, ${at} lus`
    );
  return days;
}

/** Le relevé le plus proche de la date, ou `null` au-delà de `RECORD_REACH_MS`. `days` est trié par date. */
export function spotDayAt(
  days: readonly SpotDay[],
  ms: number
): SpotDay | null {
  let low = 0;
  let high = days.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (days[mid]!.ms < ms) low = mid + 1;
    else high = mid;
  }
  const best = [days[low - 1], days[low]]
    .filter((d): d is SpotDay => d !== undefined)
    .sort((a, b) => Math.abs(a.ms - ms) - Math.abs(b.ms - ms))[0];
  return best && Math.abs(best.ms - ms) <= RECORD_REACH_MS ? best : null;
}

/** Relevé en ligne de la NOAA : les trente derniers jours, avec l'autorisation de le lire depuis un navigateur. */
export const LIVE_SPOTS_URL =
  'https://services.swpc.noaa.gov/json/solar_regions.json';

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/**
 * Le relevé en ligne, au même format. La position du jour J y vaut à J, minuit : la même ligne se lit dans le bulletin
 * « Locations Valid at J/2400Z ». Le jour en cours n'est donc pas fini : `nowMs` l'écarte. Une région sans aire est une
 * région dont les taches ont disparu.
 */
export function parseLiveSpots(json: unknown, nowMs: number): SpotDay[] {
  if (!Array.isArray(json)) throw new Error('relevé des taches illisible');
  const byDay = new Map<number, SpotGroup[]>();
  for (const row of json as Record<string, unknown>[]) {
    const ms = Date.parse(`${String(row['observed_date'])}T00:00:00Z`) + DAY_MS;
    if (!Number.isFinite(ms) || ms > nowMs) continue;
    const groups = byDay.get(ms) ?? [];
    byDay.set(ms, groups);
    const { region, latitude, carrington_longitude: lon, area } = row;
    if (![region, latitude, lon, area].every(isNumber)) continue;
    groups.push({
      number: region as number,
      lon: lon as number,
      lat: latitude as number,
      area: area as number,
      umbra: 0,
    });
  }
  if (byDay.size === 0) throw new Error('relevé des taches vide');
  return [...byDay]
    .map(([ms, groups]) => ({ ms, groups }))
    .sort((a, b) => a.ms - b.ms);
}

/** Rayon angulaire (radians, vu du centre du Soleil) du disque qui couvre `area` millionièmes de l'hémisphère. */
export const spotAngularRadius = (area: number): number =>
  Math.acos(1 - area * 1e-6);

/** Combien de disques terrestres tiennent dans cette aire. */
export const earthDisks = (
  area: number,
  sunRadiusKm: number,
  earthRadiusKm: number
): number => (2 * area * 1e-6 * sunRadiusKm ** 2) / earthRadiusKm ** 2;

/** Le groupe le plus étendu du jour. */
export const largestGroup = (day: SpotDay | null): SpotGroup | null =>
  (day?.groups ?? []).reduce<SpotGroup | null>(
    (best, g) => (g.area > (best?.area ?? 0) ? g : best),
    null
  );
