/**
 * LA TERRE D'AUTREFOIS (lot 63) : quelle carte pour quel âge, où était un lieu d'aujourd'hui, et ce que fait le bord de plaques le plus
 * proche. Module PUR. Les données et leurs témoins : `scripts/generate-ancient-earth.mjs`.
 *
 * Un âge se compte en millions d'années avant aujourd'hui.
 */

/** Les périodes, dans l'ordre où le relevé les numérote. */
export const GEOLOGIC_PERIODS = [
  'cambrian',
  'ordovician',
  'silurian',
  'devonian',
  'carboniferous',
  'permian',
  'triassic',
  'jurassic',
  'cretaceous',
  'paleogene',
  'neogene',
  'quaternary',
] as const;

export const ANCIENT_LANDS = [
  'africa',
  'south-america',
  'north-america',
  'antarctica',
  'australia',
  'india',
  'europe',
  'siberia',
  'china',
  'arabia',
  'greenland',
] as const;
export type AncientLandId = (typeof ANCIENT_LANDS)[number];

/** Ce qu'il y avait à cet endroit : terre, montagne, mer, grand fond ; `-` : ce sol n'existait pas encore. */
export type AncientGround = 'l' | 'm' | 's' | 'd' | '-';

export interface AncientCity {
  readonly name: string;
  readonly names?: {
    readonly fr?: string;
    readonly es?: string;
    readonly pt?: string;
  };
  readonly lat: number;
  readonly lon: number;
  readonly plate: number;
  /** L'âge du morceau de croûte qui la porte. */
  readonly born: number;
  /** Une lettre `AncientGround` par carte, la plus récente d'abord. */
  readonly ground: string;
}

export interface AncientEarthFile {
  readonly readOn: string;
  /** Écart entre deux cartes. */
  readonly step: number;
  /** Par carte : sa période, ou les deux dont elle est la limite. */
  readonly periods: readonly (readonly number[])[];
  /** Par carte : la part du globe hors de l'eau, pour cent. */
  readonly land: readonly number[];
  /** Par morceau de croûte : quatre entiers par carte, un quaternion, en base64. */
  readonly plates: Readonly<Record<string, string>>;
  readonly lands: readonly {
    readonly id: string;
    readonly lat: number;
    readonly lon: number;
    readonly plate: number;
  }[];
  readonly cities: readonly AncientCity[];
  readonly witnesses: readonly {
    readonly city: string;
    readonly age: number;
    readonly lat: number;
    readonly lon: number;
  }[];
}

export const oldestAge = (file: AncientEarthFile): number =>
  (file.periods.length - 1) * file.step;

/** L'âge de la carte la plus proche. */
export function mapAge(file: AncientEarthFile, age: number): number {
  const at = Math.round(age / file.step) * file.step;
  return Math.max(0, Math.min(oldestAge(file), at));
}

export const mapPath = (age: number): string =>
  `/assets/ancient-earth/maps/${String(age).padStart(3, '0')}.webp`;

const decoded = new WeakMap<AncientEarthFile, Map<number, Int16Array>>();
function turns(file: AncientEarthFile, plate: number): Int16Array | null {
  const known = decoded.get(file) ?? new Map<number, Int16Array>();
  decoded.set(file, known);
  const ready = known.get(plate);
  if (ready) return ready;
  const packed = file.plates[String(plate)];
  if (!packed) return null;
  const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
  const all = new Int16Array(bytes.buffer);
  known.set(plate, all);
  return all;
}

const RAD = Math.PI / 180;

/** Où était ce point de la croûte à l'âge d'une carte ; `null` si le modèle ne le sait pas. */
export function ancientPlace(
  file: AncientEarthFile,
  { plate, lat, lon }: { plate: number; lat: number; lon: number },
  age: number
): { lat: number; lon: number } | null {
  const all = turns(file, plate);
  const i = (mapAge(file, age) / file.step) * 4;
  if (!all) return null;
  let [x, y, z, w] = [all[i]!, all[i + 1]!, all[i + 2]!, all[i + 3]!];
  const size = Math.hypot(x, y, z, w);
  if (!size) return null;
  [x, y, z, w] = [x / size, y / size, z / size, w / size];
  const flat = Math.cos(lat * RAD);
  const v = [
    flat * Math.cos(lon * RAD),
    flat * Math.sin(lon * RAD),
    Math.sin(lat * RAD),
  ] as const;
  const t = [
    2 * (y * v[2] - z * v[1]),
    2 * (z * v[0] - x * v[2]),
    2 * (x * v[1] - y * v[0]),
  ] as const;
  const a = v[0] + w * t[0] + y * t[2] - z * t[1];
  const b = v[1] + w * t[1] + z * t[0] - x * t[2];
  const c = v[2] + w * t[2] + x * t[1] - y * t[0];
  return {
    lat: Math.asin(Math.max(-1, Math.min(1, c))) / RAD,
    lon: Math.atan2(b, a) / RAD,
  };
}

/** Où était une ville : `null` avant la naissance de son sol, ou si le modèle ne le sait pas. */
export const ancientCity = (
  file: AncientEarthFile,
  city: AncientCity,
  age: number
): { lat: number; lon: number } | null =>
  mapAge(file, age) > city.born ? null : ancientPlace(file, city, age);

export const groundOf = (
  file: AncientEarthFile,
  city: AncientCity,
  age: number
): AncientGround =>
  (city.ground[mapAge(file, age) / file.step] ?? '-') as AncientGround;

// ── Les plaques d'aujourd'hui ──────────────────────────────────────────────

/** Les deux plaques s'écartent, glissent l'une contre l'autre, ou se rapprochent. */
export type PlateMove = 'apart' | 'slide' | 'close';

export interface PlateEdge {
  readonly kind: PlateMove;
  /** Les deux plaques, en codes de Bird : « NA-EU », « IN/EU ». */
  readonly pair: string;
  /** Vitesse de chaque pas, millimètres par an. */
  readonly mm: readonly number[];
  /** Latitude, longitude, latitude… : un point de plus que de pas. */
  readonly at: readonly number[];
}
export interface PlateFile {
  readonly readOn: string;
  readonly edges: readonly PlateEdge[];
}

export const PLATE_PLACE_IDS = [
  'iceland',
  'east-africa',
  'east-pacific',
  'california',
  'istanbul',
  'new-zealand',
  'himalaya',
  'japan',
  'chile',
  'tonga',
] as const;
export type PlatePlaceId = (typeof PLATE_PLACE_IDS)[number];

export interface PlatePlace {
  readonly id: PlatePlaceId;
  readonly lat: number;
  readonly lon: number;
  readonly kind: PlateMove;
}

/** Des bords de plaques à aller voir. Un test compare leur genre au relevé. */
export const PLATE_PLACES: readonly PlatePlace[] = [
  { id: 'iceland', lat: 64.5, lon: -17.8, kind: 'apart' },
  { id: 'east-africa', lat: 9, lon: 40, kind: 'apart' },
  { id: 'east-pacific', lat: -30.7, lon: -111.9, kind: 'apart' },
  { id: 'california', lat: 35.8, lon: -120.3, kind: 'slide' },
  { id: 'istanbul', lat: 40.8, lon: 29, kind: 'slide' },
  { id: 'new-zealand', lat: -43.5, lon: 170.1, kind: 'slide' },
  { id: 'himalaya', lat: 27.5, lon: 86.9, kind: 'close' },
  { id: 'japan', lat: 38.1, lon: 143.9, kind: 'close' },
  { id: 'chile', lat: -30, lon: -72.3, kind: 'close' },
  { id: 'tonga', lat: -16, lon: -172.9, kind: 'close' },
];

export interface NearestEdge {
  readonly edge: PlateEdge;
  readonly mm: number;
  readonly km: number;
}

const EARTH_KM = 6371;

/** Le pas de ce genre le plus proche d'un lieu, sa vitesse et sa distance. */
export function nearestEdge(
  file: PlateFile,
  { lat, lon, kind }: Pick<PlatePlace, 'lat' | 'lon' | 'kind'>
): NearestEdge | null {
  let best: NearestEdge | null = null;
  const flat = Math.cos(lat * RAD);
  for (const edge of file.edges) {
    if (edge.kind !== kind) continue;
    for (let i = 0; i < edge.mm.length; i++) {
      const a = (edge.at[i * 2]! + edge.at[i * 2 + 2]!) / 2;
      const b = (edge.at[i * 2 + 1]! + edge.at[i * 2 + 3]!) / 2;
      const h =
        Math.sin(((a - lat) * RAD) / 2) ** 2 +
        flat * Math.cos(a * RAD) * Math.sin(((b - lon) * RAD) / 2) ** 2;
      const km = 2 * EARTH_KM * Math.asin(Math.sqrt(h));
      if (!best || km < best.km) best = { edge, mm: edge.mm[i]!, km };
    }
  }
  return best;
}
