/**
 * LA FICHE D'UN PETIT CORPS, CONSTRUITE DEPUIS CE QUE LA SBDB, HORIZONS ET DAMIT EN PUBLIENT (2026-12-29). Pur : des réponses en entrée,
 * la fiche en sortie. L'outil qui interroge les sources est `scripts/small-body-scaffold.mjs`. Même règle que `moon-record.mjs` : ce
 * qu'aucune source ne publie devient une raison écrite, jamais une valeur.
 */

/** Les raisons que portent déjà les autres petits corps, mot pour mot. */
const REASONS = {
  noMass: {
    en: 'The JPL Small-Body Database publishes no GM for this body, and no mass can be derived without one.',
    fr: 'La base des petits corps de JPL ne publie aucun GM pour ce corps, et aucune masse ne se dérive sans lui.',
    es: 'La base de datos de cuerpos menores del JPL no publica ningún GM para este cuerpo, y no puede derivarse ninguna masa sin él.',
    'pt-BR':
      'A base de pequenos corpos do JPL não publica nenhum GM para este corpo, e nenhuma massa se deriva sem ele.',
  },
  noGravity: {
    en: 'Surface gravity is derived from a mass, and none is published for this body.',
    fr: 'La gravité de surface se dérive d’une masse, et aucune n’est publiée pour ce corps.',
    es: 'La gravedad en la superficie se deriva de una masa, y no se publica ninguna para este cuerpo.',
    'pt-BR':
      'A gravidade na superfície se deriva de uma massa, e nenhuma é publicada para este corpo.',
  },
  noTemperature: {
    en: 'The JPL Small-Body Database, the source of its other figures, publishes no temperature among its physical parameters.',
    fr: "La base des petits corps de JPL, d'où viennent ses autres chiffres, ne publie aucune température parmi ses paramètres physiques.",
    es: 'La base de datos de cuerpos menores del JPL, de donde proceden sus demás cifras, no publica ninguna temperatura entre sus parámetros físicos.',
    'pt-BR':
      'A base de pequenos corpos do JPL, de onde vêm os seus outros números, não publica nenhuma temperatura entre os seus parâmetros físicos.',
  },
  noPole: {
    en: 'The JPL Small-Body Database publishes no spin-axis solution for this body, and an axial tilt cannot be derived without one.',
    fr: 'La base des petits corps de JPL ne publie aucune solution de pôle pour ce corps, et une inclinaison axiale ne se dérive pas sans elle.',
    es: 'La base de datos de cuerpos menores del JPL no publica ninguna solución de polo para este cuerpo, y una inclinación axial no puede derivarse sin ella.',
    'pt-BR':
      'A base de pequenos corpos do JPL não publica nenhuma solução de polo para este corpo, e uma inclinação axial não se deriva sem ela.',
  },
  noRotation: {
    en: 'The JPL Small-Body Database publishes no rotation period for this body.',
    fr: 'La base des petits corps de JPL ne publie aucune période de rotation pour ce corps.',
    es: 'La base de datos de cuerpos menores del JPL no publica ningún periodo de rotación para este cuerpo.',
    'pt-BR':
      'A base de pequenos corpos do JPL não publica nenhum período de rotação para este corpo.',
  },
  openDistance: {
    en: 'This orbit is open: the comet comes from very far away and will not come back, so it has no average distance.',
    fr: 'Cette orbite est ouverte : la comète vient de très loin et ne reviendra pas, elle n’a donc pas de distance moyenne.',
    es: 'Esta órbita es abierta: el cometa viene de muy lejos y no volverá, así que no tiene distancia media.',
    'pt-BR':
      'Esta órbita é aberta: o cometa vem de muito longe e não voltará, portanto não tem distância média.',
  },
  openPeriod: {
    en: 'This orbit is open: the comet goes past the Sun only once, so it has no year.',
    fr: 'Cette orbite est ouverte : la comète ne passe qu’une fois près du Soleil, elle n’a donc pas d’année.',
    es: 'Esta órbita es abierta: el cometa pasa una sola vez cerca del Sol, así que no tiene año.',
    'pt-BR':
      'Esta órbita é aberta: o cometa passa uma única vez perto do Sol, portanto não tem ano.',
  },
};
const unknown = (reason) => ({ published: false, reason });

/** Le gris de l'albédo publié, en sRGB, avec un plancher pour rester visible (celui des fiches de 2026-10-04). */
export function albedoGrey(albedo) {
  if (!(albedo > 0)) return '0x606060';
  const encoded =
    albedo <= 0.0031308 ? albedo * 12.92 : 1.055 * albedo ** (1 / 2.4) - 0.055;
  const byte = Math.min(255, Math.max(0x48, Math.round(encoded * 255)));
  return `0x${byte.toString(16).padStart(2, '0').repeat(3)}`;
}

/** Le rayon le plus grand d'un maillage, rapporté à celui de la boule de même volume. */
export function extentRatio({ vertices, faces }) {
  let volume = 0;
  const centre = [0, 0, 0];
  for (const [a, b, c] of faces) {
    const [p, q, r] = [vertices[a], vertices[b], vertices[c]];
    const v =
      (p[0] * (q[1] * r[2] - q[2] * r[1]) +
        p[1] * (q[2] * r[0] - q[0] * r[2]) +
        p[2] * (q[0] * r[1] - q[1] * r[0])) /
      6;
    volume += v;
    for (let k = 0; k < 3; k++) centre[k] += (v * (p[k] + q[k] + r[k])) / 4;
  }
  const middle = centre.map((x) => x / volume);
  const far = Math.max(
    ...vertices.map((p) => Math.hypot(...p.map((x, k) => x - middle[k])))
  );
  const radius = Math.cbrt((3 * Math.abs(volume)) / (4 * Math.PI));
  return { ratio: far / radius, radius };
}

/** Un fichier « v x y z » / « f a b c ». */
export function parseObj(text) {
  const vertices = [];
  const faces = [];
  for (const line of text.split('\n')) {
    const [kind, ...cells] = line.trim().split(/\s+/);
    if (kind === 'v') vertices.push(cells.slice(0, 3).map(Number));
    if (kind === 'f') faces.push(cells.map((c) => parseInt(c, 10) - 1));
  }
  return { vertices, faces };
}

/** Une référence de la SBDB, sans son adresse entre parenthèses ni ses crochets. */
export const citationOf = (ref) =>
  ref
    ?.replace(/\s*\(https?:[^)]*\)/g, '')
    .replace(/^\[|\]$/g, '')
    .trim();

/**
 * @param body `{ id, sstr, names, wiki, description, kind, color, listed }` : la commande, relue par un humain
 * @param facts la ligne de ce corps dans `factSources.snapshot.json` (`sbdb`)
 * @param orbit `{ a, e, iDeg, omDeg, wDeg, maDeg, epoch, barycentric }` d'Horizons
 * `body` peut aussi porter ce qu'un ARTICLE publie et que la SBDB ignore : `facts` (des faits de fiche, repris tels quels), `albedo`
 * (`{ value, from }`), `elements` (un anneau, une taille en mode éducatif). `lifespan` : les dates d'un corps qui n'existe
 * plus (`{ from?, to? }`), ou pas encore.
 * @param shape `{ model, article, credit, extentRatio, tiltDeg, hours }` de DAMIT, ou `null`
 */
export function smallBodyRecord(body, facts, orbit, shape) {
  const sbdb = 'jpl-sbdb';
  const cite = (value) => {
    // Mot pour mot : `factProvenance.test.ts` compare la citation à la référence de la SBDB.
    return value.ref ? { citation: value.ref } : {};
  };
  const { rotationHours, gmKm3s2 } = facts;
  // La taille que l'auteur de la forme a mesurée avec elle prime : une forme à une autre échelle ne serait pas la sienne.
  const diameterKm = shape?.diameterKm ?? facts.diameterKm;
  const albedo = body.albedo ?? shape?.albedo ?? facts.albedo;
  const own = body.facts ?? {};
  if (!diameterKm && !own.radiusKm)
    throw new Error(
      `${body.id} : la SBDB ne publie pas sa taille, à chercher dans un article (« facts.radiusKm » de la recette)`
    );
  const sigma = diameterKm?.sigma;
  // Sans GM, la base donne parfois la densité, de la même référence que la taille : la masse s'en déduit (Moshup). Une densité hors de l'échelle
  // d'un corps solide est une erreur d'unité, elle ne compte pas.
  const { densityGcm3: density } = facts;
  const dense =
    !gmKm3s2 &&
    !shape?.diameterKm &&
    density?.value > 0.1 &&
    density.value < 10 &&
    density.ref === diameterKm?.ref
      ? {
          $density: density.value,
          $radiusKm: { $diameterKm: diameterKm.value },
        }
      : null;
  const derived = (value, detail, from) => ({
    value,
    source: sbdb,
    method: 'derived',
    detail,
    ...cite(from),
  });
  const damit = shape?.model ? `DAMIT ${shape.model}, ${shape.article}` : null;
  return {
    $schema: '../schema/entity.schema.json',
    id: body.id,
    targetClass:
      body.kind === 'comet'
        ? 'comet'
        : body.kind === 'dwarf'
          ? 'dwarf_planet'
          : 'asteroid',
    source: 'small-body',
    startup: false,
    ...(shape?.hours || body.publishedRotation
      ? { publishedRotation: true }
      : {}),
    ...(!shape && body.shapeGap ? { gaps: { shapeModel: body.shapeGap } } : {}),
    elements: {
      displayName: body.names,
      ...orbit,
      kind: body.kind,
      color: body.color,
      fallbackColor: albedoGrey(albedo?.value),
      ...(shape
        ? {
            model: {
              resolutions: ['1k'],
              extentRatio: Number(shape.extentRatio.toFixed(2)),
              ...(albedo
                ? {
                    albedo: albedo.value,
                    albedoSource: `${albedo.from ?? (shape.albedo ? damit : `${citationOf(albedo.ref)} (JPL SBDB)`)}, ${albedo.value}${albedo.sigma ? ` +/- ${albedo.sigma}` : ''}`,
                    colourSource: null,
                  }
                : {}),
              credit: shape.credit,
            },
          }
        : {}),
      ...(body.lifespan ? { lifespan: body.lifespan } : {}),
      ...(body.aroundPlanet ? { aroundPlanet: true } : {}),
      ...body.elements,
      description: body.description,
      wiki: body.wiki,
    },
    facts: {
      radiusKm: own.radiusKm ?? {
        value: { $diameterKm: diameterKm.value },
        source: shape?.diameterKm ? 'damit' : sbdb,
        method: 'derived',
        ...(typeof sigma === 'number' ? { uncertainty: sigma / 2 } : {}),
        ...(shape?.diameterKm
          ? { detail: 'volumetricRadiusFromDiameter', citation: damit }
          : { detail: 'radiusFromDiameter', ...cite(diameterKm) }),
      },
      massKg: gmKm3s2
        ? derived({ $gm: gmKm3s2.value }, 'massFromGM', gmKm3s2)
        : dense
          ? derived(dense, 'massFromDensity', density)
          : unknown(REASONS.noMass),
      gravity: gmKm3s2
        ? derived(
            {
              $gm: gmKm3s2.value,
              $radiusKm: { $diameterKm: diameterKm.value },
            },
            'gravityFromGM',
            gmKm3s2
          )
        : dense
          ? derived(
              { $massKg: dense, $radiusKm: { $diameterKm: diameterKm.value } },
              'gravityFromMass',
              density
            )
          : unknown(REASONS.noGravity),
      meanTempC: unknown(REASONS.noTemperature),
      moonCount: {
        value: facts.confirmedSatellites,
        source: sbdb,
        method: 'measured',
        asOf: facts.retrieved,
        detail: 'confirmedSatellites',
      },
      axialTilt: shape?.hours
        ? {
            value: Number(shape.tiltDeg.toFixed(1)),
            source: 'damit',
            method: 'derived',
            detail: 'obliquityFromPole',
            citation: damit,
          }
        : unknown(REASONS.noPole),
      rotationPeriod: shape?.hours
        ? {
            value: shape.hours,
            source: 'damit',
            method: 'measured',
            citation: damit,
          }
        : rotationHours
          ? {
              value: rotationHours.value,
              source: sbdb,
              method: 'measured',
              ...(/less than full coverage/i.test(rotationHours.notes ?? '')
                ? { detail: 'partialLightcurve' }
                : {}),
              ...cite(rotationHours),
            }
          : unknown(REASONS.noRotation),
      ...(orbit.e >= 1
        ? {
            distanceAU: unknown(REASONS.openDistance),
            orbitPeriodDays: unknown(REASONS.openPeriod),
          }
        : {}),
      ...own,
    },
    notes: {
      scaffold: `Fiche amorcée par scripts/small-body-scaffold.mjs depuis la SBDB${shape?.model ? ' et DAMIT' : ''}. Éléments osculateurs JPL Horizons EXACTEMENT à cette époque (${body.command}, ${orbit.barycentric ? 'CENTER=500@0' : 'CENTER=500@10'}).`,
      fallbackColor: albedo
        ? "Gris de l'albédo géométrique publié, plancher 0x48 pour rester visible. Ce n'est pas une mesure de couleur."
        : "Aucun albédo publié : une teinte d'attente, pas une mesure.",
    },
  };
}
