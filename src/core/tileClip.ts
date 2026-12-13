/**
 * LE CARREAU LE PLUS FIN GAGNE, QUELLE QUE SOIT SA GÉOMÉTRIE (GAL-SURFACE-STREAMING-RESILIENCE-001).
 *
 * Deux carreaux peuvent couvrir le même sol : l'ancien jeu gardé sous le nouveau (l'image du jour VIIRS sous la
 * mosaïque Sentinel-2), un ancêtre de repli sous des feuilles arrivées, un parent gardé. Avec du relief, leurs
 * géométries diffèrent de centaines de mètres : le test de profondeur montrait alors le plus HAUT des deux, et le
 * relief grossier de l'image du jour perçait la mosaïque nette en plaques nuageuses déchiquetées.
 *
 * La règle ne passe pas par la profondeur : le carreau plus grossier ne DESSINE PAS les triangles que des
 * carreaux plus fins, visibles et opaques, recouvrent ENTIÈREMENT. Le recouvrement est calculé exactement
 * (soustraction de rectangles) : un échantillonnage ôtait des triangles sous des carreaux bien plus petits
 * qu'eux, et le sol se trouait. Pur, sans Three.js.
 */
import type { TileBounds } from './tilePyramid';

/** Un rectangle dans les coordonnées de texture du carreau (u vers l'est, v vers le nord). */
export interface UvRect {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

/** Côté du rangement des rectangles : la soustraction reste locale, donc bornée. */
const BUCKETS = 32;
/** Tolérance en coordonnées de texture : des bords voisins ne laissent pas de fil entre eux. */
const EPSILON = 1e-7;

/** `rect` moins `cut` : zéro à quatre rectangles. */
function subtract(rect: UvRect, cut: UvRect, out: UvRect[]): void {
  const u0 = Math.max(rect.u0, cut.u0);
  const u1 = Math.min(rect.u1, cut.u1);
  const v0 = Math.max(rect.v0, cut.v0);
  const v1 = Math.min(rect.v1, cut.v1);
  if (u1 - u0 <= EPSILON || v1 - v0 <= EPSILON) {
    out.push(rect);
    return;
  }
  if (u0 - rect.u0 > EPSILON)
    out.push({ u0: rect.u0, u1: u0, v0: rect.v0, v1: rect.v1 });
  if (rect.u1 - u1 > EPSILON)
    out.push({ u0: u1, u1: rect.u1, v0: rect.v0, v1: rect.v1 });
  if (v0 - rect.v0 > EPSILON) out.push({ u0, u1, v0: rect.v0, v1: v0 });
  if (rect.v1 - v1 > EPSILON) out.push({ u0, u1, v0: v1, v1: rect.v1 });
}

const bucket = (t: number): number =>
  Math.min(BUCKETS - 1, Math.max(0, Math.floor(t)));

/**
 * Ce que les rectangles `covers` laissent DÉCOUVERT de `own`, rangé par case (ligne 0 au SUD) ; `null` quand
 * aucun ne le touche.
 */
export function uncoveredBuckets(
  own: TileBounds,
  covers: readonly TileBounds[]
): UvRect[][] | null {
  const width = own.east - own.west;
  const height = own.north - own.south;
  if (!(width > 0) || !(height > 0)) return null;
  let cuts: UvRect[][] | null = null;
  for (const cover of covers) {
    const cut = {
      u0: (cover.west - own.west) / width,
      u1: (cover.east - own.west) / width,
      v0: (cover.south - own.south) / height,
      v1: (cover.north - own.south) / height,
    };
    if (cut.u1 <= EPSILON || cut.u0 >= 1 - EPSILON) continue;
    if (cut.v1 <= EPSILON || cut.v0 >= 1 - EPSILON) continue;
    cuts ??= Array.from({ length: BUCKETS * BUCKETS }, () => []);
    const x1 = bucket(cut.u1 * BUCKETS - EPSILON);
    const y1 = bucket(cut.v1 * BUCKETS - EPSILON);
    for (let y = bucket(cut.v0 * BUCKETS + EPSILON); y <= y1; y += 1)
      for (let x = bucket(cut.u0 * BUCKETS + EPSILON); x <= x1; x += 1)
        cuts[y * BUCKETS + x]!.push(cut);
  }
  if (!cuts) return null;
  return cuts.map((list, i) => {
    const x = i % BUCKETS;
    const y = Math.floor(i / BUCKETS);
    let rest: UvRect[] = [
      {
        u0: x / BUCKETS,
        u1: (x + 1) / BUCKETS,
        v0: y / BUCKETS,
        v1: (y + 1) / BUCKETS,
      },
    ];
    for (const cut of list) {
      const next: UvRect[] = [];
      for (const rect of rest) subtract(rect, cut, next);
      rest = next;
      if (rest.length === 0) break;
    }
    return rest;
  });
}

/** Les intervalles se recouvrent ; un triangle plat sur cet axe (une jupe) compte dès qu'il touche. */
function meet(a0: number, a1: number, b0: number, b1: number): boolean {
  return a1 - a0 <= EPSILON
    ? a0 >= b0 - EPSILON && a0 <= b1 + EPSILON
    : Math.min(a1, b1) - Math.max(a0, b0) > EPSILON;
}

/**
 * Écrit dans `out` les triangles de `indices` qui restent à dessiner et rend leur nombre d'INDICES. Un triangle
 * part seulement quand plus rien de découvert ne le touche.
 */
export function clipTriangles(
  indices: ArrayLike<number>,
  uvs: ArrayLike<number>,
  buckets: readonly (readonly UvRect[])[] | null,
  out: { [index: number]: number }
): number {
  const u = [0, 0, 0];
  const v = [0, 0, 0];
  let kept = 0;
  const touches = (rect: UvRect): boolean => {
    const u0 = Math.min(u[0]!, u[1]!, u[2]!);
    const u1 = Math.max(u[0]!, u[1]!, u[2]!);
    const v0 = Math.min(v[0]!, v[1]!, v[2]!);
    const v1 = Math.max(v[0]!, v[1]!, v[2]!);
    if (!meet(u0, u1, rect.u0, rect.u1) || !meet(v0, v1, rect.v0, rect.v1))
      return false;
    // Les côtés obliques : le rectangle tout entier d'un côté extérieur ne touche pas le triangle.
    const turn =
      (u[1]! - u[0]!) * (v[2]! - v[0]!) - (v[1]! - v[0]!) * (u[2]! - u[0]!);
    if (Math.abs(turn) <= EPSILON * EPSILON) return true;
    for (let e = 0; e < 3; e += 1) {
      const du = u[(e + 1) % 3]! - u[e]!;
      const dv = v[(e + 1) % 3]! - v[e]!;
      const inside = (x: number, y: number): boolean =>
        (du * (y - v[e]!) - dv * (x - u[e]!)) * Math.sign(turn) >
        EPSILON * EPSILON;
      if (
        !inside(rect.u0, rect.v0) &&
        !inside(rect.u1, rect.v0) &&
        !inside(rect.u0, rect.v1) &&
        !inside(rect.u1, rect.v1)
      )
        return false;
    }
    return true;
  };
  const uncovered = (): boolean => {
    const x1 = bucket(Math.max(u[0]!, u[1]!, u[2]!) * BUCKETS + EPSILON);
    const y1 = bucket(Math.max(v[0]!, v[1]!, v[2]!) * BUCKETS + EPSILON);
    for (
      let y = bucket(Math.min(v[0]!, v[1]!, v[2]!) * BUCKETS - EPSILON);
      y <= y1;
      y += 1
    )
      for (
        let x = bucket(Math.min(u[0]!, u[1]!, u[2]!) * BUCKETS - EPSILON);
        x <= x1;
        x += 1
      )
        if (buckets![y * BUCKETS + x]!.some(touches)) return true;
    return false;
  };
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]!;
    const b = indices[i + 1]!;
    const c = indices[i + 2]!;
    if (buckets) {
      u[0] = uvs[a * 2]!;
      u[1] = uvs[b * 2]!;
      u[2] = uvs[c * 2]!;
      v[0] = uvs[a * 2 + 1]!;
      v[1] = uvs[b * 2 + 1]!;
      v[2] = uvs[c * 2 + 1]!;
      if (!uncovered()) continue;
    }
    out[kept] = a;
    out[kept + 1] = b;
    out[kept + 2] = c;
    kept += 3;
  }
  return kept;
}
