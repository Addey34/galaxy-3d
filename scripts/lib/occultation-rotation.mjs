/**
 * L'AXE ET LA PHASE d'un corps dont aucun noyau ne donne l'angle W, mais dont une OCCULTATION dit deux choses : la direction de
 * son pôle, et où en était son grand axe à un instant donné (Hauméa, 21 janvier 2017). Le résultat a la forme d'un modèle du
 * noyau PCK, que l'application sait déjà lire.
 *
 * Le méridien origine est mis sur le grand axe, du côté qui regardait la Terre. Les deux bouts du grand axe sont indiscernables
 * dans la mesure : choisir l'autre décalerait tout d'un demi-tour, sans rien changer à la silhouette.
 *
 * Le SENS n'est pas mesuré : W croît, donc le corps tourne en main droite autour du pôle publié, comme ses lunes autour de lui.
 */
const DEG = Math.PI / 180;
/** Temps de lumière pour une unité astronomique, en jours. */
const LIGHT_DAYS_PER_AU = 499.004784 / 86_400;
const J2000_JD = 2_451_545;

/** Direction unitaire d'une ascension droite et d'une déclinaison. */
const direction = (raDeg, decDeg) => [
  Math.cos(decDeg * DEG) * Math.cos(raDeg * DEG),
  Math.cos(decDeg * DEG) * Math.sin(raDeg * DEG),
  Math.sin(decDeg * DEG),
];
const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);

export function rotationFromOccultation({
  poleRaDeg,
  poleDecDeg,
  periodHours,
  /** Instant UTC, à la Terre. */
  seenAt,
  /** Ce qu'il restait alors à tourner, en degrés, pour que le grand axe pointe vers la Terre. */
  longAxisLagDeg,
  /** TDB moins UTC ce jour-là, en secondes. */
  tdbMinusUtcSeconds,
  /** L'étoile occultée : la direction du corps vu de la Terre. */
  star: { raDeg, decDeg },
  distanceAu,
}) {
  const pole = direction(poleRaDeg, poleDecDeg);
  // Le nœud d'où l'UAI compte W, et l'axe à 90 degrés de lui dans l'équateur du corps.
  const node = [-Math.sin(poleRaDeg * DEG), Math.cos(poleRaDeg * DEG), 0];
  const east = [
    pole[1] * node[2] - pole[2] * node[1],
    pole[2] * node[0] - pole[0] * node[2],
    pole[0] * node[1] - pole[1] * node[0],
  ];
  const toEarth = direction(raDeg, decDeg).map((x) => -x);
  const w =
    Math.atan2(dot(toEarth, east), dot(toEarth, node)) / DEG - longAxisLagDeg;
  // La lumière vue ce jour-là avait quitté le corps `distanceAu` plus tôt.
  const days =
    Date.parse(seenAt) / 86_400_000 +
    2_440_587.5 +
    tdbMinusUtcSeconds / 86_400 -
    distanceAu * LIGHT_DAYS_PER_AU -
    J2000_JD;
  const rate = (360 * 24) / periodHours;
  const atJ2000 = (((w - rate * days) % 360) + 360) % 360;
  return {
    poleRaDeg: [poleRaDeg],
    poleDecDeg: [poleDecDeg],
    pmDeg: Number(atJ2000.toFixed(4)),
    pmRateDegPerDay: Number(rate.toFixed(8)),
    pmQuadDegPerDay2: 0,
  };
}
