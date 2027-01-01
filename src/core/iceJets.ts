/**
 * LES JETS DES MONDES GLACÉS (lot 66) : ce que dit le relevé livré, et où en est Encelade sur son orbite, sans rien afficher.
 */
export const JET_WORLDS = ['enceladus', 'triton', 'europa'] as const;
export type JetWorld = (typeof JET_WORLDS)[number];
export const isJetWorld = (name: string | null): name is JetWorld =>
  JET_WORLDS.includes(name as JetWorld);

/** Les quatre rayures de tigre, et les jets qui n'en touchent aucune. */
export const TIGER_STRIPES = [
  'damascus',
  'baghdad',
  'cairo',
  'alexandria',
] as const;
export type TigerStripe = (typeof TIGER_STRIPES)[number];

/** Ce qu'une visite peut demander à la place d'un endroit : Encelade de profil, son pôle sud vu d'au-dessus, tous les endroits d'un autre monde. */
export const JET_VIEWS = ['profile', 'pole', 'all'] as const;

/** Latitude, longitude est, rayon d’incertitude en km (`null` : non donné), 0 si le jet n’a été vu que peu de temps (pointillé ou croix sur la carte). */
export type JetRow = readonly [number, number, number | null, 0 | 1];

export interface IceJetFile {
  readonly retrieved: string;
  readonly pages: Readonly<
    Record<
      'map' | 'tides' | 'triton' | 'hubble' | 'galileo' | 'webb' | 'doubt',
      string
    >
  >;
  readonly papers: Readonly<Record<'brightness' | 'triton' | 'europa', string>>;
  readonly enceladus: {
    /** L'écart médian entre la carte de la NASA et la mosaïque de Galaxy, une fois calées, km. */
    readonly alignmentKm: number;
    readonly stripes: Readonly<
      Record<TigerStripe | 'other', readonly JetRow[]>
    >;
  };
  readonly triton: {
    readonly heightKm: number;
    readonly plumes: readonly {
      readonly id: string;
      readonly name: string;
      readonly lat: number;
      readonly lon: number;
      /** La traînée, vers l'ouest : au moins cette longueur, km. */
      readonly cloudKm: number | null;
    }[];
  };
  readonly europa: readonly {
    readonly id: string;
    readonly lat: number;
    readonly lon: number;
    readonly heightKm: readonly [number, number] | null;
  }[];
}

export const jetsOf = ({ enceladus }: IceJetFile): JetRow[] =>
  Object.values(enceladus.stripes).flat();

interface Point3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Le centre d'un groupe de lieux, sur la sphère : près d'un pôle, une moyenne des longitudes serait fausse. */
export function centreOf(
  rows: readonly (readonly [number, number, ...unknown[]])[]
): { lat: number; lon: number } {
  let [x, y, z] = [0, 0, 0];
  for (const [lat, lon] of rows) {
    const [a, b] = [(lat * Math.PI) / 180, (lon * Math.PI) / 180];
    x += Math.cos(a) * Math.cos(b);
    y += Math.cos(a) * Math.sin(b);
    z += Math.sin(a);
  }
  return {
    lat: (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI,
    lon: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360,
  };
}

/** Un point au-dessus du sol se voit-il ? Positions depuis le centre du globe : il est devant, ou il dépasse du bord. */
export function seenAbove(point: Point3, eye: Point3, radius: number): boolean {
  const dot = point.x * eye.x + point.y * eye.y + point.z * eye.z;
  if (dot >= radius * radius) return true;
  const [dx, dy, dz] = [eye.x - point.x, eye.y - point.y, eye.z - point.z];
  const cross = Math.hypot(
    point.y * dz - point.z * dy,
    point.z * dx - point.x * dz,
    point.x * dy - point.y * dx
  );
  return cross / Math.hypot(dx, dy, dz) >= radius;
}

/**
 * À partir de quelle part de sa hauteur un jet dressé sur `ground` se voit : 0 s'il est sur la face tournée vers nous, `null` si même son sommet
 * est caché. Ce qui dépasse continue de dépasser plus haut : une recherche par moitiés suffit.
 */
export function firstSeen(
  ground: Point3,
  eye: Point3,
  height: number
): number | null {
  const radius = Math.hypot(ground.x, ground.y, ground.z);
  const seen = (part: number): boolean => {
    const k = 1 + (part * height) / radius;
    return seenAbove(
      { x: ground.x * k, y: ground.y * k, z: ground.z * k },
      eye,
      radius
    );
  };
  if (seen(0)) return 0;
  if (!seen(1)) return null;
  let [low, high] = [0, 1];
  for (let i = 0; i < 7; i++) {
    const half = (low + high) / 2;
    if (seen(half)) high = half;
    else low = half;
  }
  return high;
}

export interface OrbitMoment {
  /** La distance à la planète, km. */
  readonly km: number;
  readonly nearKm: number;
  readonly farKm: number;
  /** 0 au plus près, 1 au plus loin. */
  readonly part: number;
  /** Heures jusqu'au prochain passage au plus loin. */
  readonly hoursToFar: number;
}

/** Où en est une lune entre son plus près et son plus loin, lu sur sa trajectoire ; `null` si une position manque. */
export function orbitMoment(
  distanceKm: (ms: number) => number | null,
  nowMs: number,
  periodHours: number
): OrbitMoment | null {
  const hour = 3_600_000;
  const STEPS = 48;
  let nearKm = Infinity;
  let far = { km: -Infinity, hours: 0 };
  // Un peu moins d'un tour : le plus loin d'il y a un tour entier ne doit pas revenir au bout.
  for (let i = 0; i < STEPS; i++) {
    const hours = (i * periodHours) / STEPS;
    const km = distanceKm(nowMs + hours * hour);
    if (km === null) return null;
    nearKm = Math.min(nearKm, km);
    if (km > far.km) far = { km, hours };
  }
  const km = distanceKm(nowMs)!;
  const part = (km - nearKm) / (far.km - nearKm || 1);
  return { km, nearKm, farKm: far.km, part, hoursToFar: far.hours };
}
