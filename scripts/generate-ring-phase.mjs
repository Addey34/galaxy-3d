#!/usr/bin/env node
/* global console, process */
/**
 * FONCTION DE PHASE DE LA POUSSIÈRE DE L'ANNEAU PRINCIPAL DE JUPITER (GAL-DUST-RINGS-001).
 *
 *   node scripts/generate-ring-phase.mjs           # affiche le résumé et les contrôles
 *   node scripts/generate-ring-phase.mjs --write   # écrit src/config/ringPhaseJupiterMain.json
 *   node scripts/generate-ring-phase.mjs --check   # code 1 si le fichier livré diffère du calcul
 *
 * MODÈLE : Brooks, Esposito, Showalter et Throop 2004, Icarus 170, 35-57, doi:10.1016/j.icarus.2004.03.003 (lu en entier) :
 * ensemble de sphères de Mie, rayons de 0,01 à 100 micromètres (1500 classes logarithmiques), distribution en loi de
 * puissance n(r) = C (r / 1 um)^-q, indice de réfraction 1,5 - i0,01 (grains sombres, choisi par Showalter 1987 et
 * McMuldroch 2000 et repris par Brooks), longueur d'onde 0,6249 um (celle à laquelle Brooks normalise tau). Ajustement
 * publié du jeu Galileo SSI à q = 2,0 : C = 1,12 +- 0,13 cm^-2 um^-1 et tau = 7,2e-6 ; le calcul ci-dessous RETROUVE ce
 * tau (garde du résumé), ce qui confronte le code de Mie et l'intégration à la publication.
 *
 * Réflectance normalisée (Brooks éq. 1 et 7, Chandrasekhar 1960) : 4 mu I/F = varpi0 P(theta) tau, avec
 *   varpi0 P(theta) = somme n r^2 Qsca P / somme n r^2 Qext ,  Qsca P(theta) = 4 S11(theta) / x^2 .
 * La table donne varpi0 P (sans dimension) pour l'angle de DIFFUSION theta (supplément de l'angle de phase).
 *
 * LIMITES (écrites dans le fichier) : poussière SEULE (les corps parents, dominants à angle de phase faible, ne sont pas
 * dedans : Throop et al. 2004) ; sphères (Throop 2004 trouve un meilleur ajustement avec des grains non sphériques) ; les
 * données contraignent theta de 1,4 à 6,2 degrés (angles de phase 173,8 à 178,6, Voyager et Galileo) ; la table s'arrête à
 * 30 degrés de diffusion ; anneau PRINCIPAL seulement.
 */
import { mie } from '../src/core/mie.ts';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const OUT = 'src/config/ringPhaseJupiterMain.json';
export const MODEL = {
  rMinUm: 0.01,
  rMaxUm: 100,
  bins: 1500,
  q: 2.0,
  cCm2PerUm: 1.12,
  cUncertainty: 0.13,
  mRe: 1.5,
  mIm: 0.01,
  wavelengthUm: 0.6249,
};
export const THETA_MIN_DEG = 0.3;
export const THETA_MAX_DEG = 30;
export const THETA_POINTS = 96;

export function computePhaseTable(model = MODEL) {
  const thetas = [];
  for (let i = 0; i < THETA_POINTS; i++)
    thetas.push(
      THETA_MIN_DEG *
        (THETA_MAX_DEG / THETA_MIN_DEG) ** (i / (THETA_POINTS - 1))
    );
  const mus = thetas.map((t) => Math.cos((t * Math.PI) / 180));
  const lnMin = Math.log(model.rMinUm);
  const lnMax = Math.log(model.rMaxUm);
  const dlnr = (lnMax - lnMin) / model.bins;
  const num = new Float64Array(thetas.length);
  let den = 0; // somme n r^2 Qext dr
  let tauSum = 0;
  const k = model.wavelengthUm / (2 * Math.PI);
  for (let i = 0; i < model.bins; i++) {
    const r = Math.exp(lnMin + (i + 0.5) * dlnr);
    const dr = r * dlnr;
    const weight = r ** -model.q * dr; // n(r) dr / C
    const x = (2 * Math.PI * r) / model.wavelengthUm;
    const m = mie(x, model.mRe, model.mIm, mus);
    den += weight * r * r * m.qext;
    tauSum += weight * r * r * m.qext;
    // r^2 Qsca P = r^2 * 4 S11 / x^2 = 4 S11 (lambda / 2 pi)^2
    for (let j = 0; j < thetas.length; j++)
      num[j] += weight * 4 * m.s11[j] * k * k;
  }
  // tau = C pi r0^2 somme (r/r0)^-q (r/r0)^2 Qext d(r/r0), r0 = 1 um ; 1 um^2 = 1e-8 cm^2
  const tau = model.cCm2PerUm * Math.PI * 1e-8 * tauSum;
  const varpiP = Array.from(num, (v) => v / den);
  return { thetas, varpiP, tau };
}

function round(v, digits = 5) {
  return Number(v.toPrecision(digits));
}

export function buildDocument() {
  const { thetas, varpiP, tau } = computePhaseTable();
  return {
    model:
      'Mie, loi de puissance, Brooks et al. 2004 (Icarus 170, 35-57), anneau principal de Jupiter',
    source: {
      label: 'Brooks, Esposito, Showalter et Throop 2004, Icarus 170, 35',
      doi: '10.1016/j.icarus.2004.03.003',
      related: [
        'Showalter, Burns, Cuzzi et Pollack 1987, Icarus 69, 458 (Voyager)',
        'Throop, Porco, West, Burns, Showalter et Nicholson 2004, Icarus 172, 59 (doi:10.1016/j.icarus.2003.12.020)',
      ],
    },
    parameters: {
      radiusMicrometres: [MODEL.rMinUm, MODEL.rMaxUm],
      sizeBins: MODEL.bins,
      powerLawIndexQ: MODEL.q,
      normalisationC: {
        value: MODEL.cCm2PerUm,
        uncertainty: MODEL.cUncertainty,
        unit: 'cm^-2 um^-1',
      },
      refractiveIndex: { real: MODEL.mRe, imaginaryAbsorption: MODEL.mIm },
      wavelengthMicrometres: MODEL.wavelengthUm,
      normalOpticalDepth: {
        computed: round(tau, 3),
        published: 7.2e-6,
        wavelengthMicrometres: MODEL.wavelengthUm,
      },
    },
    validity: {
      constrainedScatteringAngleDeg: [1.4, 6.2],
      constrainedPhaseAngleDeg: [173.8, 178.6],
      tableScatteringAngleDeg: [THETA_MIN_DEG, THETA_MAX_DEG],
      dustOnly: true,
      sphericalGrains: true,
      mainRingOnly: true,
    },
    /** Angles de diffusion (degrés), progression géométrique. */
    scatteringAngleDeg: thetas.map((t) => round(t, 5)),
    /** varpi0 P(theta) (sans dimension) : 4 mu I/F = varpi0 P tau. */
    varpiP: varpiP.map((v) => round(v, 5)),
  };
}

if (process.argv[1] && process.argv[1].endsWith('generate-ring-phase.mjs')) {
  const doc = buildDocument();
  const text = JSON.stringify(doc, null, 2) + '\n';
  const t = doc.parameters.normalOpticalDepth;
  console.log(`tau calculé ${t.computed} contre publié ${t.published}`);
  for (const i of [0, 15, 30, 45, 60, 75, 95])
    console.log(
      `theta ${doc.scatteringAngleDeg[i]} deg : varpi0 P = ${doc.varpiP[i]}`
    );
  if (process.argv.includes('--write')) writeFileSync(OUT, text);
  if (process.argv.includes('--check')) {
    if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text) {
      console.error('ringPhaseJupiterMain.json diffère du calcul');
      process.exit(1);
    }
    console.log('à jour');
  }
}
