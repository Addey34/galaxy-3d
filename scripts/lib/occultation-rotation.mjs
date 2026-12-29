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

/** L'angle W, compté du nœud de l'UAI, du méridien d'où l'on voit la direction donnée au plus haut. */
export function meridianToward({ poleRaDeg, poleDecDeg }, toward) {
  const pole = direction(poleRaDeg, poleDecDeg);
  // Le nœud d'où l'UAI compte W, et l'axe à 90 degrés de lui dans l'équateur du corps.
  const node = [-Math.sin(poleRaDeg * DEG), Math.cos(poleRaDeg * DEG), 0];
  const east = [
    pole[1] * node[2] - pole[2] * node[1],
    pole[2] * node[0] - pole[0] * node[2],
    pole[0] * node[1] - pole[1] * node[0],
  ];
  return Math.atan2(dot(toward, east), dot(toward, node)) / DEG;
}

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
  const toEarth = direction(raDeg, decDeg).map((x) => -x);
  return rotationFromPhase({
    poleRaDeg,
    poleDecDeg,
    periodHours,
    seenAt,
    phaseDeg:
      meridianToward({ poleRaDeg, poleDecDeg }, toEarth) - longAxisLagDeg,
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

/**
 * L'axe et la phase d'un corps qu'une sonde a survolé quand l'article ne fixe pas de méridien (Dinkinesh) : l'axe est l'opposé de
 * celui de son orbite, et la sonde survolait la longitude `seenLongitudeDeg` (Est) à `seenAt`, sur l'horloge du corps. Zéro serait un
 * choix arbitraire : pour Dinkinesh, un lieu nommé par l'UAI la cale et un autre sert de témoin.
 */
export function rotationSeenByProbe({
  orbit,
  periodHours,
  seenAt,
  toProbe: { raDeg, decDeg },
  seenLongitudeDeg,
}) {
  const north = orbitPole(orbit);
  const pole = {
    poleRaDeg: Number(((north.poleRaDeg + 180) % 360).toFixed(3)),
    poleDecDeg: -north.poleDecDeg,
  };
  return rotationFromPhase({
    ...pole,
    periodHours,
    seenAt,
    phaseDeg: meridianToward(pole, direction(raDeg, decDeg)) - seenLongitudeDeg,
    // Depuis 2017, et au moins jusqu'à la prochaine seconde intercalaire.
    tdbMinusUtcSeconds: 69.184,
  });
}

/** Obliquité J2000 de l'UAI (1976), celle de l'écliptique d'Horizons et des éléments d'orbite. */
const OBLIQUITY_DEG = 84381.448 / 3600;

/**
 * L'axe et la phase d'une lune VERROUILLÉE : son grand axe vise toujours le corps qu'elle suit (Weywot). Le pôle est celui que
 * l'article retient, la phase se déduit de l'orbite, prise à sa longitude MOYENNE : la petite excentricité la fait alors osciller
 * de part et d'autre, comme la Lune.
 */
export function rotationLockedTo({ poleRaDeg, poleDecDeg }, elements) {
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
  const w = meridianToward({ poleRaDeg, poleDecDeg }, toPrimary);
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

/**
 * La même chose pour une orbite très étirée, vue un seul jour (Dactyle) : le grand axe vise le corps central à l'époque même des
 * éléments, donc à l'anomalie VRAIE. Le reste du tour n'a pas de vérité à respecter.
 */
export function rotationFacingAtEpoch(pole, elements) {
  const { eccentricity: e, meanAnomalyDeg } = elements;
  let eccentric = meanAnomalyDeg * DEG;
  for (let i = 0; i < 50; i++)
    eccentric = meanAnomalyDeg * DEG + e * Math.sin(eccentric);
  const anomaly =
    2 * Math.atan(Math.sqrt((1 + e) / (1 - e)) * Math.tan(eccentric / 2));
  return rotationLockedTo(pole, {
    ...elements,
    meanAnomalyDeg: anomaly / DEG,
  });
}

/**
 * L'axe et la phase d'un corps qui tourne toujours son grand axe vers son compagnon, quand leur orbite est un fichier de positions
 * (Patrocle et Menoetius). `samples` : le compagnon vu du corps, en écliptique J2000, un échantillon par `stepDays` depuis
 * `startJdTdb`. Le pôle est la normale moyenne de l'orbite, la vitesse la droite qui suit le mieux l'angle du compagnon ; `spreadDeg` est
 * l'écart le plus grand à cette droite, ce qu'une rotation régulière manque.
 */
export function rotationFacingCompanion({
  startJdTdb,
  stepDays,
  samples,
  periodDays,
}) {
  const [cos, sin] = [
    Math.cos(OBLIQUITY_DEG * DEG),
    Math.sin(OBLIQUITY_DEG * DEG),
  ];
  const equatorial = ([x, y, z]) => [x, y * cos - z * sin, y * sin + z * cos];
  const normal = [0, 0, 0];
  for (const { r, v } of samples) {
    const n = [
      r[1] * v[2] - r[2] * v[1],
      r[2] * v[0] - r[0] * v[2],
      r[0] * v[1] - r[1] * v[0],
    ];
    const size = Math.hypot(...n);
    n.forEach((x, k) => (normal[k] += x / size));
  }
  const [x, y, z] = equatorial(normal);
  const pole = {
    poleRaDeg: Number(((Math.atan2(y, x) / DEG + 360) % 360).toFixed(3)),
    poleDecDeg: Number((Math.atan2(z, Math.hypot(x, y)) / DEG).toFixed(3)),
  };
  const days = samples.map((_, k) => startJdTdb + k * stepDays - J2000_JD);
  const guess = 360 / periodDays;
  // L'écart à la vitesse supposée reste petit d'un échantillon au suivant : il se déroule sans ambiguïté.
  let last = 0;
  const lag = samples.map(({ r }, k) => {
    const size = Math.hypot(...r);
    const w = meridianToward(
      pole,
      equatorial(r).map((c) => c / size)
    );
    last += ((((w - guess * days[k] - last) % 360) + 540) % 360) - 180;
    return last;
  });
  const mean = (list) => list.reduce((sum, c) => sum + c, 0) / list.length;
  const [day, turn] = [mean(days), mean(lag)];
  const drift =
    mean(days.map((d, k) => (d - day) * (lag[k] - turn))) /
    mean(days.map((d) => (d - day) ** 2));
  return {
    rotation: {
      poleRaDeg: [pole.poleRaDeg],
      poleDecDeg: [pole.poleDecDeg],
      pmDeg: Number(((((turn - drift * day) % 360) + 360) % 360).toFixed(4)),
      pmRateDegPerDay: Number((guess + drift).toFixed(8)),
      pmQuadDegPerDay2: 0,
    },
    spreadDeg: Math.max(
      ...lag.map((w, k) => Math.abs(w - turn - drift * (days[k] - day)))
    ),
  };
}
