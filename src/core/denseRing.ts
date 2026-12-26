/**
 * LUMIÈRE D'UN ANNEAU DENSE (Saturne) : module pur. Une couche plane de particules, éclairée par le Soleil, renvoie vers
 * l'observateur, en diffusion simple (Chandrasekhar 1960 ; Salo et French 2010, éq. 6, arXiv:1007.0349) :
 *
 *   face éclairée      I/F = A P(alpha) / 4 x mu0 / (mu + mu0) x [1 - exp(-tau (1/mu + 1/mu0))]
 *   face non éclairée  I/F = A P(alpha) / 4 x mu0 / (mu - mu0) x [exp(-tau/mu) - exp(-tau/mu0)]
 *
 * avec A l'albédo de Bond des particules, tau la profondeur optique NORMALE, mu et mu0 les sinus de la hauteur de
 * l'observateur et du Soleil au-dessus du plan, alpha l'angle de phase. I/F = 1 : une surface de Lambert blanche en
 * incidence normale. P est la loi de puissance qui décrit Callisto (Dones et al. 1993), celle que les auteurs emploient.
 *
 * Ce que le modèle laisse de côté, délibérément : les diffusions multiples (faibles près de l'opposition, dominantes à
 * grand angle de phase : l'anneau y est donc rendu trop sombre), le pic d'opposition sous 2 degrés, les sillages de
 * gravité de l'anneau A, la lumière renvoyée par Saturne.
 */

/** Exposant de la loi de puissance de phase (Dones et al. 1993, repris par Salo et French 2010). */
export const PHASE_EXPONENT = 3.09;

/** c_n tel que la moyenne de P sur la sphère vaille 1. */
export function phaseNormalisation(exponent: number): number {
  const steps = 2000;
  const h = Math.PI / steps;
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const alpha = (i + 0.5) * h;
    sum += (Math.PI - alpha) ** exponent * Math.sin(alpha);
  }
  return 2 / (sum * h);
}

const NORMALISATION = phaseNormalisation(PHASE_EXPONENT);

/** P(alpha), alpha en degrés. */
export function particlePhase(phaseDeg: number): number {
  const alpha = (phaseDeg * Math.PI) / 180;
  return NORMALISATION * Math.max(Math.PI - alpha, 0) ** PHASE_EXPONENT;
}

/** Facteur géométrique de la face ÉCLAIRÉE. */
export function litFactor(tau: number, mu: number, mu0: number): number {
  return (mu0 / (mu + mu0)) * -Math.expm1(-tau * (1 / mu + 1 / mu0));
}

/** Facteur géométrique de la face NON éclairée : ce qui traverse en ayant été diffusé une fois. */
export function unlitFactor(tau: number, mu: number, mu0: number): number {
  const difference = mu - mu0;
  if (Math.abs(difference) < 1e-6) return (tau / mu) * Math.exp(-tau / mu);
  return (mu0 / difference) * (Math.exp(-tau / mu) - Math.exp(-tau / mu0));
}

export interface RingView {
  readonly phaseDeg: number;
  readonly mu: number;
  readonly mu0: number;
  /** L'observateur et le Soleil sont-ils du même côté du plan ? */
  readonly lit: boolean;
}

export function denseRingIoverF(
  albedo: number,
  tau: number,
  { phaseDeg, mu, mu0, lit }: RingView
): number {
  const geometry = (lit ? litFactor : unlitFactor)(tau, mu, mu0);
  return ((albedo * particlePhase(phaseDeg)) / 4) * geometry;
}

/** Ce que l'anneau cache de ce qui est derrière lui, vu sous l'inclinaison `mu`. */
export function slantOpacity(tau: number, mu: number): number {
  return -Math.expm1(-tau / mu);
}

/** Un profil radial mesuré : transmission normale exp(-tau) par pas constant. */
export interface RingProfile {
  readonly firstKm: number;
  readonly stepKm: number;
  /** Un octet par pas : 255 = vide. */
  readonly transmission: Uint8Array;
  /**
   * Les octets sont ceux d'un anneau `depthScale` fois plus épais (1 par défaut). Un octet ne sait pas dire 0,997 : sans cela, les
   * anneaux de Quaoar seraient arrondis d'un tiers.
   */
  readonly depthScale?: number;
}

export function decodeProfile(file: {
  firstKm: number;
  stepKm: number;
  samples: number;
  transmission: string;
}): RingProfile {
  const raw = atob(file.transmission);
  if (raw.length !== file.samples)
    throw new Error(`profil d'anneau : ${raw.length} pas sur ${file.samples}`);
  return {
    firstKm: file.firstKm,
    stepKm: file.stepKm,
    transmission: Uint8Array.from(raw, (c) => c.charCodeAt(0)),
  };
}

/** Un anneau dont on ne connaît que l'opacité moyenne : la même transmission à chaque pas. */
export function uniformProfile(
  { innerKm, outerKm }: { innerKm: number; outerKm: number },
  stepKm: number,
  tau: number
): RingProfile {
  return {
    firstKm: innerKm + stepKm / 2,
    stepKm,
    transmission: new Uint8Array(Math.round((outerKm - innerKm) / stepKm)).fill(
      Math.round(255 * Math.exp(-tau))
    ),
  };
}

/** Des bandes séparées par du vide, chacune d'opacité constante (Quaoar). */
export function bandedProfile(
  { innerKm, outerKm }: { innerKm: number; outerKm: number },
  stepKm: number,
  bands: readonly { innerKm: number; outerKm: number; tau: number }[],
  depthScale: number
): RingProfile {
  const firstKm = innerKm + stepKm / 2;
  const at = (km: number): number =>
    bands.find((b) => km >= b.innerKm && km <= b.outerKm)?.tau ?? 0;
  return {
    firstKm,
    stepKm,
    transmission: Uint8Array.from(
      { length: Math.round((outerKm - innerKm) / stepKm) },
      (_, i) =>
        Math.round(255 * Math.exp(-depthScale * at(firstKm + i * stepKm)))
    ),
    depthScale,
  };
}

/** Bords du disque dessiné : un demi-pas autour du premier et du dernier. */
export function profileSpan(profile: RingProfile): {
  innerKm: number;
  outerKm: number;
} {
  const { firstKm, stepKm, transmission } = profile;
  return {
    innerKm: firstKm - stepKm / 2,
    outerKm: firstKm + (transmission.length - 0.5) * stepKm,
  };
}

/** Le même profil à un pas `factor` fois plus large : la transmission moyenne, ce que voit un pixel plus large. */
export function coarsenProfile(
  profile: RingProfile,
  factor: number
): RingProfile {
  const { firstKm, stepKm, transmission } = profile;
  const out = new Uint8Array(Math.floor(transmission.length / factor));
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    for (let j = 0; j < factor; j++) sum += transmission[i * factor + j]!;
    out[i] = Math.round(sum / factor);
  }
  return {
    ...profile,
    firstKm: firstKm + ((factor - 1) / 2) * stepKm,
    stepKm: stepKm * factor,
    transmission: out,
  };
}

/** Profondeur optique normale d'un octet de transmission. */
export function tauOfByte(byte: number): number {
  return -Math.log(Math.max(byte, 1) / 255);
}

/** Profondeur optique normale à un rayon, 0 hors du profil. */
export function tauAt(profile: RingProfile, km: number): number {
  const byte =
    profile.transmission[Math.round((km - profile.firstKm) / profile.stepKm)];
  return byte === undefined ? 0 : tauOfByte(byte) / (profile.depthScale ?? 1);
}
