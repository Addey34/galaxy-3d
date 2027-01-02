/**
 * UNE GOUTTE DE PLUIE JUSQU'À LA MER (lot 81) : le chemin de l'eau depuis n'importe quel endroit, et ce que chaque fleuve draine.
 *
 * Les données viennent de `scripts/generate-rivers.mjs` (MERIT Hydro IHU, sous ODbL) : pour chaque carré de 5 minutes d'arc, le voisin où il se
 * vide. Tout le reste se recompte ici : les surfaces, la mer de chaque bassin, les chemins.
 */

/** Un degré de la sphère moyenne, en km. */
const MEAN_KM_PER_DEG = 111.195;

/** L'océan où finit un bassin ; `closed` : l'eau n'en sort pas, elle s'évapore. */
export const RIVER_OCEANS = [
  'closed',
  'atlantic',
  'pacific',
  'indian',
  'arctic',
] as const;
export type RiverOcean = (typeof RIVER_OCEANS)[number];

export const RAIN_PLACES = [
  'alps',
  'montana',
  'itasca',
  'amazon',
  'moscow',
] as const;
export type RainPlaceId = (typeof RAIN_PLACES)[number];

/** Un nom dans les quatre langues, dans l'ordre de `languages`. */
type Names = readonly [string, string, string, string];

export interface RiverFile {
  readonly source: string;
  readonly licence: string;
  readonly names: string;
  readonly pages: Record<
    'mississippi' | 'montana' | 'alps' | 'amazon' | 'closed',
    string
  >;
  readonly retrieved: string;
  readonly grid: {
    readonly columns: number;
    readonly rows: number;
    /** La latitude du bord nord. */
    readonly north: number;
    readonly perDeg: number;
    /** La moyenne de `flow.webp` et de `bed.webp`. */
    readonly means: readonly [number, number];
  };
  readonly bigKm2: number;
  /** La part des terres dont l'eau n'atteint aucun océan. */
  readonly inlandShare: number;
  readonly languages: readonly string[];
  /** L'océan de chaque mer, puis ses noms. */
  readonly seas: readonly (readonly [number, ...Names])[];
  /** Écart à la case d'un demi-degré précédente, et la mer où finit son eau. */
  readonly shore: readonly number[];
  readonly rivers: readonly Names[];
  /** Ce que les détours ajoutent d'ordinaire, en centièmes du tracé. */
  readonly usualBend: number;
  /** Nom, écart au premier carré précédent, nombre de carrés, détours en centièmes. */
  readonly runs: readonly number[];
  readonly places: readonly {
    readonly id: RainPlaceId;
    readonly page: string;
    readonly drops: readonly (readonly [number, number])[];
  }[];
}

/** Un fleuve du voyage, et depuis quel point du chemin. */
export interface RiverOnWay {
  readonly river: number;
  readonly from: number;
}
export interface RainPath {
  /** Latitude et longitude, du départ à la fin. */
  readonly points: readonly (readonly [number, number])[];
  /** Les kilomètres déjà faits à chaque point, détours compris. */
  readonly km: readonly number[];
  readonly rivers: readonly RiverOnWay[];
  /** La mer où elle arrive ; `null` : un lac ou un désert sans sortie. */
  readonly sea: number | null;
  readonly ocean: RiverOcean;
  /** Le carré où tout le bassin finit, et la surface qu'il draine. */
  readonly end: number;
  readonly basinKm2: number;
}

const STEP = 28;
const END = 9;
/** est, sud-est, sud, sud-ouest, ouest, nord-ouest, nord, nord-est. */
const DOWN = [0, 1, 1, 1, 0, -1, -1, -1];
const RIGHT = [1, 1, 0, -1, -1, -1, 0, 1];
/** Un nom plus court que cela, entre deux fois le même, est un bras du même fleuve. */
const LEAST_KM = 60;

/** La distance entre deux points du globe, en km. */
export function kmBetween(
  [a, b]: readonly [number, number],
  [c, d]: readonly [number, number]
): number {
  const r = Math.PI / 180;
  const h =
    Math.sin(((c - a) * r) / 2) ** 2 +
    Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return (360 / Math.PI) * MEAN_KM_PER_DEG * Math.asin(Math.sqrt(h));
}

export class RiverGrid {
  /** Ce que draine chaque carré, en km² ; 0 en mer. */
  readonly area: Float32Array;
  /** 0 en mer, sinon le rang de son océan dans `RIVER_OCEANS`, plus un. */
  readonly ocean: Uint8Array;
  private readonly _code: Uint8Array;
  /** Chaque carré de terre, après tous ceux qui coulent vers lui. */
  private readonly _order: Int32Array;
  private readonly _shore = new Map<number, number>();
  /** Le tronçon nommé de chaque carré : son fleuve et ses détours. */
  private readonly _named = new Map<number, readonly [number, number]>();

  constructor(
    readonly file: RiverFile,
    flow: Uint8Array,
    private readonly _bed: Uint8Array
  ) {
    const { columns, rows, north, perDeg } = file.grid;
    const size = columns * rows;
    if (flow.length !== size || _bed.length !== size)
      throw new Error('fleuves : grille inattendue');
    const code = (this._code = new Uint8Array(size));
    const waiting = new Uint8Array(size);
    let lands = 0;
    for (let i = 0; i < size; i++)
      if ((code[i] = Math.round(flow[i]! / STEP))) lands++;
    for (let i = 0; i < size; i++) {
      const to = this.next(i);
      if (to >= 0) waiting[to]!++;
    }
    const order = (this._order = new Int32Array(lands));
    let filled = 0;
    for (let i = 0; i < size; i++)
      if (code[i] && !waiting[i]) order[filled++] = i;
    this.area = new Float32Array(size);
    const cell = (MEAN_KM_PER_DEG / perDeg) ** 2;
    for (let k = 0; k < filled; k++) {
      const i = order[k]!;
      const lat = north - (Math.floor(i / columns) + 0.5) / perDeg;
      this.area[i]! += cell * Math.cos((lat * Math.PI) / 180);
      const to = this.next(i);
      if (to < 0) continue;
      this.area[to]! += this.area[i]!;
      if (!--waiting[to]!) order[filled++] = to;
    }
    if (filled !== lands) throw new Error('fleuves : de l’eau tourne en rond');
    for (let k = 0, at = 0; k < file.shore.length; k += 2)
      this._shore.set((at += file.shore[k]!), file.shore[k + 1]!);
    for (let k = 0, head = 0; k < file.runs.length; k += 4) {
      const named = [file.runs[k]!, file.runs[k + 3]! / 100] as const;
      head += file.runs[k + 1]!;
      for (let i = head, n = file.runs[k + 2]!; n > 0; n--, i = this.next(i))
        this._named.set(i, named);
    }
    // De la fin vers les sources : chaque carré a l'océan de celui où il se vide.
    this.ocean = new Uint8Array(size);
    for (let k = lands - 1; k >= 0; k--) {
      const i = order[k]!;
      const to = this.next(i);
      if (to >= 0) this.ocean[i] = this.ocean[to]!;
      else {
        const sea = this._seaOf(i);
        this.ocean[i] = 1 + (sea === null ? 0 : file.seas[sea]![0]);
      }
    }
  }

  /** Le carré où celui-ci se vide ; -1 : l'eau s'arrête là. */
  next(cell: number): number {
    const code = this._code[cell]!;
    if (!code || code === END) return -1;
    const { columns } = this.file.grid;
    const column = cell % columns;
    return (
      cell -
      column +
      DOWN[code - 1]! * columns +
      ((column + RIGHT[code - 1]! + columns) % columns)
    );
  }

  /** Le carré d'un endroit ; `null` en mer. */
  cellAt(lat: number, lon: number): number | null {
    const { columns, rows, north, perDeg } = this.file.grid;
    const row = Math.floor((north - lat) * perDeg);
    if (row < 0 || row >= rows) return null;
    const column = Math.floor((((lon + 540) % 360) * perDeg) % columns);
    const cell = row * columns + column;
    return this._code[cell] ? cell : null;
  }

  /** Où passe l'eau dans un carré : le lit d'un grand fleuve, le milieu sinon. */
  spot(cell: number): [number, number] {
    const { columns, north, perDeg } = this.file.grid;
    const bed = Math.round(this._bed[cell]! / 15) - 1;
    const down = bed < 0 ? 0.5 : (Math.floor(bed / 4) + 0.5) / 4;
    const right = bed < 0 ? 0.5 : ((bed % 4) + 0.5) / 4;
    return [
      north - (Math.floor(cell / columns) + down) / perDeg,
      ((cell % columns) + right) / perDeg - 180,
    ];
  }

  /** Le voyage d'une goutte tombée là ; `null` en mer. */
  follow(lat: number, lon: number): RainPath | null {
    const start = this.cellAt(lat, lon);
    if (start === null) return null;
    const points: [number, number][] = [[lat, lon]];
    const km = [0];
    const rivers: RiverOnWay[] = [];
    let end = start;
    for (let i = this.next(start); i >= 0; i = this.next(i)) {
      const spot = this.spot(i);
      const [river, bend] = this._named.get(i) ?? [
        null,
        this.file.usualBend / 100,
      ];
      km.push(km.at(-1)! + bend * kmBetween(points.at(-1)!, spot));
      if (river !== null && rivers.at(-1)?.river !== river)
        rivers.push({ river, from: points.length });
      points.push(spot);
      end = i;
    }
    const sea = this._seaOf(end);
    return {
      points,
      km,
      rivers: withoutBranches(rivers, km),
      sea,
      ocean: RIVER_OCEANS[this.ocean[end]! - 1]!,
      end,
      basinKm2: this.area[end]!,
    };
  }

  /** Marque de 1 chaque carré dont l'eau finit en `end`. */
  basin(end: number): Uint8Array {
    const inside = new Uint8Array(this._code.length);
    for (let k = this._order.length - 1; k >= 0; k--) {
      const i = this._order[k]!;
      const to = this.next(i);
      inside[i] = to < 0 ? Number(i === end) : inside[to]!;
    }
    return inside;
  }

  /** Chaque carré d'un grand fleuve qui se vide dans un autre. */
  *bigRivers(): Generator<readonly [from: number, to: number]> {
    for (const i of this._order) {
      if (this.area[i]! < this.file.bigKm2) continue;
      const to = this.next(i);
      if (to >= 0) yield [i, to];
    }
  }

  private _seaOf(end: number): number | null {
    const { columns, perDeg } = this.file.grid;
    const half = perDeg / 2;
    const row = Math.floor(Math.floor(end / columns) / half);
    const column = Math.floor((end % columns) / half);
    return this._shore.get(row * 2 * (columns / perDeg) + column) ?? null;
  }
}

/** « Mississippi, Missouri, Mississippi », près d'un confluent : un bras, pas un autre fleuve. La goutte garde le nom de celui où elle naît. */
function withoutBranches(
  rivers: readonly RiverOnWay[],
  km: readonly number[]
): RiverOnWay[] {
  const kept: RiverOnWay[] = [];
  rivers.forEach((one, k) => {
    const until = km[rivers[k + 1]?.from ?? km.length - 1]!;
    if (k && until - km[one.from]! < LEAST_KM) return;
    if (kept.at(-1)?.river !== one.river) kept.push(one);
  });
  return kept;
}
