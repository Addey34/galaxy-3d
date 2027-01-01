/**
 * UN MARQUEUR DERRIÈRE UN CORPS NE SE PEINT PAS PAR-DESSUS (ligne 45.8, 2026-10-09).
 *
 * Module PUR. Les couches instrument (petits corps, sondes, objets interstellaires, marqueurs et
 * étiquettes de l'Explo) dessinent en 2D, sur un canevas posé au-dessus du rendu WebGL : rien ne
 * les masquait quand leur objet passait derrière une planète. Mesuré à 1 000 km d'altitude
 * au-dessus de Mars, qui remplit l'écran : 1 064 pixels de marqueurs d'astéroïdes peints sur son
 * sol, pris d'abord pour des étoiles. Le champ d'étoiles, lui, n'y était pour rien (0 pixel, même
 * mesure, étoiles retirées).
 *
 * La question posée est géométrique : le segment caméra → point traverse-t-il la sphère d'un
 * corps AVANT d'atteindre le point ? Un corps qui a une figure publiée est son ELLIPSOÏDE (2026-12-26), ramené à une sphère
 * de rayon 1 par une matrice ; les autres, une sphère. Une sphère inscrite dans Éros (34 km sur 11) laissait passer les
 * marqueurs sur les deux tiers de sa longueur. Un monde irrégulier déborde un peu de son ellipsoïde, dans les deux sens :
 * il reste au pire un marqueur sur une bosse du limbe.
 */

/** Un corps capable de masquer : son centre et son rayon, dans le repère du monde. */
export interface SceneOccluder {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Rayon de la sphère inscrite au globe rendu, en unités de scène. */
  readonly radius: number;
  /**
   * Matrice 3 × 3 (lignes à la suite) qui mène d'un écart au centre, repère du monde, au repère où l'ellipsoïde du corps est
   * la sphère unité. Appelée seulement pour un corps assez grand à l'écran ; `null` ou absente, le corps est une sphère.
   */
  readonly toUnitSphere?: () => ArrayLike<number> | null;
  /**
   * Rayon du sol MESURÉ sous la caméra, en unités de scène, `null` si inconnu. Lu quand la caméra passe sous le globe moyen : au fond de
   * Jezero (Mars) ou sur la mer de la Tranquillité (Lune) elle est encore au-dessus du sol, et ce sol cache toujours ce qui est dessous.
   */
  readonly groundRadius?: () => number | null;
}

/** Un occulteur retenu, avec la caméra déjà ramenée dans son repère. */
interface ActiveOccluder {
  readonly body: SceneOccluder;
  readonly m: ArrayLike<number> | null;
  readonly fx: number;
  readonly fy: number;
  readonly fz: number;
  /** Rayon de la sphère qui masque dans ce repère : 1, moins quand la caméra est descendue dessous. */
  readonly r: number;
}

/**
 * Le segment `from` → `to` traverse-t-il la sphère (`cx`, `cy`, `cz`, `r`) avant d'atteindre
 * `to` ? Un `to` situé DANS la sphère compte comme caché : il est sous la surface.
 */
export function segmentBlockedBySphere(
  fx: number,
  fy: number,
  fz: number,
  tx: number,
  ty: number,
  tz: number,
  cx: number,
  cy: number,
  cz: number,
  r: number
): boolean {
  const dx = tx - fx;
  const dy = ty - fy;
  const dz = tz - fz;
  const length2 = dx * dx + dy * dy + dz * dz;
  if (!(length2 > 0) || !(r > 0)) return false;
  // Paramètre du point du segment le plus proche du centre, borné à [0, 1].
  const t = Math.min(
    1,
    Math.max(0, ((cx - fx) * dx + (cy - fy) * dy + (cz - fz) * dz) / length2)
  );
  const px = fx + t * dx - cx;
  const py = fy + t * dy - cy;
  const pz = fz + t * dz - cz;
  return px * px + py * py + pz * pz < r * r;
}

/**
 * Les occulteurs d'UNE image, réduits à ceux qui peuvent masquer quelque chose : un corps dont le
 * rayon apparent est sous `minAngularRadius` (radians) couvre moins d'un pixel et ne cache rien.
 * En pratique il en reste un ou deux, et le test par marqueur devient négligeable (8 000 petits
 * corps).
 */
export class ScreenOcclusion {
  private readonly _active: ActiveOccluder[] = [];
  private _signature = 0;

  /**
   * Résumé de ce que chaque occulteur COUVRE à l'écran : sa direction et son rayon apparent, vus de la caméra (cache de
   * dessin). Jamais une position absolue : un pas de clé de 1e-5 unité de scène vaut 43 km, et s'approcher de Ryugu (900 m)
   * ne changeait donc rien ; la couche gardait le masque calculé de loin et peignait ses points sur le sol.
   */
  get signature(): number {
    return this._signature;
  }

  /** Recompose l'ensemble pour cette image. */
  set(
    camera: { x: number; y: number; z: number },
    occluders: Iterable<SceneOccluder>,
    minAngularRadius = 1e-3
  ): void {
    this._active.length = 0;
    let signature = 0;
    for (const o of occluders) {
      const distance = Math.hypot(
        o.x - camera.x,
        o.y - camera.y,
        o.z - camera.z
      );
      if (!(o.radius > 0)) continue;
      if (o.radius / distance < minAngularRadius) continue;
      const dx = camera.x - o.x;
      const dy = camera.y - o.y;
      const dz = camera.z - o.z;
      const m = o.toUnitSphere?.() ?? null;
      const fx = m ? m[0]! * dx + m[1]! * dy + m[2]! * dz : dx / o.radius;
      const fy = m ? m[3]! * dx + m[4]! * dy + m[5]! * dz : dy / o.radius;
      const fz = m ? m[6]! * dx + m[7]! * dy + m[8]! * dz : dz / o.radius;
      const unitDistance = Math.hypot(fx, fy, fz);
      let r = 1;
      if (distance <= o.radius || unitDistance <= 1) {
        // La caméra DANS un corps (approche ratée) ne masque rien, sinon tout disparaîtrait ; au-dessus d'un sol mesuré, si.
        const ground = o.groundRadius?.() ?? null;
        if (ground === null || !(distance > ground)) continue;
        r = (unitDistance * ground) / distance;
      }
      this._active.push({ body: o, m, fx, fy, fz, r });
      signature +=
        this._active.length *
        ((o.x - camera.x + 3 * (o.y - camera.y) + 7 * (o.z - camera.z)) /
          distance +
          (11 * r) / unitDistance);
    }
    this._signature = signature;
  }

  /** Nombre d'occulteurs retenus pour cette image (lu par les tests). */
  get size(): number {
    return this._active.length;
  }

  /**
   * Le point (`x`, `y`, `z`) est-il caché par un corps ? `except` nomme le corps dont le point
   * EST le centre ou un repère propre (l'étiquette de Mars ne se cache pas derrière Mars).
   */
  hides(x: number, y: number, z: number, except?: string | null): boolean {
    for (const { body, m, fx, fy, fz, r: unit } of this._active) {
      if (body.name === except) continue;
      const dx = x - body.x;
      const dy = y - body.y;
      const dz = z - body.z;
      const r = body.radius;
      const tx = m ? m[0]! * dx + m[1]! * dy + m[2]! * dz : dx / r;
      const ty = m ? m[3]! * dx + m[4]! * dy + m[5]! * dz : dy / r;
      const tz = m ? m[6]! * dx + m[7]! * dy + m[8]! * dz : dz / r;
      if (segmentBlockedBySphere(fx, fy, fz, tx, ty, tz, 0, 0, 0, unit))
        return true;
    }
    return false;
  }
}
