/**
 * Diffusion de Mie d'une sphère homogène (GAL-DUST-RINGS-001) : module PUR, sans état ni dépendance. Algorithme de
 * Bohren et Huffman 1983 (BHMIE, §4.8 et annexe A) : coefficients a_n, b_n par récurrence descendante de la dérivée
 * logarithmique D_n(mx) (stable pour les grandes tailles), récurrence ascendante de Riccati-Bessel, fonctions angulaires
 * pi_n et tau_n. Sert au générateur de la fonction de phase de la poussière (`scripts/generate-ring-phase.mjs`) et à ses
 * tests ; jamais chargé par l'application.
 *
 * Convention : x = 2 pi r / lambda (paramètre de taille) ; m = n - i k (partie imaginaire positive = absorption, comme
 * Brooks et al. 2004, « 1.5 - i0.01 »). `mu` = cos(theta), theta = angle de DIFFUSION (0 = vers l'avant).
 */

export interface MieResult {
  /** Efficacités d'extinction et de diffusion (rapportées à pi r^2). */
  qext: number;
  qsca: number;
  /** Intensité diffusée normalisée : S11 = (|S1|^2 + |S2|^2) / 2, pour chaque `mu` demandé. */
  s11: Float64Array;
}

/** Nombre de termes de la série (Wiscombe 1980, repris par Bohren et Huffman). */
export function mieTerms(x: number): number {
  return Math.ceil(x + 4 * Math.cbrt(x) + 2);
}

export function mie(
  x: number,
  mRe: number,
  mImAbsorption: number,
  mus: ArrayLike<number>
): MieResult {
  if (!(x > 0)) throw new Error('mie : paramètre de taille <= 0');
  // m = mRe - i k ; les calculs complexes suivent la convention e^{-i omega t} de BH (Im(m) > 0 = absorption) : on prend
  // donc m = mRe + i k avec k > 0.
  const nmax = mieTerms(x);
  const ymod = Math.hypot(mRe * x, mImAbsorption * x);
  const nmx = Math.floor(Math.max(nmax, ymod)) + 15;
  // D_n(mx) par récurrence descendante : D_{n-1} = n/z - 1/(D_n + n/z).
  const zr = mRe * x;
  const zi = mImAbsorption * x;
  const dr = new Float64Array(nmx + 1);
  const di = new Float64Array(nmx + 1);
  for (let n = nmx; n >= 1; n--) {
    const nzr = n * (zr / (zr * zr + zi * zi));
    const nzi = -n * (zi / (zr * zr + zi * zi));
    // 1 / (D_n + n/z)
    const ar = dr[n]! + nzr;
    const ai = di[n]! + nzi;
    const den = ar * ar + ai * ai;
    dr[n - 1] = nzr - ar / den;
    di[n - 1] = nzi + ai / den;
  }
  const nang = mus.length;
  const pi0 = new Float64Array(nang);
  const pi1 = new Float64Array(nang).fill(1);
  const s1r = new Float64Array(nang);
  const s1i = new Float64Array(nang);
  const s2r = new Float64Array(nang);
  const s2i = new Float64Array(nang);
  let psi0 = Math.cos(x);
  let psi1 = Math.sin(x);
  let chi0 = -Math.sin(x);
  let chi1 = Math.cos(x);
  let xi1r = psi1;
  let xi1i = -chi1;
  let qsca = 0;
  let qext = 0;
  for (let n = 1; n <= nmax; n++) {
    const fn = (2 * n + 1) / (n * (n + 1));
    const psi = (2 * n - 1) * (psi1 / x) - psi0;
    const chi = (2 * n - 1) * (chi1 / x) - chi0;
    const xir = psi;
    const xii = -chi;
    // a_n = ((D_n/m + n/x) psi_n - psi_{n-1}) / ((D_n/m + n/x) xi_n - xi_{n-1}) ; 1/m = (mRe - i k)/|m|^2
    const m2 = mRe * mRe + mImAbsorption * mImAbsorption;
    const invMr = mRe / m2;
    const invMi = -mImAbsorption / m2;
    const gr = dr[n]! * invMr - di[n]! * invMi + n / x;
    const gi = dr[n]! * invMi + di[n]! * invMr;
    const numAr = gr * psi - psi1;
    const numAi = gi * psi;
    const denAr = gr * xir - gi * xii - xi1r;
    const denAi = gr * xii + gi * xir - xi1i;
    const [anr, ani] = cdiv(numAr, numAi, denAr, denAi);
    // b_n = ((m D_n + n/x) psi_n - psi_{n-1}) / ((m D_n + n/x) xi_n - xi_{n-1})
    const hr = mRe * dr[n]! - mImAbsorption * di[n]! + n / x;
    const hi = mRe * di[n]! + mImAbsorption * dr[n]!;
    const numBr = hr * psi - psi1;
    const numBi = hi * psi;
    const denBr = hr * xir - hi * xii - xi1r;
    const denBi = hr * xii + hi * xir - xi1i;
    const [bnr, bni] = cdiv(numBr, numBi, denBr, denBi);
    qsca += (2 * n + 1) * (anr * anr + ani * ani + bnr * bnr + bni * bni);
    qext += (2 * n + 1) * (anr + bnr);
    for (let j = 0; j < nang; j++) {
      const mu = mus[j]!;
      const p1 = pi1[j]!;
      const t = n * mu * p1 - (n + 1) * pi0[j]!;
      s1r[j] = s1r[j]! + fn * (anr * p1 + bnr * t);
      s1i[j] = s1i[j]! + fn * (ani * p1 + bni * t);
      s2r[j] = s2r[j]! + fn * (anr * t + bnr * p1);
      s2i[j] = s2i[j]! + fn * (ani * t + bni * p1);
      // pi_{n+1} = ((2n+1)/n) mu pi_n - ((n+1)/n) pi_{n-1}
      const next = ((2 * n + 1) / n) * mu * p1 - ((n + 1) / n) * pi0[j]!;
      pi0[j] = p1;
      pi1[j] = next;
    }
    psi0 = psi1;
    psi1 = psi;
    chi0 = chi1;
    chi1 = chi;
    xi1r = psi1;
    xi1i = -chi1;
  }
  const s11 = new Float64Array(nang);
  for (let j = 0; j < nang; j++)
    s11[j] = (s1r[j]! ** 2 + s1i[j]! ** 2 + s2r[j]! ** 2 + s2i[j]! ** 2) / 2;
  return { qext: (2 / (x * x)) * qext, qsca: (2 / (x * x)) * qsca, s11 };
}

function cdiv(
  ar: number,
  ai: number,
  br: number,
  bi: number
): [number, number] {
  const d = br * br + bi * bi;
  return [(ar * br + ai * bi) / d, (ai * br - ar * bi) / d];
}
