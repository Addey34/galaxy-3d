/**
 * SUR QUOI CADRER UN ENGIN (2026-12-31). Maths pures, sans three.
 *
 * Un modèle était cadré sur sa sphère englobante. Ulysse porte deux antennes filaires de 35 mètres pour un corps de trois : cadré ainsi, il
 * n'était qu'un point au milieu d'un fil. Le cadre se prend désormais là où est la SURFACE : le rayon qui en contient 80 %, autour de son
 * centre. Un fil n'a presque pas de surface, un panneau solaire en a beaucoup. La règle ne joue que pour un engin que ses fils dominent
 * (`WIRE_DOMINATED` : mesuré sur les 42 modèles, Ulysse, MMS, THEMIS et Wind sont sous 0,13, tous les autres au-dessus de 0,2) : les autres gardent leur sphère entière, et rien n'est retiré du modèle, les fils sortent simplement du cadre.
 */
export interface Framing {
  readonly center: readonly [number, number, number];
  readonly radius: number;
}

const SURFACE_SHARE = 0.8;
/** Marge autour de cette surface : les attaches des antennes se voient. */
const MARGIN = 2;
/** Quand ces 80 % tiennent dans moins que cette part de la sphère entière, ce sont des fils qui font la taille. */
const WIRE_DOMINATED = 0.18;

/**
 * `samples` : des points répartis sur la surface (`surfaceSamples`, six nombres chacun, la normale ignorée). `whole` : la sphère de la
 * boîte englobante. Rend le cadre à prendre.
 */
export function craftFraming(
  samples: ArrayLike<number>,
  whole: Framing
): Framing {
  const count = Math.floor(samples.length / 6);
  if (count === 0) return whole;
  const center: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < count; i += 1)
    for (let k = 0; k < 3; k += 1) center[k]! += samples[i * 6 + k]! / count;
  const far = new Float64Array(count);
  for (let i = 0; i < count; i += 1)
    far[i] = Math.hypot(
      samples[i * 6]! - center[0],
      samples[i * 6 + 1]! - center[1],
      samples[i * 6 + 2]! - center[2]
    );
  far.sort();
  const body = far[Math.ceil(SURFACE_SHARE * count) - 1]!;
  return body > 0 && body < WIRE_DOMINATED * whole.radius
    ? { center, radius: body * MARGIN }
    : whole;
}
