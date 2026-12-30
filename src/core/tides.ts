/**
 * LA MARÉE, CALCULÉE (lot 7, 2026-12-30). Module pur : ni DOM, ni three, ni réseau.
 *
 * La marée est une somme d'ondes dont la période vient de la Lune et du Soleil, et dont la hauteur et le retard, en
 * chaque point de mer, ont été MESURÉS par satellite (EOT20, `scripts/tides-eot20.py`). Il suffit donc de l'heure
 * pour la connaître, passée ou future.
 *
 * Arguments astronomiques : longitudes moyennes de Meeus (Lune, Soleil, périgée, nœud) ; combinaisons et corrections
 * de nœud sur 18,6 ans de Schureman (1958). Huit ondes seulement, sans vent ni pression : ce n'est PAS une hauteur
 * d'eau, et encore moins une aide à la navigation.
 */
import tideModel from '@/config/tideModel.json';
import type { DatedProduct } from './temporal';
import type { SourceCandidate } from './layerSource';

const RAD = Math.PI / 180;

/** Les corrections de nœud sont des développements autour de 1900-2100 ; au-delà, rien n'est montré. */
export const TIDE_FROM_MS = Date.UTC(1900, 0, 1);
export const TIDE_TO_MS = Date.UTC(2101, 0, 1);

/** Pas de temps du calcul : en dix minutes, la plus forte marée du globe bouge de moins de 50 cm. */
export const TIDE_STEP_MS = 600_000;

interface Longitudes {
  /** Angle du temps universel, 15° par heure depuis minuit. */
  t: number;
  /** Lune, Soleil, périgée lunaire, nœud ascendant, en degrés. */
  s: number;
  h: number;
  p: number;
  n: number;
}

/** Argument d'équilibre, facteur d'amplitude et correction de phase de nœud, par onde. */
const WAVES: Record<
  string,
  {
    argument: (l: Longitudes) => number;
    f: (node: number) => number;
    u: (node: number) => number;
  }
> = {
  M2: wave((l) => 2 * l.t - 2 * l.s + 2 * l.h, [1, -0.037], -2.1),
  S2: wave((l) => 2 * l.t, [1, 0], 0),
  N2: wave((l) => 2 * l.t - 3 * l.s + 2 * l.h + l.p, [1, -0.037], -2.1),
  K2: wave((l) => 2 * l.t + 2 * l.h, [1.024, 0.286], -17.7),
  K1: wave((l) => l.t + l.h + 90, [1.006, 0.115], -8.9),
  O1: wave((l) => l.t - 2 * l.s + l.h + 270, [1.009, 0.187], 10.8),
  P1: wave((l) => l.t - l.h + 270, [1, 0], 0),
  Q1: wave((l) => l.t - 3 * l.s + l.h + l.p + 270, [1.009, 0.187], 10.8),
};

function wave(
  argument: (l: Longitudes) => number,
  [mean, swing]: [number, number],
  shiftDeg: number
) {
  return {
    argument,
    f: (node: number) => mean + swing * Math.cos(node * RAD),
    u: (node: number) => shiftDeg * Math.sin(node * RAD),
  };
}

function longitudes(date: Date): Longitudes {
  const ms = date.getTime();
  const c = (ms / 86_400_000 + 2440587.5 - 2451545) / 36525;
  return {
    t: ((((ms % 86_400_000) + 86_400_000) % 86_400_000) / 3_600_000) * 15,
    s: 218.3164477 + 481267.88123421 * c,
    h: 280.46646 + 36000.76983 * c,
    p: 83.3532465 + 4069.0137287 * c,
    n: 125.04452 - 1934.136261 * c,
  };
}

/** Poids `[cos, sin]` de chaque onde à cette date : la hauteur est la somme des composantes ainsi pondérées. */
export function tideWeights(
  date: Date,
  names: readonly string[]
): Float32Array<ArrayBuffer> {
  const l = longitudes(date);
  const out = new Float32Array(names.length * 2);
  names.forEach((name, i) => {
    const known = WAVES[name];
    if (!known) throw new Error(`onde de marée inconnue : ${name}`);
    const angle = ((known.argument(l) + known.u(l.n)) % 360) * RAD;
    out[i * 2] = known.f(l.n) * Math.cos(angle);
    out[i * 2 + 1] = known.f(l.n) * Math.sin(angle);
  });
  return out;
}

export interface TideModel {
  readonly columns: number;
  readonly rows: number;
  readonly maxLatitude: number;
  readonly names: readonly string[];
  /** Case de la grille de chaque valeur de mer, dans l'ordre du fichier. */
  readonly cells: Uint32Array;
  /** Rang dans `cells` de chaque case de la grille, ou −1 sur la terre. */
  readonly rank: Int32Array;
  /** Composantes en mètres : toutes les cases pour cos M2, puis sin M2, puis cos S2… */
  readonly parts: Float32Array;
}

/** Lit le fichier de `scripts/tides-eot20.py`. Refuse une taille qui n'est pas celle de sa fiche. */
export function decodeTides(buffer: ArrayBuffer, meta = tideModel): TideModel {
  if (buffer.byteLength !== meta.bytes)
    throw new Error(
      `marées : ${buffer.byteLength} octets reçus, ${meta.bytes} attendus`
    );
  const { columns, rows, wetCells: wet } = meta;
  const mask = new Uint8Array(buffer, 0, Math.ceil((columns * rows) / 8));
  const cells = new Uint32Array(wet);
  const rank = new Int32Array(columns * rows).fill(-1);
  let count = 0;
  for (let cell = 0; cell < columns * rows; cell += 1)
    if (mask[cell >> 3]! & (128 >> (cell & 7))) {
      rank[cell] = count;
      cells[count] = cell;
      count += 1;
    }
  if (count !== wet) throw new Error('marées : masque de mer incohérent');
  const coded = new Int8Array(buffer, mask.length);
  const parts = new Float32Array(coded.length);
  for (let i = 0; i < coded.length; i += 1) {
    const share = coded[i]! / 127;
    const top = meta.waves[Math.floor(i / (2 * wet))]!.maxMetres;
    parts[i] = Math.sign(share) * share * share * top;
  }
  return {
    columns,
    rows,
    maxLatitude: meta.maxLatitude,
    names: meta.waves.map((w) => w.name),
    cells,
    rank,
    parts,
  };
}

/** Hauteur de la marée, en mètres, de chaque case de mer à cette date (`out` est réutilisé). */
export function tideHeights(
  model: TideModel,
  date: Date,
  out: Float32Array<ArrayBuffer> = new Float32Array(model.cells.length)
): Float32Array<ArrayBuffer> {
  const weights = tideWeights(date, model.names);
  const wet = model.cells.length;
  out.fill(0);
  for (let k = 0; k < weights.length; k += 1) {
    const w = weights[k]!;
    const base = k * wet;
    for (let i = 0; i < wet; i += 1) out[i]! += w * model.parts[base + i]!;
  }
  return out;
}

/** Hauteur de la marée au point donné, en mètres, ou `null` sur la terre et au-delà de la grille. */
export function tideAt(
  model: TideModel,
  date: Date,
  latitude: number,
  longitude: number
): number | null {
  if (Math.abs(latitude) >= model.maxLatitude) return null;
  const step = 360 / model.columns;
  const row = Math.floor((model.maxLatitude - latitude) / step);
  const column =
    Math.floor(((((longitude + 180) % 360) + 360) % 360) / step) %
    model.columns;
  const at = model.rank[row * model.columns + column]!;
  if (at < 0) return null;
  const weights = tideWeights(date, model.names);
  return weights.reduce(
    (sum, w, k) => sum + w * model.parts[k * model.cells.length + at]!,
    0
  );
}

/** Bornes de la légende, en mètres : au-delà, la couleur sature. */
export const TIDE_LEGEND_M = 1.5;

/** Mer basse en ocre, mer haute en bleu, niveau moyen transparent : lisible avec les trois daltonismes. */
const LOW = [214, 126, 32] as const;
const HIGH = [28, 118, 236] as const;

/** Opacité, de 0 à 255 : la teinte dit le sens, l'opacité l'ampleur (en racine, pour que le large se voie). */
export const tideAlpha = (metres: number): number =>
  230 * Math.sqrt(Math.min(1, Math.abs(metres) / TIDE_LEGEND_M));

/** La légende, avec les couleurs mêmes de la carte. */
export function tideLegendCss(): string {
  const stop = (metres: number) => {
    const [r, g, b] = metres < 0 ? LOW : HIGH;
    return `rgba(${r}, ${g}, ${b}, ${(tideAlpha(metres) / 255).toFixed(2)})`;
  };
  const marks = [-1, -0.5, -0.1, 0, 0.1, 0.5, 1].map((share) =>
    stop(share * TIDE_LEGEND_M)
  );
  return `linear-gradient(to right, ${marks.join(', ')})`;
}

/** Carte équirectangulaire complète, le nord en haut, comme les autres cartes de donnée du globe. */
export function createTideMap(model: TideModel): {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  paint: (heights: Float32Array) => void;
} {
  const width = model.columns;
  const height = width / 2;
  const top = (height - model.rows) / 2;
  const data = new Uint8ClampedArray(width * height * 4);
  // Une case de terre au bord de l'eau prend la TEINTE de sa voisine, transparente : sans cela le filtrage étale
  // du noir le long des côtes.
  const shores: number[] = [];
  for (let cell = 0; cell < model.rank.length; cell += 1) {
    if (model.rank[cell]! >= 0) continue;
    const x = cell % width;
    const line = cell - x;
    for (const near of [
      line + ((x + 1) % width),
      line + ((x + width - 1) % width),
      cell - width,
      cell + width,
    ])
      if ((model.rank[near] ?? -1) >= 0) {
        shores.push(cell, near);
        break;
      }
  }
  const at = (cell: number) => (cell + top * width) * 4;
  return {
    width,
    height,
    data,
    paint: (heights) => {
      for (let i = 0; i < heights.length; i += 1) {
        const to = at(model.cells[i]!);
        const metres = heights[i]!;
        const colour = metres < 0 ? LOW : HIGH;
        data[to] = colour[0];
        data[to + 1] = colour[1];
        data[to + 2] = colour[2];
        data[to + 3] = tideAlpha(metres);
      }
      for (let i = 0; i < shores.length; i += 2) {
        const to = at(shores[i]!);
        const from = at(shores[i + 1]!);
        data[to] = data[from]!;
        data[to + 1] = data[from + 1]!;
        data[to + 2] = data[from + 2]!;
      }
    },
  };
}

/** Le pas de calcul qui contient cette date, ou `null` hors de la période où les corrections valent. */
export function tideStep(date: Date): number | null {
  const ms = date.getTime();
  if (!(ms >= TIDE_FROM_MS && ms < TIDE_TO_MS)) return null;
  return Math.round(ms / TIDE_STEP_MS);
}

/** Ce que le panneau dit de la carte montrée : un calcul, valable à l'heure de la scène. */
export function tideCandidate(date: Date): SourceCandidate {
  const step = tideStep(date);
  const ms = step === null ? date.getTime() : step * TIDE_STEP_MS;
  const product: DatedProduct | null =
    step === null
      ? null
      : {
          kind: 'ephemeris',
          validTime: { from: ms, to: ms },
          offsetToleranceMs: TIDE_STEP_MS,
        };
  return {
    id: `eot20:${step ?? 'none'}`,
    label: 'EOT20 (DGFI-TUM)',
    url: '',
    realDate: new Date(ms).toISOString(),
    approx: false,
    product,
  };
}
