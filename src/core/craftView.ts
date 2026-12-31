/**
 * L'ANGLE D'OBSERVATION INITIAL D'UN ENGIN (GAL-SPACECRAFT-TARGET-EXCELLENCE-001). Maths pures, sans three.
 *
 * L'orientation d'un modèle posé dans la scène est ILLUSTRATIVE (axes de l'écliptique, jamais une attitude mesurée), et
 * la caméra arrive du côté du Soleil : selon l'engin, la vue de départ montre sa tranche (Voyager 2 : 11 % de la
 * largeur de la fenêtre, un mât de profil). Ce module choisit, parmi un petit nombre de directions, celle qui montre le
 * plus de SURFACE ÉCLAIRÉE, sans regarder l'engin par en dessous ou tout droit d'en haut. Jusqu'au 2026-12-31 elle prenait la
 * silhouette la plus large, lumière ignorée : Deep Impact s'y montrait par le dos noir de son panneau.
 * C'est un choix de LISIBILITÉ : il ne dit rien de l'attitude réelle, et la caméra reste libre de tourner ensuite.
 */

export type Vec3 = readonly [number, number, number];

const GRID = 40;

/** Des directions réparties sur la sphère (spirale de Fibonacci), à l'écart du pôle vertical (l'axe Y de la scène). */
export function candidateDirections(count = 60): Vec3[] {
  const out: Vec3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i += 1) {
    const y = 1 - (2 * (i + 0.5)) / count;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * i;
    // Ni par en dessous (y < -0,2) ni tout droit d'en haut (y > 0,85) : une vue de trois quarts ou de côté.
    if (y < -0.2 || y > 0.85) continue;
    out.push([Math.cos(theta) * r, y, Math.sin(theta) * r]);
  }
  return out;
}

/**
 * Des points répartis sur la SURFACE (`triangles` : neuf nombres chacun), avec la normale de leur face : six nombres par point. Un sommet ne
 * dit rien d'un grand panneau fait de deux triangles ; ici chaque point représente la même aire. Déterministe.
 */
export function surfaceSamples(
  triangles: ArrayLike<number>,
  count = 6000
): Float32Array {
  const faces = Math.floor(triangles.length / 9);
  const upTo = new Float64Array(faces);
  const normals = new Float32Array(faces * 3);
  let total = 0;
  for (let t = 0; t < faces; t += 1) {
    const at = (k: number): number => triangles[t * 9 + k]!;
    const u = [at(3) - at(0), at(4) - at(1), at(5) - at(2)] as const;
    const v = [at(6) - at(0), at(7) - at(1), at(8) - at(2)] as const;
    const nx = u[1] * v[2] - u[2] * v[1];
    const ny = u[2] * v[0] - u[0] * v[2];
    const nz = u[0] * v[1] - u[1] * v[0];
    const n = Math.hypot(nx, ny, nz);
    if (n > 0) {
      normals.set([nx / n, ny / n, nz / n], t * 3);
      total += n;
    }
    upTo[t] = total;
  }
  if (!(total > 0)) return new Float32Array(0);
  const out = new Float32Array(count * 6);
  let t = 0;
  for (let i = 0; i < count; i += 1) {
    const target = ((i + 0.5) / count) * total;
    while (t < faces - 1 && upTo[t]! < target) t += 1;
    // Suite de Weyl à deux dimensions, repliée dans le triangle.
    let a = (i * 0.7548776662466927) % 1;
    let b = (i * 0.5698402909980532) % 1;
    if (a + b > 1) {
      a = 1 - a;
      b = 1 - b;
    }
    for (let k = 0; k < 3; k += 1) {
      const p = triangles[t * 9 + k]!;
      out[i * 6 + k] =
        p +
        a * (triangles[t * 9 + 3 + k]! - p) +
        b * (triangles[t * 9 + 6 + k]! - p);
      out[i * 6 + 3 + k] = normals[t * 3 + k]!;
    }
  }
  return out;
}

/** Ce que vaut une face dans le noir : sa silhouette se devine sur les étoiles, presque rien à côté d'une face éclairée. */
const UNLIT = 0.12;

/**
 * Ce qu'on voit de l'engin depuis `direction`, le Soleil étant vers `towardSun` : dans une grille GRID x GRID couvrant une sphère de rayon
 * `radius`, la surface la plus proche de chaque case compte pour sa lumière. Une grande silhouette en contre-jour vaut donc peu.
 */
export function viewScore(
  samples: ArrayLike<number>,
  direction: Vec3,
  towardSun: Vec3,
  radius: number
): number {
  const [dx, dy, dz] = direction;
  const [sx, sy, sz] = towardSun;
  // Une base orthonormée du plan perpendiculaire à la direction.
  const flat = Math.abs(dy) < 0.9;
  let ux = flat ? dz : 0;
  let uy = flat ? 0 : -dz;
  let uz = flat ? -dx : dy;
  const un = Math.hypot(ux, uy, uz) || 1;
  ux /= un;
  uy /= un;
  uz /= un;
  const vx = dy * uz - dz * uy;
  const vy = dz * ux - dx * uz;
  const vz = dx * uy - dy * ux;
  const depth = new Float32Array(GRID * GRID).fill(-Infinity);
  const light = new Float32Array(GRID * GRID);
  const scale = (GRID - 1) / (2 * radius);
  for (let i = 0; i + 5 < samples.length; i += 6) {
    const x = samples[i]!;
    const y = samples[i + 1]!;
    const z = samples[i + 2]!;
    const a = Math.round((x * ux + y * uy + z * uz + radius) * scale);
    const b = Math.round((x * vx + y * vy + z * vz + radius) * scale);
    if (a < 0 || b < 0 || a >= GRID || b >= GRID) continue;
    const k = b * GRID + a;
    const near = x * dx + y * dy + z * dz;
    if (near <= depth[k]!) continue;
    depth[k] = near;
    const nx = samples[i + 3]!;
    const ny = samples[i + 4]!;
    const nz = samples[i + 5]!;
    // Les fichiers n'orientent pas toujours leurs faces : la face vue est celle qui regarde la caméra.
    const facing = nx * dx + ny * dy + nz * dz < 0 ? -1 : 1;
    light[k] = UNLIT + Math.max(0, facing * (nx * sx + ny * sy + nz * sz));
  }
  let sum = 0;
  for (const l of light) sum += l;
  return sum;
}

/**
 * La direction (de l'engin vers la caméra) qui montre le plus de surface éclairée, parmi celles qui regardent le côté du Soleil
 * (`towardSun`, produit scalaire d'au moins 0,15). Un gain de moins d'un dixième sur `fallback` (la direction d'arrivée de la caméra) ne
 * vaut pas de tourner la vue. `radius` : le rayon du cadre, ce qui en sort ne compte pas.
 */
export function bestViewDirection(
  samples: ArrayLike<number>,
  towardSun: Vec3,
  fallback: Vec3,
  radius: number
): Vec3 {
  if (!(radius > 0) || samples.length < 6) return fallback;
  const dot = (a: Vec3, b: Vec3): number =>
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const lit = candidateDirections().filter((d) => dot(d, towardSun) >= 0.15);
  const score = (d: Vec3): number => viewScore(samples, d, towardSun, radius);
  const fallbackScore = score(fallback);
  let best = fallback;
  let bestScore = fallbackScore;
  for (const d of lit.length > 0 ? lit : candidateDirections()) {
    const value = score(d);
    if (value > bestScore) {
      bestScore = value;
      best = d;
    }
  }
  return fallbackScore >= 0.9 * bestScore ? fallback : best;
}
