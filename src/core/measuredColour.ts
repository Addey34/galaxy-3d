/**
 * LA TEINTE D'UN MONDE DONT ON N'A QUE LA COULEUR (2026-12-26) : deux indices photométriques publiés, B-V et V-R, mesurés
 * depuis la Terre sur un point de lumière, deviennent la couleur qu'un œil verrait.
 *
 * Même chaîne que les géantes (`scripts/generate-giant-colours.mjs`), sans aucun réglage :
 *  1. indice du corps moins indice du SOLEIL = réflectance dans la bande, rapportée à celle de la bande V ;
 *  2. entre les trois bandes, une droite ; constante au-delà ;
 *  3. ce spectre, sous la lumière du jour (6504 K), passe par les fonctions CIE 1931 (ajustement de Wyman, Sloan et Shirley
 *     2013), puis en sRVB linéaire.
 *
 * La CLARTÉ n'en sort pas : elle vient de l'albédo publié (`core/displayAlbedo.ts`). Module pur, lu par les tests et les
 * scripts, jamais par l'application.
 */
import { DISPLAY_LUMINANCE_PER_ALBEDO } from './displayAlbedo';

export interface ColourIndices {
  /** B-V, en magnitudes. */
  bv: number;
  /** V-R (Cousins), en magnitudes. */
  vr: number;
}

/** Longueurs d'onde effectives des bandes B, V et R de Cousins, en nanomètres. */
const BAND_NM = { b: 440, v: 550, r: 650 } as const;

const WHITE = [0.95047, 1, 1.08883] as const;
const XYZ_TO_SRGB = [
  [3.2406, -1.5372, -0.4986],
  [-0.9689, 1.8758, 0.0415],
  [0.0557, -0.204, 1.057],
] as const;

const lobe = (nm: number, peak: number, below: number, above: number): number =>
  Math.exp(-0.5 * ((nm - peak) / (nm < peak ? below : above)) ** 2);

const CIE: ReadonlyArray<(nm: number) => number> = [
  (nm) =>
    1.056 * lobe(nm, 599.8, 37.9, 31) +
    0.362 * lobe(nm, 442, 16, 26.7) -
    0.065 * lobe(nm, 501.1, 20.4, 26.2),
  (nm) =>
    0.821 * lobe(nm, 568.8, 46.9, 40.5) + 0.286 * lobe(nm, 530.9, 16.3, 31.1),
  (nm) => 1.217 * lobe(nm, 437, 11.8, 36) + 0.681 * lobe(nm, 459, 26, 13.8),
];

/** Réflectance relative à la bande V, à une longueur d'onde donnée. */
function reflectance(body: ColourIndices, sun: ColourIndices, nm: number) {
  const b = 10 ** (-0.4 * (body.bv - sun.bv));
  const r = 10 ** (0.4 * (body.vr - sun.vr));
  if (nm <= BAND_NM.b) return b;
  if (nm >= BAND_NM.r) return r;
  return nm < BAND_NM.v
    ? b + ((1 - b) * (nm - BAND_NM.b)) / (BAND_NM.v - BAND_NM.b)
    : 1 + ((r - 1) * (nm - BAND_NM.v)) / (BAND_NM.r - BAND_NM.v);
}

/** La teinte en sRVB LINÉAIRE, de luminance 1. Un corps de la couleur du Soleil rend un gris parfait. */
export function linearTint(
  body: ColourIndices,
  sun: ColourIndices
): [number, number, number] {
  const xyz = CIE.map((weight, i) => {
    let sum = 0;
    let total = 0;
    for (let nm = 390; nm <= 720; nm += 5) {
      sum += weight(nm) * reflectance(body, sun, nm);
      total += weight(nm);
    }
    return (sum / total) * WHITE[i]!;
  });
  const linear = XYZ_TO_SRGB.map((row) =>
    Math.max(
      0,
      row.reduce((s, k, i) => s + k * xyz[i]!, 0)
    )
  );
  const y = 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
  return [linear[0]! / y, linear[1]! / y, linear[2]! / y];
}

const encode = (v: number): number =>
  Math.round(
    255 *
      Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)
  );

/**
 * La couleur de fiche (`fallbackColor`, 0xRRVVBB) d'un corps de cette teinte et de cet albédo : la luminance visée par la
 * règle d'affichage, donc un gain de 1 aux arrondis près ; ramenée sous le blanc si un canal dépasse.
 */
export function measuredTint(
  body: ColourIndices,
  sun: ColourIndices,
  albedo: number
): number {
  const tint = linearTint(body, sun);
  const scale = Math.min(
    DISPLAY_LUMINANCE_PER_ALBEDO * albedo,
    1 / Math.max(...tint)
  );
  const [r, g, b] = tint.map((v) => encode(v * scale));
  return (r! << 16) | (g! << 8) | b!;
}
