/**
 * SELAM, LA LUNE DE DINKINESH, PLACÉE PAR SES ÉCLIPSES (2026-12-26).
 *
 * Lucy a photographié les deux corps le 1er novembre 2023, puis suivi leur éclat pendant quatre jours. Levison et al. 2024 en tirent la
 * distance (3,11 km), la période (52,67 h) et le sens (rétrograde, près du plan de l'orbite de Dinkinesh autour du Soleil), et supposent
 * un cercle. Aucune table ne donne la place de Selam ; sa figure 2 marque d'une flèche l'heure où elle passe entre le Soleil et
 * Dinkinesh, et celle où elle passe derrière. Horizons ne sert pas Selam, et le noyau SPICE de la mission n'est qu'un « placeholder ».
 */
import { round, wrap } from './orbit-fit.mjs';

const DEG = Math.PI / 180;
const DAY_MS = 86_400_000;
const JD_UNIX = 2_440_587.5;

export const SELAM = {
  /** La figure mesurée, dans l'archive de l'article, et son empreinte. */
  source: {
    url: 'https://arxiv.org/e-print/2406.19337v1',
    table: 'figures/fig2.png, figure 2',
    sha256: 'c432e40c2e0538bf29d7967cf28fef623ccabf93d960eea0400d72a7e0ff0237',
    retrieved: '2026-12-26',
  },
  semiMajorAxisKm: 3.11,
  semiMajorAxisErrorKm: 0.05,
  periodHours: 52.67,
  periodErrorHours: 0.04,
  /** Le début de l'axe de la figure 2, écrit dessous (jours juliens UTC). */
  phaseZeroJd: 2_460_250.537_98,
  /** Les deux flèches « Soleil, orbite rétrograde », mesurées au pixel sur l'axe des phases (906,5 pixels pour un tour). */
  inFrontOfSun: 0.2517,
  behindDinkinesh: 0.7524,
  /**
   * La marge, en heures : le milieu des creux d'éclat mesurés (13,6 h et, une demi-période plus tôt, 14,1 h) précède de peu les flèches
   * (14,2 h). Vue de côté, l'ombre ne compte que sur la partie éclairée que Lucy voit.
   */
  conjunctionErrorHours: 0.35,
  /** Quatre jours de mesures après le survol. */
  from: '2023-11-01',
  to: '2023-11-05',
};

/**
 * Les éléments écliptiques de Selam autour de Dinkinesh. `sunward(date)` : la direction du Soleil vue de Dinkinesh, écliptique ;
 * `orbit` : l'inclinaison et le nœud de l'orbite de Dinkinesh autour du Soleil, en degrés.
 */
export function placeSelam({ sunward, orbit }) {
  const phase = (SELAM.inFrontOfSun + SELAM.behindDinkinesh - 0.5) / 2;
  const jd = SELAM.phaseZeroJd + (phase * SELAM.periodHours) / 24;
  const at = new Date(Math.round(((jd - JD_UNIX) * DAY_MS) / 60_000) * 60_000);
  // Même plan, sens inverse : le pôle opposé.
  const inclinationDeg = 180 - orbit.iDeg;
  const ascendingNodeDeg = wrap(orbit.omDeg + 180);
  const [x, y, z] = sunward(at);
  const [i, node] = [inclinationDeg * DEG, ascendingNodeDeg * DEG];
  const alongNode = x * Math.cos(node) + y * Math.sin(node);
  const ahead =
    (y * Math.cos(node) - x * Math.sin(node)) * Math.cos(i) + z * Math.sin(i);
  const phaseDeg = (360 * SELAM.conjunctionErrorHours) / SELAM.periodHours;
  return {
    source: SELAM.source,
    elements: {
      semiMajorAxisKm: SELAM.semiMajorAxisKm,
      eccentricity: 0,
      inclinationDeg: round(inclinationDeg, 4),
      ascendingNodeDeg: round(ascendingNodeDeg, 4),
      argPericentreDeg: 0,
      meanAnomalyDeg: round(wrap(Math.atan2(ahead, alongNode) / DEG), 2),
      epoch: at.toISOString(),
      periodDays: round(SELAM.periodHours / 24, 7),
    },
    siderealPeriodDays: round(SELAM.periodHours / 24, 4),
    gap: {
      from: SELAM.from,
      to: SELAM.to,
      meanKm: round(
        Math.hypot(
          phaseDeg * DEG * SELAM.semiMajorAxisKm,
          SELAM.semiMajorAxisErrorKm
        ),
        2
      ),
    },
    errors: {
      semiMajorAxisKm: SELAM.semiMajorAxisErrorKm,
      phaseDeg: round(phaseDeg, 1),
      periodDays: round(SELAM.periodErrorHours / 24, 6),
    },
  };
}
