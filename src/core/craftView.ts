/**
 * L'ANGLE D'OBSERVATION INITIAL D'UN ENGIN (GAL-SPACECRAFT-TARGET-EXCELLENCE-001). Maths pures, sans three.
 *
 * L'orientation d'un modèle posé dans la scène est ILLUSTRATIVE (axes de l'écliptique, jamais une attitude mesurée), et
 * la caméra arrive du côté du Soleil : selon l'engin, la vue de départ montre sa tranche (Voyager 2 : 11 % de la
 * largeur de la fenêtre, un mât de profil). Ce module choisit, parmi un petit nombre de directions, celle qui donne la
 * SILHOUETTE la plus large, sans quitter le côté éclairé ni regarder l'engin par en dessous ou tout droit d'en haut.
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
 * La surface (en cellules d'une grille GRID x GRID couvrant la sphère englobante) que la silhouette des `points`
 * occupe vue depuis `direction`. `points` : triplets x, y, z centrés sur l'engin. Une silhouette large pèse plus
 * qu'une tranche.
 */
export function silhouetteArea(
  points: ArrayLike<number>,
  direction: Vec3,
  radius: number
): number {
  const [dx, dy, dz] = direction;
  // Une base orthonormée du plan perpendiculaire à la direction.
  const ax = Math.abs(dy) < 0.9 ? 0 : 1;
  const ay = Math.abs(dy) < 0.9 ? 1 : 0;
  let ux = ay * dz - 0 * dy;
  let uy = 0 * dx - ax * dz;
  let uz = ax * dy - ay * dx;
  const un = Math.hypot(ux, uy, uz) || 1;
  ux /= un;
  uy /= un;
  uz /= un;
  const vx = dy * uz - dz * uy;
  const vy = dz * ux - dx * uz;
  const vz = dx * uy - dy * ux;
  const cells = new Uint8Array(GRID * GRID);
  let filled = 0;
  const scale = (GRID - 1) / (2 * radius);
  for (let i = 0; i + 2 < points.length; i += 3) {
    const x = points[i]!;
    const y = points[i + 1]!;
    const z = points[i + 2]!;
    const a = Math.round((x * ux + y * uy + z * uz + radius) * scale);
    const b = Math.round((x * vx + y * vy + z * vz + radius) * scale);
    if (a < 0 || b < 0 || a >= GRID || b >= GRID) continue;
    const k = b * GRID + a;
    if (!cells[k]) {
      cells[k] = 1;
      filled += 1;
    }
  }
  return filled;
}

/**
 * La direction (de l'engin vers la caméra) qui montre la silhouette la plus large parmi celles qui regardent la face
 * éclairée (`towardSun`, produit scalaire d'au moins 0,15). Sans candidat éclairé, la plus large tout court.
 * Un gain de moins d'un dixième sur `fallback` (la direction d'arrivée de la caméra) ne vaut pas de tourner la vue.
 */
export function bestViewDirection(
  points: ArrayLike<number>,
  towardSun: Vec3,
  fallback: Vec3
): Vec3 {
  let radius = 0;
  for (let i = 0; i + 2 < points.length; i += 3)
    radius = Math.max(
      radius,
      Math.hypot(points[i]!, points[i + 1]!, points[i + 2]!)
    );
  if (!(radius > 0)) return fallback;
  const dot = (a: Vec3, b: Vec3): number =>
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const all = [...candidateDirections(), fallback];
  const lit = all.filter((d) => dot(d, towardSun) >= 0.15);
  const pool = lit.length > 0 ? lit : all;
  const score = (d: Vec3): number => silhouetteArea(points, d, radius);
  let best = fallback;
  let bestScore = score(fallback);
  const fallbackScore = bestScore;
  for (const d of pool) {
    const value = score(d);
    if (value > bestScore) {
      bestScore = value;
      best = d;
    }
  }
  // Un gain de moins d'un dixième ne vaut pas de tourner la vue : la direction d'arrivée est gardée.
  return fallbackScore >= 0.9 * bestScore ? fallback : best;
}
