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
  return rotationFromPhase({
    poleRaDeg,
    poleDecDeg,
    periodHours,
    seenAt,
    phaseDeg:
      Math.atan2(dot(toEarth, east), dot(toEarth, node)) / DEG - longAxisLagDeg,
    tdbMinusUtcSeconds,
    distanceAu,
  });
}

/**
 * Le même modèle quand l'angle W du grand axe, compté du nœud de l'UAI, est connu à `seenAt`. `distanceAu` dit de quelle horloge :
 * donnée, c'est la lumière REÇUE à cet instant, partie plus tôt ; absente, c'est l'horloge du corps lui-même (Quaoar).
 */
export function rotationFromPhase({
  poleRaDeg,
  poleDecDeg,
  periodHours,
  seenAt,
  phaseDeg,
  tdbMinusUtcSeconds,
  distanceAu = 0,
}) {
  // La lumière vue ce jour-là avait quitté le corps `distanceAu` plus tôt.
  const days =
    Date.parse(seenAt) / 86_400_000 +
    2_440_587.5 +
    tdbMinusUtcSeconds / 86_400 -
    distanceAu * LIGHT_DAYS_PER_AU -
    J2000_JD;
  const rate = (360 * 24) / periodHours;
  const atJ2000 = (((phaseDeg - rate * days) % 360) + 360) % 360;
  return {
    poleRaDeg: [poleRaDeg],
    poleDecDeg: [poleDecDeg],
    pmDeg: Number(atJ2000.toFixed(4)),
    pmRateDegPerDay: Number(rate.toFixed(8)),
    pmQuadDegPerDay2: 0,
  };
}

/** Le pôle d'une orbite, équatorial J2000, depuis son inclinaison et son nœud écliptiques : l'axe d'une lune verrouillée (Selam). */
export function orbitPole({ inclinationDeg, ascendingNodeDeg }) {
  const [i, om, eps] = [
    inclinationDeg * DEG,
    ascendingNodeDeg * DEG,
    OBLIQUITY_DEG * DEG,
  ];
  const [x, y, z] = [
    Math.sin(i) * Math.sin(om),
    -Math.sin(i) * Math.cos(om),
    Math.cos(i),
  ];
  const north = y * Math.sin(eps) + z * Math.cos(eps);
  const ra = Math.atan2(y * Math.cos(eps) - z * Math.sin(eps), x) / DEG;
  return {
    poleRaDeg: Number(((ra + 360) % 360).toFixed(3)),
    poleDecDeg: Number((Math.asin(north) / DEG).toFixed(3)),
  };
}

/** Obliquité J2000 de l'UAI (1976), celle de l'écliptique d'Horizons et des éléments d'orbite. */
const OBLIQUITY_DEG = 84381.448 / 3600;

/**
 * L'axe et la phase d'une lune VERROUILLÉE : son grand axe vise toujours le corps qu'elle suit (Weywot). Le pôle est celui que
 * l'article retient, la phase se déduit de l'orbite, prise à sa longitude MOYENNE : la petite excentricité la fait alors osciller
 * de part et d'autre, comme la Lune.
 */
export function rotationLockedTo({ poleRaDeg, poleDecDeg }, elements) {
  const node = [-Math.sin(poleRaDeg * DEG), Math.cos(poleRaDeg * DEG), 0];
  const pole = direction(poleRaDeg, poleDecDeg);
  const east = [
    pole[1] * node[2] - pole[2] * node[1],
    pole[2] * node[0] - pole[0] * node[2],
    pole[0] * node[1] - pole[1] * node[0],
  ];
  const along = (elements.argPericentreDeg + elements.meanAnomalyDeg) * DEG;
  const [om, inc, eps] = [
    elements.ascendingNodeDeg * DEG,
    elements.inclinationDeg * DEG,
    OBLIQUITY_DEG * DEG,
  ];
  // Du plan de l'orbite à l'écliptique, puis à l'équateur ; le signe moins va de la lune vers son monde.
  const [x, y] = [Math.cos(along), Math.sin(along)];
  const ecliptic = [
    x * Math.cos(om) - y * Math.cos(inc) * Math.sin(om),
    x * Math.sin(om) + y * Math.cos(inc) * Math.cos(om),
    y * Math.sin(inc),
  ];
  const toPrimary = [
    -ecliptic[0],
    -(ecliptic[1] * Math.cos(eps) - ecliptic[2] * Math.sin(eps)),
    -(ecliptic[1] * Math.sin(eps) + ecliptic[2] * Math.cos(eps)),
  ];
  const w = Math.atan2(dot(toPrimary, east), dot(toPrimary, node)) / DEG;
  const days = Date.parse(elements.epoch) / 86_400_000 + 2_440_587.5 - J2000_JD;
  const rate = 360 / elements.periodDays;
  return {
    poleRaDeg: [poleRaDeg],
    poleDecDeg: [poleDecDeg],
    pmDeg: Number(((((w - rate * days) % 360) + 360) % 360).toFixed(4)),
    pmRateDegPerDay: Number(rate.toFixed(8)),
    pmQuadDegPerDay2: 0,
  };
}
